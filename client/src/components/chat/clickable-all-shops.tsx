import { useState, useEffect } from 'react';
import { openVkContactByLink, findVkLinkForShopLine, VkContactOpenerCallbacks } from '@/lib/vk-contact-opener';
import { getLocalStorageKey, ChatType } from '@/lib/cache-keys';
import { WholesaleClientWithUser } from '@shared/schema';
import { apiRequest } from '@/lib/queryClient';

interface ClickableAllShopsProps {
  content: string;
  messageId: string;
  chatType: string;
  currentUserId?: string;
  vkCallbacks: VkContactOpenerCallbacks;
  onOpenClientModal: (client: WholesaleClientWithUser) => void;
  onShowToast: (title: string, description: string, variant?: 'default' | 'destructive') => void;
}

interface ShopInfo {
  type: 'vk' | 'web';
  fullText: string;
  shopName: string;
  startIndex: number;
  endIndex: number;
  url: string;
  membersCount?: number;
  description?: string;
}

// Функция для нормализации URL
const normalizeUrl = (raw: string): string => {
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

export function ClickableAllShops({ 
  content, 
  messageId, 
  chatType, 
  currentUserId,
  vkCallbacks,
  onOpenClientModal,
  onShowToast
}: ClickableAllShopsProps) {

  const [clickedVkShops, setClickedVkShops] = useState<Set<string>>(new Set());
  const [clickedWebUrls, setClickedWebUrls] = useState<Set<string>>(new Set());
  const [loadingUrls, setLoadingUrls] = useState<Set<string>>(new Set());

  // Получаем namespace ключи для localStorage
  const getVkStorageKey = (): string | null => {
    if (!currentUserId) return null;
    return getLocalStorageKey('clickedShops', currentUserId, chatType as ChatType);
  };

  const getWebStorageKey = (): string | null => {
    if (!currentUserId) return null;
    return getLocalStorageKey('clickedWebResults', currentUserId, chatType as ChatType);
  };

  // Загружаем данные из localStorage при инициализации
  useEffect(() => {
    const vkKey = getVkStorageKey();
    const webKey = getWebStorageKey();

    if (vkKey) {
      try {
        const stored = JSON.parse(localStorage.getItem(vkKey) || '[]') as string[];
        const normalized = Array.from(new Set(stored.map((link: string) => normalizeUrl(link))));
        setClickedVkShops(new Set<string>(normalized));
      } catch {
        setClickedVkShops(new Set());
      }
    }

    if (webKey) {
      try {
        const stored = JSON.parse(localStorage.getItem(webKey) || '[]') as string[];
        const normalized = Array.from(new Set(stored.map((url: string) => normalizeUrl(url))));
        setClickedWebUrls(new Set<string>(normalized));
      } catch {
        setClickedWebUrls(new Set());
      }
    }
  }, [currentUserId, chatType]);

  // Функции для сохранения кликов
  const markVkShopAsClicked = (vkLink: string): void => {
    const storageKey = getVkStorageKey();
    if (!storageKey) return;

    const normalizedLink = normalizeUrl(vkLink);
    setClickedVkShops(prev => {
      const next = new Set(prev);
      if (!next.has(normalizedLink)) {
        next.add(normalizedLink);
        localStorage.setItem(storageKey, JSON.stringify(Array.from(next)));
      }
      return next;
    });
  };

  const markWebUrlAsClicked = (url: string): void => {
    const storageKey = getWebStorageKey();
    if (!storageKey) return;

    const normalizedUrl = normalizeUrl(url);
    setClickedWebUrls(prev => {
      const next = new Set(prev);
      if (!next.has(normalizedUrl)) {
        next.add(normalizedUrl);
        localStorage.setItem(storageKey, JSON.stringify(Array.from(next)));
      }
      return next;
    });
  };

  // Извлечение URL из текста
  const extractUrls = (text: string): string[] => {
    const urlRegex = /(https?:\/\/[^\s)\]]+)/gi;
    const matches = text.match(urlRegex) || [];
    return Array.from(new Set(matches));
  };

  // Проверка, является ли текст похожим на название магазина
  const isLikelyShopName = (text: string): boolean => {
    const cleanText = text.replace(/\*{1,3}([^*]+)\*{1,3}/g, '$1').trim();
    
    if (cleanText.length > 50) return false;
    
    const excludeWords = [
      'по заявкам', 'поставщиков', 'ассортиментом', 'сегмент', 'категория',
      'раздел', 'направление', 'специализация', 'для клиентов', 'предназначен',
      'включает', 'представляет', 'охватывает', 'содержит', 'состоит'
    ];
    
    const lowerCleanText = cleanText.toLowerCase();
    if (excludeWords.some(word => lowerCleanText.includes(word))) return false;
    
    return true;
  };

  // Парсинг названия магазина и описания
  const parseShopNameAndDescription = (rawName: string, additionalInfo?: string) => {
    let shopName = rawName
      .replace(/\*{1,3}([^*]+)\*{1,3}/g, '$1')
      .replace(/[`'"«»""'']/g, '')
      .trim();
    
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

  // Вычисление позиции строки в тексте
  const calculateLinePosition = (lines: string[], lineIndex: number, line: string) => {
    let startIndex = 0;
    for (let i = 0; i < lineIndex; i++) {
      startIndex += lines[i].length + 1;
    }
    const endIndex = startIndex + line.length;
    
    return { startIndex, endIndex };
  };

  // Поиск всех магазинов (VK и веб) в тексте
  const findAllShopsInText = (text: string): ShopInfo[] => {
    const shops: ShopInfo[] = [];
    const lines = text.split('\n');
    
    lines.forEach((line, lineIndex) => {
      const bulletPattern = /^[\s]*(?:[•\-*●‣⁃▪▫◾◽▸▹►▻⭐🔥💎🏆🎯💪🌟✨🚀💫⚡]|\d+\.|\d+\))\s*/;
      
      if (!bulletPattern.test(line)) return;
      
      const cleanLine = line.replace(bulletPattern, '').trim();
      if (!cleanLine) return;
      
      // Ищем ВСЕ URL в строке или рядом
      let urlsInLine = extractUrls(line);
      
      // Если URL не найдены в текущей строке, проверяем следующие 2 строки
      if (urlsInLine.length === 0) {
        for (let i = 1; i <= 2; i++) {
          const nextLine = lines[lineIndex + i];
          if (nextLine) {
            const nextUrls = extractUrls(nextLine);
            if (nextUrls.length > 0) {
              urlsInLine = nextUrls;
              break;
            }
          }
        }
      }
      
      if (urlsInLine.length === 0) return;
      
      // Для каждого URL создаём отдельный магазин
      urlsInLine.forEach(foundUrl => {
        // Определяем тип магазина
        const isVkShop = foundUrl.includes('vk.com');
        
        // Паттерн 1: Название с числом подписчиков в скобках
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
              type: isVkShop ? 'vk' : 'web',
              fullText: line.trim(),
              shopName,
              startIndex,
              endIndex,
              url: foundUrl,
              membersCount,
              description
            });
            return;
          }
        }
        
        // Паттерн 2: Название с описанием через разделители
        const descriptionMatch = cleanLine.match(/^(.+?)(?:\s*[-/|—–]\s*|(?:\s+[🔥⭐💎🏆🎯💪🌟✨🚀💫⚡]\s*))(.+)$/);
        
        if (descriptionMatch) {
          const shopNameRaw = descriptionMatch[1]?.trim();
          const descriptionRaw = descriptionMatch[2]?.trim();
          
          if (shopNameRaw && shopNameRaw.length > 0 && isLikelyShopName(shopNameRaw)) {
            const { shopName } = parseShopNameAndDescription(shopNameRaw);
            const { startIndex, endIndex } = calculateLinePosition(lines, lineIndex, line);
            
            shops.push({
              type: isVkShop ? 'vk' : 'web',
              fullText: line.trim(),
              shopName,
              startIndex,
              endIndex,
              url: foundUrl,
              membersCount: undefined,
              description: descriptionRaw
            });
            return;
          }
        }
        
        // Паттерн 3: Простое название магазина
        if (cleanLine.length > 2 && !cleanLine.includes('http') && isLikelyShopName(cleanLine)) {
          const { shopName, description } = parseShopNameAndDescription(cleanLine);
          
          if (shopName && shopName.length > 0) {
            const { startIndex, endIndex } = calculateLinePosition(lines, lineIndex, line);
            
            shops.push({
              type: isVkShop ? 'vk' : 'web',
              fullText: line.trim(),
              shopName,
              startIndex,
              endIndex,
              url: foundUrl,
              membersCount: undefined,
              description
            });
          }
        }
      }); // закрываем forEach по URL
    });
    
    return shops;
  };

  // Обработчик клика на VK магазин
  const handleVkShopClick = async (shop: ShopInfo) => {
    console.log('🏪 Click on VK shop!', { shop, currentUserId });
    
    if (!currentUserId) {
      vkCallbacks.onShowToast(
        "Ошибка",
        "Необходимо войти в систему",
        "destructive"
      );
      return;
    }

    // 🎯 ИСПРАВЛЕНИЕ: Используем shop.url напрямую, так как он уже был извлечён при парсинге
    const vkLink = shop.url;
    
    console.log('🔍 DEBUG vkLink:', { vkLink, shopUrl: shop.url, shopType: shop.type });
    
    if (!vkLink) {
      console.log('❌ No VK link found for shop - vkLink is', typeof vkLink, vkLink);
      vkCallbacks.onShowToast(
        "❌ VK ссылка не найдена",
        `Для магазина "${shop.shopName}" не найдена соответствующая VK ссылка`,
        "destructive"
      );
      return;
    }
    
    console.log('✅ VK link is valid, opening contact:', vkLink);

    markVkShopAsClicked(vkLink);

    const initialMessage = `Здравствуйте! Интересует сотрудничество с магазином "${shop.shopName}". 
${shop.membersCount ? `Заметили, что у вас ${shop.membersCount.toLocaleString()} подписчиков` : ''}. 
Хотели бы обсудить возможности совместной работы.`;

    await openVkContactByLink(
      vkLink,
      vkCallbacks,
      initialMessage,
      shop.shopName,
      currentUserId
    );
  };

  // Обработчик клика на веб магазин
  const handleWebShopClick = async (shop: ShopInfo) => {
    console.log('🌐 Click on web shop:', shop);
    
    if (!currentUserId) {
      onShowToast(
        "Ошибка",
        "Необходимо войти в систему",
        "destructive"
      );
      return;
    }

    setLoadingUrls(prev => new Set(prev).add(shop.url));

    try {
      onShowToast(
        "🔍 Парсинг сайта",
        `Извлекаем контакты с ${shop.shopName}...`,
      );

      const response = await apiRequest('/api/clients/parse-web', {
        method: 'POST',
        body: JSON.stringify({
          url: shop.url,
          companyName: shop.shopName,
          userId: currentUserId
        })
      });

      if (!response.ok) {
        throw new Error('Failed to parse web contact');
      }

      const data = await response.json() as { 
        client: WholesaleClientWithUser; 
        isNew: boolean 
      };

      markWebUrlAsClicked(shop.url);
      onOpenClientModal(data.client);

      onShowToast(
        data.isNew ? "✅ Контакт добавлен" : "✅ Контакт найден",
        data.isNew 
          ? `${shop.shopName} добавлен в базу клиентов`
          : `${shop.shopName} уже был в базе клиентов`,
      );

    } catch (error) {
      console.error('❌ Ошибка парсинга веб-магазина:', error);
      onShowToast(
        "❌ Ошибка парсинга",
        `Не удалось извлечь контакты с ${shop.shopName}`,
        "destructive"
      );
    } finally {
      setLoadingUrls(prev => {
        const next = new Set(prev);
        next.delete(shop.url);
        return next;
      });
    }
  };

  const renderShopButton = (shop: ShopInfo, index: number) => {
    const isVkClicked = shop.type === 'vk' && clickedVkShops.has(normalizeUrl(shop.url));
    const isWebClicked = shop.type === 'web' && clickedWebUrls.has(normalizeUrl(shop.url));
    const isClicked = isVkClicked || isWebClicked;
    const isLoading = loadingUrls.has(shop.url);
    
    let baseClasses, textColor, linkColor, shadowColor, borderColor;
    
    if (shop.type === 'vk') {
      baseClasses = isClicked 
        ? "bg-gray-500/20 hover:bg-gray-500/40 border-gray-400/50 hover:border-gray-400"
        : "bg-green-500/20 hover:bg-green-500/40 border-green-400/50 hover:border-green-400";
      textColor = isClicked ? "text-gray-200" : "text-green-200";
      linkColor = isClicked ? "text-gray-400/70" : "text-green-400/70";
      shadowColor = isClicked ? 'rgba(156, 163, 175, 0.15)' : 'rgba(34, 197, 94, 0.15)';
      borderColor = isClicked ? 'rgba(156, 163, 175, 0.4)' : 'rgba(34, 197, 94, 0.4)';
    } else {
      baseClasses = isClicked 
        ? "bg-purple-500/20 hover:bg-purple-500/40 border-purple-400/50 hover:border-purple-400"
        : "bg-blue-500/20 hover:bg-blue-500/40 border-blue-400/50 hover:border-blue-400";
      textColor = isClicked ? "text-purple-200" : "text-blue-200";
      linkColor = isClicked ? "text-purple-400/70" : "text-blue-400/70";
      shadowColor = isClicked ? 'rgba(168, 85, 247, 0.15)' : 'rgba(59, 130, 246, 0.15)';
      borderColor = isClicked ? 'rgba(168, 85, 247, 0.4)' : 'rgba(59, 130, 246, 0.4)';
    }

    const displayUrl = shop.url.replace(/^https?:\/\//, '').substring(0, 40);

    return (
      <div
        key={`shop-${shop.type}-${index}`}
        className={`clickable-shop cursor-pointer ${baseClasses} rounded-md px-1 py-0.5 my-0.5 transition-all duration-200 transform hover:-translate-y-0.5 hover:shadow-lg inline-block w-full ${isLoading ? 'opacity-50 pointer-events-none' : ''}`}
        onClick={() => shop.type === 'vk' ? handleVkShopClick(shop) : handleWebShopClick(shop)}
        title={`Нажмите, чтобы ${shop.type === 'vk' ? 'написать магазину' : 'извлечь контакты с'} "${shop.shopName}"${isClicked ? ` (${shop.type === 'vk' ? 'уже связывались' : 'уже добавлен'})` : ''}`}
        data-testid={`clickable-${shop.type}-shop-${index}`}
        style={{ 
          boxShadow: `0 0 6px ${shadowColor}`,
          border: `1px solid ${borderColor}`
        }}
      >
        <div className="flex justify-between items-center">
          <span className={`font-bold ${textColor} text-xs leading-tight truncate flex-1 pr-2`}>
            {isLoading ? '⏳ ' : ''}{shop.shopName}
          </span>
          <span className={`${linkColor} text-[10px] leading-tight flex-shrink-0`}>
            {displayUrl}
          </span>
        </div>
      </div>
    );
  };

  const renderContentWithAllShops = () => {
    const allShops = findAllShopsInText(content);
    
    if (allShops.length === 0) {
      return (
        <div className="text-xs">
          {content.split('\n').map((line, index) => (
            <div key={index}>{line || '\u00A0'}</div>
          ))}
        </div>
      );
    }

    const usedUrls = new Set<string>();
    const validShops: ShopInfo[] = [];

    allShops.forEach((shop) => {
      const normalizedUrl = normalizeUrl(shop.url);
      if (usedUrls.has(normalizedUrl)) {
        console.warn(`⚠️ Shop "${shop.shopName}" skipped: duplicate URL ${shop.url}`);
        return;
      }
      usedUrls.add(normalizedUrl);
      validShops.push(shop);
    });

    const vkShops = validShops.filter(shop => shop.type === 'vk');
    const webShops = validShops.filter(shop => shop.type === 'web');
    
    const hasVkShops = vkShops.length > 0;
    const hasWebShops = webShops.length > 0;
    const hasBothTypes = hasVkShops && hasWebShops;

    const elements: JSX.Element[] = [];

    if (hasVkShops) {
      if (hasBothTypes) {
        elements.push(
          <div key="vk-header" className="text-xs font-semibold text-green-400 mt-2 mb-1 flex items-center gap-1">
            <span className="inline-block w-2 h-2 bg-green-500 rounded-full"></span>
            ВК магазины
          </div>
        );
      }
      
      vkShops.forEach((shop, index) => {
        elements.push(renderShopButton(shop, index));
      });
    }

    if (hasWebShops) {
      if (hasBothTypes) {
        elements.push(
          <div key="web-header" className="text-xs font-semibold text-blue-400 mt-3 mb-1 flex items-center gap-1">
            <span className="inline-block w-2 h-2 bg-blue-500 rounded-full"></span>
            ВЕБ магазины
          </div>
        );
      }
      
      webShops.forEach((shop, index) => {
        elements.push(renderShopButton(shop, index));
      });
    }

    return <div className="space-y-1">{elements}</div>;
  };

  return renderContentWithAllShops();
}
