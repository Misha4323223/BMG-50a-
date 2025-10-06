import React, { useState, useEffect } from 'react';
import { openVkContactByLink, findVkLinkForShopLine, VkContactOpenerCallbacks } from '@/lib/vk-contact-opener';
import { getLocalStorageKey, ChatType } from '@/lib/cache-keys';

interface ClickableShopsProps {
  content: string;
  messageId: string;
  chatType: string;
  currentUserId?: string;
  callbacks: VkContactOpenerCallbacks;
}

interface ShopInfo {
  fullText: string;
  shopName: string;
  startIndex: number;
  endIndex: number;
  membersCount?: number;
  description?: string;
}

// Функция для нормализации VK ссылок
const normalizeVkLink = (raw: string): string => {
  if (!raw) return "";
  const s = raw.trim().toLowerCase();
  const withProto = s.startsWith("http") ? s : `https://${s}`;
  try {
    const u = new URL(withProto);
    const host = u.hostname.replace(/^www\./, "");
    const path = u.pathname.replace(/\/$/, "");
    return `${host}${path}`;
  } catch {
    return s.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "");
  }
};

export function ClickableShops({ 
  content, 
  messageId, 
  chatType, 
  currentUserId,
  callbacks 
}: ClickableShopsProps) {

  // Состояние для хранения кликнутых магазинов
  const [clickedShops, setClickedShops] = useState<Set<string>>(new Set());

  // Получаем namespace ключ для localStorage (изолированный по userId и chatType)
  const getStorageKey = (): string | null => {
    if (!currentUserId) return null;
    return getLocalStorageKey('clickedShops', currentUserId, chatType as ChatType);
  };

  // Загружаем данные из localStorage при инициализации
  useEffect(() => {
    const storageKey = getStorageKey();
    if (!storageKey) {
      setClickedShops(new Set());
      return;
    }

    try {
      const stored = JSON.parse(localStorage.getItem(storageKey) || '[]');
      const normalized = Array.from(new Set(stored.map((link: string) => normalizeVkLink(link)))) as string[];
      setClickedShops(new Set(normalized));
      // Обновляем localStorage нормализованными значениями
      localStorage.setItem(storageKey, JSON.stringify(normalized));
    } catch {
      // Если ошибка - используем пустое состояние
      setClickedShops(new Set());
    }
  }, [currentUserId, chatType]);

  // Функция для проверки кликнутых магазинов
  const isShopClicked = (vkLink: string): boolean => {
    return clickedShops.has(normalizeVkLink(vkLink));
  };

  // Функция для сохранения клика
  const markShopAsClicked = (vkLink: string): void => {
    const storageKey = getStorageKey();
    if (!storageKey) return;

    const normalizedLink = normalizeVkLink(vkLink);
    setClickedShops(prev => {
      const next = new Set(prev);
      if (!next.has(normalizedLink)) {
        next.add(normalizedLink);
        // Синхронно обновляем localStorage с namespace
        localStorage.setItem(storageKey, JSON.stringify(Array.from(next)));
      }
      return next;
    });
  };

  // Улучшенный подход: ищем различные форматы магазинов
  const findShopsInText = (text: string): ShopInfo[] => {
    const shops: ShopInfo[] = [];
    const lines = text.split('\n');
    
    lines.forEach((line, lineIndex) => {
      // Более гибкий паттерн для bullet points (включая различные символы и Unicode)
      const bulletPattern = /^[\s]*(?:[•\-*●‣⁃▪▫◾◽▸▹►▻⭐🔥💎🏆🎯💪🌟✨🚀💫⚡]|\d+\.|\d+\))\s*/;
      
      if (!bulletPattern.test(line)) return;
      
      // Убираем bullet point и получаем основной текст
      const cleanLine = line.replace(bulletPattern, '').trim();
      if (!cleanLine) return;
      
      // Паттерн 1: Название с числом подписчиков в скобках
      // Примеры: "SHANTELLE / Женская одежда (3500)", "Магазин одежды (1500)"
      const numbersMatch = cleanLine.match(/^(.+?)\s*\((\d+(?:[\s,.]?\d+)*)\)(?:\s*(.*))?$/);
      
      if (numbersMatch) {
        let shopNameRaw = numbersMatch[1]?.trim();
        const membersRaw = numbersMatch[2]?.replace(/[\s,.]/g, '');
        const additionalInfo = numbersMatch[3]?.trim();
        const membersCount = membersRaw ? parseInt(membersRaw, 10) : undefined;
        
        if (shopNameRaw && shopNameRaw.length > 0 && isLikelyShopName(shopNameRaw)) {
          const { shopName, description } = parseShopNameAndDescription(shopNameRaw, additionalInfo);
          
          const { startIndex, endIndex } = calculateLinePosition(lines, lineIndex, line);
          
          shops.push({
            fullText: line.trim(),
            shopName,
            startIndex,
            endIndex,
            membersCount,
            description
          });
          return;
        }
      }
      
      // Паттерн 2: Название с описанием или VK ссылкой через различные разделители
      // Примеры: "SHANTELLE - Женская одежда", "Магазин / модная одежда", "Store 🔥 Молодежная мода"
      // "Brand — https://vk.com/brand", "Shop – https://vk.com/shop"
      const descriptionMatch = cleanLine.match(/^(.+?)(?:\s*[-/|—–]\s*|(?:\s+[🔥⭐💎🏆🎯💪🌟✨🚀💫⚡]\s*))(.+)$/);
      
      if (descriptionMatch) {
        const shopNameRaw = descriptionMatch[1]?.trim();
        const descriptionRaw = descriptionMatch[2]?.trim();
        
        if (shopNameRaw && shopNameRaw.length > 0 && isLikelyShopName(shopNameRaw)) {
          const { shopName } = parseShopNameAndDescription(shopNameRaw);
          
          const { startIndex, endIndex } = calculateLinePosition(lines, lineIndex, line);
          
          shops.push({
            fullText: line.trim(),
            shopName,
            startIndex,
            endIndex,
            membersCount: undefined,
            description: descriptionRaw
          });
          return;
        }
      }
      
      // Паттерн 3: Простое название магазина без дополнительной информации
      // Примеры: "SHANTELLE", "Магазин модной одежды"
      if (cleanLine.length > 2 && !cleanLine.includes('http') && isLikelyShopName(cleanLine)) {
        const { shopName, description } = parseShopNameAndDescription(cleanLine);
        
        if (shopName && shopName.length > 0) {
          const { startIndex, endIndex } = calculateLinePosition(lines, lineIndex, line);
          
          shops.push({
            fullText: line.trim(),
            shopName,
            startIndex,
            endIndex,
            membersCount: undefined,
            description
          });
        }
      }
    });
    
    return shops;
  };

  // Парсит название магазина и описание, убирая лишние символы
  const parseShopNameAndDescription = (rawName: string, additionalInfo?: string) => {
    // Убираем markdown форматирование, кавычки и лишние символы
    let shopName = rawName
      .replace(/\*{1,3}([^*]+)\*{1,3}/g, '$1') // Убираем **text** -> text
      .replace(/[`'"«»""'']/g, '') // Убираем кавычки
      .trim();
    
    // Извлекаем основное название (до первого слэша, если есть)
    const mainNameMatch = shopName.match(/^([^/]+)/);
    if (mainNameMatch) {
      const mainName = mainNameMatch[1].trim();
      const afterSlash = shopName.substring(mainName.length + 1).trim();
      
      return {
        shopName: mainName,
        description: afterSlash || additionalInfo
      };
    }
    
    return {
      shopName,
      description: additionalInfo
    };
  };

  // Вычисляет точную позицию строки в тексте
  const calculateLinePosition = (lines: string[], lineIndex: number, line: string) => {
    let startIndex = 0;
    for (let i = 0; i < lineIndex; i++) {
      startIndex += lines[i].length + 1; // +1 для символа переноса строки
    }
    const endIndex = startIndex + line.length;
    
    return { startIndex, endIndex };
  };

  // Проверяет, похоже ли это на название магазина (а не на описание или категорию)
  const isLikelyShopName = (text: string): boolean => {
    // Убираем markdown форматирование для анализа, но не исключаем такие тексты
    const cleanText = text.replace(/\*{1,3}([^*]+)\*{1,3}/g, '$1').trim();
    
    // Строго ограничиваем длину - максимум 50 символов для названия магазина (увеличено для markdown)
    if (cleanText.length > 50) return false;
    
    // Исключаем тексты со служебными словами (типичные для описаний)
    const excludeWords = [
      'по заявкам', 'поставщиков', 'ассортиментом', 'сегмент', 'категория',
      'раздел', 'направление', 'специализация', 'для клиентов', 'предназначен',
      'включает', 'представляет', 'охватывает', 'содержит', 'состоит',
      'мульбрэнды', 'призводящие', 'конкретных оптовых', 'рекомендован',
      'предлагаем', 'выделил', 'топовые', 'компании', 'бренды', 'фирмы',
      'производящие', 'занимающиеся', 'специализирующиеся', 'деятельность',
      'услуги', 'товары', 'продукция', 'ассортимент', 'список', 'группа',
      'автоматическая', 'фильтрация', 'клиентов', 'совместимости', 'подходящие',
      'неподходящие', 'функций', 'возможность', 'анализ', 'управление', 
      'создание', 'улучшенное', 'расширенный', 'команды', 'номерами'
    ];
    
    const lowerCleanText = cleanText.toLowerCase();
    if (excludeWords.some(word => lowerCleanText.includes(word))) return false;
    
    // Исключаем строки с большим количеством служебных слов
    const serviceWords = ['в', 'на', 'с', 'из', 'для', 'по', 'при', 'через', 'под', 'над', 'или', 'и', 'а', 'но'];
    const wordCount = cleanText.split(/\s+/).length;
    const serviceWordCount = serviceWords.filter(word => 
      lowerCleanText.includes(` ${word} `) || 
      lowerCleanText.startsWith(`${word} `) || 
      lowerCleanText.endsWith(` ${word}`)
    ).length;
    
    // Если больше 25% служебных слов - скорее всего это описание
    if (wordCount > 2 && serviceWordCount / wordCount > 0.25) return false;
    
    // Исключаем тексты с двоеточием (типичные для описаний/категорий)
    if (cleanText.includes(':') && !cleanText.match(/^[A-Za-zА-Яа-я0-9\s]+:\s*[A-Za-zА-Яа-я0-9\s,]+$/)) return false;
    
    // Исключаем тексты со скобками, если они слишком описательные
    if (cleanText.includes('(') && cleanText.includes(')') && wordCount > 4) return false;
    
    return true;
  };

  const handleShopClick = async (shopInfo: ShopInfo) => {
    console.log('🏪 Click on shop!', { shopInfo, currentUserId });
    
    if (!currentUserId) {
      callbacks.onShowToast(
        "Ошибка",
        "Необходимо войти в систему",
        "destructive"
      );
      return;
    }

    // Находим VK ссылку, связанную с этим конкретным магазином
    const vkLink = findVkLinkForShopLine(content, shopInfo.startIndex, shopInfo.endIndex, shopInfo.shopName);
    
    if (!vkLink) {
      callbacks.onShowToast(
        "❌ VK ссылка не найдена",
        `Для магазина "${shopInfo.shopName}" не найдена соответствующая VK ссылка`,
        "destructive"
      );
      return;
    }
    
    console.log('🔗 Using VK link for shop:', { shopName: shopInfo.shopName, vkLink });

    // Отмечаем магазин как кликнутый
    markShopAsClicked(vkLink);

    // Подготавливаем сообщение для магазина
    const initialMessage = `Здравствуйте! Интересует сотрудничество с магазином "${shopInfo.shopName}". 
${shopInfo.membersCount ? `Заметили, что у вас ${shopInfo.membersCount.toLocaleString()} подписчиков` : ''}. 
Хотели бы обсудить возможности совместной работы.`;

    // Открываем контакт через shared helper
    await openVkContactByLink(
      vkLink,
      callbacks,
      initialMessage,
      shopInfo.shopName,
      currentUserId
    );
  };

  const parseShops = (text: string): ShopInfo[] => {
    return findShopsInText(text);
  };

  const renderContentWithClickableShops = () => {
    const shops = parseShops(content);
    
    if (shops.length === 0) {
      // Нет магазинов - рендерим обычный текст с переносами строк
      return (
        <div className="text-xs">
          {content.split('\n').map((line, index) => (
            <div key={index}>{line || '\u00A0'}</div>
          ))}
        </div>
      );
    }

    // Дедупликация: отслеживаем уже использованные VK ссылки
    const usedVkLinks = new Set<string>();
    const validShops: ShopInfo[] = [];
    let duplicateCount = 0;

    shops.forEach((shop) => {
      const vkLink = findVkLinkForShopLine(content, shop.startIndex, shop.endIndex, shop.shopName);
      const normalizedLink = vkLink ? normalizeVkLink(vkLink) : '';
      
      // Пропускаем магазины без VK ссылок или с дублирующимися ссылками
      if (!vkLink) {
        console.warn(`⚠️ Shop "${shop.shopName}" skipped: no VK link found`);
        return;
      }
      
      if (usedVkLinks.has(normalizedLink)) {
        console.warn(`⚠️ Shop "${shop.shopName}" skipped: duplicate VK link ${vkLink}`);
        duplicateCount++;
        return;
      }
      
      usedVkLinks.add(normalizedLink);
      validShops.push(shop);
    });

    // Показываем предупреждение, если были пропущены магазины из-за дубликатов
    if (duplicateCount > 0) {
      console.warn(`🚨 Deduplication: ${duplicateCount} shop(s) with duplicate VK links were skipped`);
    }

    const elements: JSX.Element[] = [];
    let lastIndex = 0;

    validShops.forEach((shop, index) => {
      // Добавляем текст до магазина с правильными переносами строк
      if (shop.startIndex > lastIndex) {
        const textBefore = content.slice(lastIndex, shop.startIndex);
        if (textBefore.trim()) {
          elements.push(
            <div key={`text-${index}`} className="text-xs">
              {textBefore.split('\n').map((line, lineIndex) => (
                <div key={lineIndex}>{line || '\u00A0'}</div>
              ))}
            </div>
          );
        }
      }

      // Получаем VK ссылку для отображения
      const vkLink = findVkLinkForShopLine(content, shop.startIndex, shop.endIndex);
      const displayLink = vkLink ? vkLink.replace('https://', '').replace('http://', '') : 'vk.com';

      // Определяем, был ли этот магазин уже кликнут
      const isClicked = isShopClicked(vkLink || '');

      // Определяем цвета в зависимости от состояния
      const baseClasses = isClicked 
        ? "bg-gray-500/20 hover:bg-gray-500/40 border-gray-400/50 hover:border-gray-400"     // Серый для кликнутых
        : "bg-green-500/20 hover:bg-green-500/40 border-green-400/50 hover:border-green-400";   // Зеленый для новых

      const textColor = isClicked ? "text-gray-200" : "text-green-200";
      const linkColor = isClicked ? "text-gray-400/70" : "text-green-400/70";
      
      const shadowColor = isClicked 
        ? 'rgba(156, 163, 175, 0.15)'  // Серый для кликнутых
        : 'rgba(34, 197, 94, 0.15)';   // Зеленый для новых

      const borderColor = isClicked 
        ? 'rgba(156, 163, 175, 0.4)' 
        : 'rgba(34, 197, 94, 0.4)';

      // Добавляем компактный кликабельный магазин
      elements.push(
        <div
          key={`shop-${index}`}
          className={`clickable-shop cursor-pointer ${baseClasses} rounded-md px-1 py-0.5 my-0.5 transition-all duration-200 transform hover:-translate-y-0.5 hover:shadow-lg inline-block w-full`}
          onClick={() => handleShopClick(shop)}
          title={`Нажмите, чтобы написать магазину "${shop.shopName}"${isClicked ? ' (уже связывались)' : ''}`}
          data-testid={`clickable-shop-${index}`}
          style={{ 
            boxShadow: `0 0 6px ${shadowColor}`,
            border: `1px solid ${borderColor}`
          }}
        >
          <div className="flex justify-between items-center">
            {/* Название магазина слева */}
            <span className={`font-bold ${textColor} text-xs leading-tight truncate flex-1 pr-2`}>
              {shop.shopName}
            </span>
            
            {/* VK ссылка справа */}
            <span className={`${linkColor} text-[10px] leading-tight flex-shrink-0`}>
              {displayLink}
            </span>
          </div>
        </div>
      );

      lastIndex = shop.endIndex;
    });

    // Добавляем оставшийся текст после последнего магазина с переносами строк
    if (lastIndex < content.length) {
      const textAfter = content.slice(lastIndex);
      if (textAfter.trim()) {
        elements.push(
          <div key="text-end" className="text-xs">
            {textAfter.split('\n').map((line, lineIndex) => (
              <div key={lineIndex}>{line || '\u00A0'}</div>
            ))}
          </div>
        );
      }
    }

    return <div className="space-y-1">{elements}</div>;
  };

  return renderContentWithClickableShops();
}