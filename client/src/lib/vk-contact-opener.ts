import { apiRequest } from '@/lib/queryClient';

export interface VkContactOpenerCallbacks {
  onOpenModal: (vkUserId: number, messageText?: string) => void;
  onShowToast: (title: string, description: string, variant?: 'default' | 'destructive') => void;
}

/**
 * Shared helper для открытия VK контакта по ссылке
 * Переиспользует логику из существующей системы "Отправить КП"
 */
export async function openVkContactByLink(
  vkLink: string,
  callbacks: VkContactOpenerCallbacks,
  initialMessage?: string,
  companyName?: string,
  currentUserId?: string
) {
  try {
    console.log('🔗 Opening VK contact by link:', { vkLink, companyName });

    // Проверяем, что это именно VK ссылка (не Telegram или другие платформы)
    if (!vkLink.match(/^(?:https?:\/\/)?(?:m\.)?vk\.com\//i)) {
      console.log('⚠️ Not a VK link, ignoring:', vkLink);
      return;
    }

    // Извлекаем идентификатор из VK ссылки
    const vkIdMatch = vkLink.match(/vk\.com\/([a-zA-Z0-9_]+)/);
    
    if (!vkIdMatch) {
      callbacks.onShowToast(
        "❌ Ошибка парсинга VK ссылки",
        "Не удалось извлечь ID из VK ссылки",
        "destructive"
      );
      return;
    }

    // Очищаем screen name от лишних символов, но сохраняем подчеркивания
    const vkIdentifier = vkIdMatch[1].replace(/[^\w_]/g, '');
    
    // Подготавливаем текст сообщения
    const messageText = initialMessage || 
      (companyName ? `Здравствуйте! Интересует сотрудничество с ${companyName}.` : 'Здравствуйте!');

    // 🎯 НОВОЕ: Проверяем все форматы прямых ID (приоритет!)
    // Формат: club123456 или public123456 → конвертируем в -123456 для групп
    const clubIdMatch = vkIdentifier.match(/^(club|public)(\d+)$/i);
    if (clubIdMatch) {
      const groupId = -parseInt(clubIdMatch[2], 10); // Конвертируем в отрицательный
      
      console.log(`✅ Direct group ID extraction: ${vkIdentifier} → ${groupId}`);
      
      callbacks.onOpenModal(groupId, messageText);
      
      callbacks.onShowToast(
        "💬 Открытие контакта",
        `Контакт ${companyName || 'VK Group ID: ' + groupId} готов для общения (через прямой ID)`,
      );
      return;
    }
    
    // Формат: id123456 → используем 123456 для пользователей
    const numericIdMatch = vkIdentifier.match(/^id(\d+)$/);
    if (numericIdMatch) {
      // Это числовой VK ID пользователя - открываем модальное окно сразу
      const vkUserId = parseInt(numericIdMatch[1], 10);
      
      console.log(`✅ Direct user ID extraction: ${vkIdentifier} → ${vkUserId}`);
      
      callbacks.onOpenModal(vkUserId, messageText);
      
      callbacks.onShowToast(
        "💬 Открытие контакта",
        `Контакт ${companyName || 'VK ID: ' + vkUserId} готов для общения (через прямой ID)`,
      );
      return;
    }
    
    // Это screen name (например, durov) - резолвим через VK API
    console.log('🔍 Resolving VK screen name:', vkIdentifier);
    
    callbacks.onShowToast(
      "🔍 Поиск контакта",
      `Поиск контакта @${vkIdentifier}...`,
    );
    
    // Вызываем API для резолвинга screen name
    const response = await apiRequest('/api/vk/resolve', {
      method: 'POST',
      body: JSON.stringify({ 
        screenName: vkIdentifier, 
        userId: currentUserId 
      })
    });

    const result = await response.json() as { 
      ok: boolean; 
      id: number; 
      type: string; 
      screenName: string; 
      message?: string 
    };

    console.log('✅ VK resolve result:', result);
    
    if (result.ok && (result.type === 'user' || result.type === 'group' || result.type === 'page')) {
      // Успешно резолвили VK объект - открываем модальное окно
      const vkUserId = result.id;
      
      callbacks.onOpenModal(vkUserId, messageText);
      
      const objectTypeText = result.type === 'user' ? 'пользователь' : 
                            result.type === 'group' ? 'группа' : 'страница';
      callbacks.onShowToast(
        "✅ Контакт найден",
        `@${vkIdentifier} → ${objectTypeText} ID: ${vkUserId}. Готов к общению!`,
      );
      
    } else {
      // Не удалось найти контакт
      callbacks.onShowToast(
        "❌ Контакт не найден",
        `@${vkIdentifier} не найден в VK. Проверьте правильность ссылки.`,
        "destructive"
      );
    }
    
  } catch (error) {
    console.error('❌ Error opening VK contact:', error);
    
    callbacks.onShowToast(
      "❌ Ошибка открытия контакта",
      "Не удалось открыть контакт. Проверьте подключение к интернету.",
      "destructive"
    );
  }
}

/**
 * Извлекает все VK ссылки из текста сообщения
 * Поддерживает различные форматы VK ссылок
 * 🎯 УЛУЧШЕНО: Приоритет числовым ID (club/public/id форматы)
 */
export function extractVkLinksFromText(text: string): string[] {
  // Расширенный паттерн для различных форматов VK ссылок
  // ПРИОРИТЕТ: Ссылки с числовыми ID обрабатываются первыми
  const patterns = [
    // ПРИОРИТЕТ 1: Ссылки с club/public: vk.com/club123456, vk.com/public123456  
    /(?:https?:\/\/)?(?:m\.)?vk\.com\/(club\d+|public\d+)(?:[\/\?#]|$)/gi,
    // ПРИОРИТЕТ 2: Прямые ID ссылки: vk.com/id123456
    /(?:https?:\/\/)?(?:m\.)?vk\.com\/(id\d+)(?:[\/\?#]|$)/gi,
    // ПРИОРИТЕТ 3: Стандартные ссылки с screen name: vk.com/name
    /(?:https?:\/\/)?(?:m\.)?vk\.com\/([a-zA-Z_][a-zA-Z0-9_]*)(?:[\/\?#]|$)/gi
  ];
  
  const uniqueVkLinks: string[] = [];
  const seenIdentifiers = new Set<string>(); // Для дедупликации по идентификатору
  
  patterns.forEach(pattern => {
    const matches = text.match(pattern);
    if (matches) {
      matches.forEach(rawLink => {
        // Нормализуем ссылку - добавляем https:// если нет, убираем m.
        let normalizedLink = rawLink.startsWith('http') ? rawLink : `https://${rawLink}`;
        normalizedLink = normalizedLink.replace('m.vk.com', 'vk.com');
        
        // Убираем trailing slash и параметры для нормализации
        normalizedLink = normalizedLink.replace(/[\/\?#].*$/, '');
        
        // Извлекаем идентификатор для проверки дубликатов
        const idMatch = normalizedLink.match(/vk\.com\/(.+)$/);
        if (idMatch) {
          const identifier = idMatch[1];
          
          // Проверяем на дубликаты (например, club123 и public123 - это разные вещи, но один identifier в разных форматах)
          if (!seenIdentifiers.has(identifier)) {
            seenIdentifiers.add(identifier);
            uniqueVkLinks.push(normalizedLink);
          }
        }
      });
    }
  });
  
  // Сортируем по приоритету: сначала club/public, потом id, потом screen names
  return uniqueVkLinks.sort((a, b) => {
    const aHasClubPublic = /\/(club|public)\d+$/.test(a);
    const bHasClubPublic = /\/(club|public)\d+$/.test(b);
    const aHasId = /\/id\d+$/.test(a);
    const bHasId = /\/id\d+$/.test(b);
    
    if (aHasClubPublic && !bHasClubPublic) return -1;
    if (!aHasClubPublic && bHasClubPublic) return 1;
    if (aHasId && !bHasId) return -1;
    if (!aHasId && bHasId) return 1;
    return b.length - a.length; // По длине если одинаковый приоритет
  });
}

/**
 * Нормализует текст для сравнения:
 * - Приводит к нижнему регистру
 * - Убирает пробелы, спецсимволы, дефисы
 * - Оставляет только буквы и цифры
 */
function normalizeForComparison(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-zа-я0-9]/gi, '') // Убираем всё кроме букв и цифр
    .trim();
}

/**
 * Извлекает screen name из VK ссылки
 */
function extractScreenName(vkLink: string): string {
  const match = vkLink.match(/vk\.com\/([a-zA-Z0-9_]+)/);
  return match ? match[1] : '';
}

/**
 * Вычисляет похожесть между screen name и названием магазина
 * Возвращает оценку от 0 до 100
 */
function calculateSimilarityScore(screenName: string, shopName: string): number {
  const normalizedScreenName = normalizeForComparison(screenName);
  const normalizedShopName = normalizeForComparison(shopName);
  
  // Приоритет 1: Точное совпадение (100 баллов)
  if (normalizedScreenName === normalizedShopName) {
    return 100;
  }
  
  // Приоритет 2: Screen name содержит название магазина (90 баллов)
  if (normalizedScreenName.includes(normalizedShopName)) {
    return 90;
  }
  
  // Приоритет 3: Название магазина содержит screen name (80 баллов)
  if (normalizedShopName.includes(normalizedScreenName)) {
    return 80;
  }
  
  // Приоритет 4: Проверяем частичное совпадение (подсчет общих символов)
  const minLength = Math.min(normalizedScreenName.length, normalizedShopName.length);
  const maxLength = Math.max(normalizedScreenName.length, normalizedShopName.length);
  
  if (minLength === 0 || maxLength === 0) {
    return 0;
  }
  
  // Подсчитываем количество общих подстрок
  let commonChars = 0;
  for (let i = 0; i < minLength; i++) {
    if (normalizedScreenName[i] === normalizedShopName[i]) {
      commonChars++;
    }
  }
  
  // Возвращаем процент совпадения (0-70 баллов)
  return Math.floor((commonChars / maxLength) * 70);
}

/**
 * Находит VK ссылку, связанную с конкретной строкой магазина
 * 🎯 УЛУЧШЕНО: Интеллектуальный выбор ссылки по похожести screen name
 */
export function findVkLinkForShopLine(
  content: string, 
  shopLineStart: number, 
  shopLineEnd: number,
  shopName?: string
): string | null {
  const lines = content.split('\n');
  const shopLineIndex = content.substring(0, shopLineStart).split('\n').length - 1;
  
  // Расширенный паттерн для bullet points  
  const bulletPattern = /^[\s]*(?:[•\-*●‣⁃▪▫◾◽▸▹►▻⭐🔥💎🏆🎯💪🌟✨🚀💫⚡]|\d+\.|\d+\))\s*/;
  
  // Собираем ВСЕ ссылки из окрестности магазина
  const candidateLinks: Array<{ link: string; distance: number; context: string }> = [];
  
  // 1. Ссылки на той же строке что и магазин (расстояние = 0)
  const shopLine = lines[shopLineIndex];
  if (shopLine) {
    const linksInShopLine = extractVkLinksFromText(shopLine);
    linksInShopLine.forEach(link => {
      candidateLinks.push({ link, distance: 0, context: 'same line' });
    });
  }
  
  // 2. Ссылки в строках ДО магазина (до 2 строк назад)
  for (let i = 1; i <= 2; i++) {
    const prevLineIndex = shopLineIndex - i;
    if (prevLineIndex >= 0) {
      const prevLine = lines[prevLineIndex];
      if (!bulletPattern.test(prevLine)) {
        const linksInPrevLine = extractVkLinksFromText(prevLine);
        linksInPrevLine.forEach(link => {
          candidateLinks.push({ link, distance: i, context: `${i} lines before` });
        });
      } else {
        break; // Достигли другого bullet item
      }
    }
  }
  
  // 3. Ссылки в строках ПОСЛЕ магазина (до 3 строк после)
  for (let i = 1; i <= 3; i++) {
    const nextLineIndex = shopLineIndex + i;
    if (nextLineIndex < lines.length) {
      const nextLine = lines[nextLineIndex];
      if (!bulletPattern.test(nextLine)) {
        const linksInNextLine = extractVkLinksFromText(nextLine);
        linksInNextLine.forEach(link => {
          candidateLinks.push({ link, distance: i, context: `${i} lines after` });
        });
      } else {
        break; // Достигли следующего bullet item
      }
    }
  }
  
  // Если в окрестности не найдено ссылок, ищем fallback
  if (candidateLinks.length === 0) {
    const allLinks = extractVkLinksFromText(content);
    
    if (allLinks.length === 1) {
      console.log('🔗 Using single VK link as fallback:', allLinks[0]);
      return allLinks[0];
    }
    
    // Если несколько ссылок - добавляем их как кандидатов с большим расстоянием
    allLinks.forEach(link => {
      const linkIndex = content.indexOf(link);
      if (linkIndex !== -1) {
        const distance = Math.abs(linkIndex - shopLineStart);
        candidateLinks.push({ link, distance, context: 'global fallback' });
      }
    });
  }
  
  if (candidateLinks.length === 0) {
    console.log('❌ No VK links found for shop');
    return null;
  }
  
  // Если только одна ссылка-кандидат - используем её
  if (candidateLinks.length === 1) {
    console.log(`🔗 Using single candidate link (${candidateLinks[0].context}):`, candidateLinks[0].link);
    return candidateLinks[0].link;
  }
  
  // 🎯 ИНТЕЛЛЕКТУАЛЬНЫЙ ВЫБОР: Если есть название магазина, выбираем по похожести
  if (shopName) {
    console.log(`\n🔍 Analyzing ${candidateLinks.length} VK links for shop "${shopName}":`);
    
    let bestLink = null;
    let bestScore = -1;
    
    candidateLinks.forEach(({ link, distance, context }) => {
      const screenName = extractScreenName(link);
      const similarityScore = calculateSimilarityScore(screenName, shopName);
      
      // Комбинированная оценка: похожесть (70%) + близость (30%)
      // Близость: чем меньше distance, тем выше оценка
      const proximityScore = Math.max(0, 30 - distance);
      const totalScore = similarityScore * 0.7 + proximityScore * 0.3;
      
      console.log(`  ${totalScore > bestScore ? '✅' : '  '} ${link}`);
      console.log(`     └─ screen_name: "${screenName}"`);
      console.log(`     └─ similarity: ${similarityScore}%, proximity: ${proximityScore}, total: ${totalScore.toFixed(1)}`);
      console.log(`     └─ context: ${context}`);
      
      if (totalScore > bestScore) {
        bestScore = totalScore;
        bestLink = link;
      }
    });
    
    if (bestLink) {
      console.log(`\n🎯 Selected best match: ${bestLink} (score: ${bestScore.toFixed(1)})\n`);
      return bestLink;
    }
  }
  
  // Fallback: выбираем ближайшую по расстоянию
  candidateLinks.sort((a, b) => a.distance - b.distance);
  console.log(`🔗 Using closest link (${candidateLinks[0].context}):`, candidateLinks[0].link);
  return candidateLinks[0].link;
}