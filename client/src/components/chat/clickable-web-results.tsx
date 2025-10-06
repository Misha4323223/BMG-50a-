import { useState, useEffect } from 'react';
import { WholesaleClientWithUser } from '@shared/schema';
import { getLocalStorageKey, ChatType } from '@/lib/cache-keys';

interface ClickableWebResultsProps {
  content: string;
  messageId: string;
  chatType: string;
  currentUserId?: string;
  onOpenClientModal: (client: WholesaleClientWithUser) => void;
  onShowToast: (title: string, description: string, variant?: 'default' | 'destructive') => void;
}

interface WebResultInfo {
  fullText: string;
  siteName: string;
  url: string;
  startIndex: number;
  endIndex: number;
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

export function ClickableWebResults({ 
  content, 
  messageId, 
  chatType, 
  currentUserId,
  onOpenClientModal,
  onShowToast
}: ClickableWebResultsProps) {

  const [clickedUrls, setClickedUrls] = useState<Set<string>>(new Set());
  const [loadingUrls, setLoadingUrls] = useState<Set<string>>(new Set());

  // Получаем namespace ключ для localStorage
  const getStorageKey = (): string | null => {
    if (!currentUserId) return null;
    return getLocalStorageKey('clickedWebResults', currentUserId, chatType as ChatType);
  };

  // Загружаем данные из localStorage при инициализации
  useEffect(() => {
    const storageKey = getStorageKey();
    if (!storageKey) {
      setClickedUrls(new Set());
      return;
    }

    try {
      const stored = JSON.parse(localStorage.getItem(storageKey) || '[]') as string[];
      const normalized = Array.from(new Set(stored.map((url: string) => normalizeUrl(url))));
      setClickedUrls(new Set<string>(normalized));
      localStorage.setItem(storageKey, JSON.stringify(normalized));
    } catch {
      setClickedUrls(new Set());
    }
  }, [currentUserId, chatType]);

  // Функция для проверки кликнутых URL
  const isUrlClicked = (url: string): boolean => {
    return clickedUrls.has(normalizeUrl(url));
  };

  // Функция для сохранения клика
  const markUrlAsClicked = (url: string): void => {
    const storageKey = getStorageKey();
    if (!storageKey) return;

    const normalizedUrl = normalizeUrl(url);
    setClickedUrls(prev => {
      const next = new Set(prev);
      if (!next.has(normalizedUrl)) {
        next.add(normalizedUrl);
        localStorage.setItem(storageKey, JSON.stringify(Array.from(next)));
      }
      return next;
    });
  };

  // Функция для извлечения URL из текста
  const extractUrls = (text: string): string[] => {
    // Улучшенная регулярка: останавливаемся на скобках ), ], пробелах
    const urlRegex = /(https?:\/\/[^\s)\]]+)/gi;
    const matches = text.match(urlRegex) || [];
    return Array.from(new Set(matches)); // Уникальные URL
  };

  // Функция для поиска веб-результатов
  const findWebResultsInText = (text: string): WebResultInfo[] => {
    const results: WebResultInfo[] = [];
    const lines = text.split('\n');
    
    lines.forEach((line, lineIndex) => {
      // Паттерн для bullet points
      const bulletPattern = /^[\s]*(?:[•\-*●‣⁃▪▫◾◽▸▹►▻⭐🔥💎🏆🎯💪🌟✨🚀💫⚡]|\d+\.|\d+\))\s*/;
      
      if (!bulletPattern.test(line)) return;
      
      // Убираем bullet point
      const cleanLine = line.replace(bulletPattern, '').trim();
      if (!cleanLine) return;
      
      // Ищем URL в строке или рядом
      const urlsInLine = extractUrls(line).filter(u => !u.includes('vk.com'));
      if (urlsInLine.length === 0) {
        // Проверяем следующие 2 строки
        for (let i = 1; i <= 2; i++) {
          const nextLine = lines[lineIndex + i];
          if (nextLine) {
            const nextUrls = extractUrls(nextLine).filter(u => !u.includes('vk.com'));
            if (nextUrls.length > 0) {
              urlsInLine.push(nextUrls[0]);
              break;
            }
          }
        }
      }
      
      if (urlsInLine.length === 0) return;
      
      const url = urlsInLine[0];
      
      // Исключаем VK ссылки (их обрабатывает ClickableShops)
      if (url.includes('vk.com')) return;
      
      // Парсим название и описание
      const nameDescMatch = cleanLine.match(/^(.+?)(?:\s*[-–—]\s*(.+))?$/);
      let siteName = nameDescMatch ? nameDescMatch[1].trim() : cleanLine;
      const description = nameDescMatch && nameDescMatch[2] ? nameDescMatch[2].trim() : undefined;
      
      // Убираем markdown форматирование из названия (**, __, [], и т.д.)
      siteName = siteName
        .replace(/\*\*(.+?)\*\*/g, '$1')  // **bold** -> bold
        .replace(/__(.+?)__/g, '$1')      // __bold__ -> bold
        .replace(/\[(.+?)\]\(.+?\)/g, '$1') // [text](url) -> text
        .trim();
      
      // Вычисляем позицию
      let startIndex = 0;
      for (let i = 0; i < lineIndex; i++) {
        startIndex += lines[i].length + 1;
      }
      const endIndex = startIndex + line.length;
      
      results.push({
        fullText: line.trim(),
        siteName: siteName.substring(0, 100),
        url,
        startIndex,
        endIndex,
        description
      });
    });
    
    return results;
  };

  // Обработчик клика на веб-результат
  const handleWebResultClick = async (result: WebResultInfo) => {
    console.log('🌐 Click on web result:', result);
    
    if (!currentUserId) {
      onShowToast(
        "Ошибка",
        "Необходимо войти в систему",
        "destructive"
      );
      return;
    }

    // Отмечаем URL как загружаемый
    setLoadingUrls(prev => new Set(prev).add(result.url));

    try {
      onShowToast(
        "🔍 Парсинг сайта",
        `Извлекаем контакты с ${result.siteName}...`,
      );

      // Вызываем API для парсинга и сохранения
      const response = await fetch('/api/clients/parse-web', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          url: result.url,
          companyName: result.siteName,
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

      console.log('✅ Результат парсинга:', data);

      // Отмечаем как кликнутый
      markUrlAsClicked(result.url);

      // Открываем модальное окно клиента
      onOpenClientModal(data.client);

      onShowToast(
        data.isNew ? "✅ Контакт добавлен" : "✅ Контакт найден",
        data.isNew 
          ? `${result.siteName} добавлен в базу клиентов`
          : `${result.siteName} уже был в базе клиентов`,
      );

    } catch (error) {
      console.error('❌ Ошибка парсинга веб-результата:', error);
      onShowToast(
        "❌ Ошибка парсинга",
        `Не удалось извлечь контакты с ${result.siteName}`,
        "destructive"
      );
    } finally {
      // Убираем из загружаемых
      setLoadingUrls(prev => {
        const next = new Set(prev);
        next.delete(result.url);
        return next;
      });
    }
  };

  const renderContentWithClickableWebResults = () => {
    const webResults = findWebResultsInText(content);
    
    if (webResults.length === 0) {
      return (
        <div className="text-xs">
          {content.split('\n').map((line, index) => (
            <div key={index}>{line || '\u00A0'}</div>
          ))}
        </div>
      );
    }

    // Дедупликация по URL
    const usedUrls = new Set<string>();
    const validResults: WebResultInfo[] = [];

    webResults.forEach((result) => {
      const normalizedUrl = normalizeUrl(result.url);
      if (usedUrls.has(normalizedUrl)) {
        console.warn(`⚠️ Web result "${result.siteName}" skipped: duplicate URL ${result.url}`);
        return;
      }
      usedUrls.add(normalizedUrl);
      validResults.push(result);
    });

    const elements: JSX.Element[] = [];
    let lastIndex = 0;

    validResults.forEach((result, index) => {
      // Добавляем текст до результата
      if (result.startIndex > lastIndex) {
        const textBefore = content.slice(lastIndex, result.startIndex);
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

      const isClicked = isUrlClicked(result.url);
      const isLoading = loadingUrls.has(result.url);
      
      // Определяем цвета
      const baseClasses = isClicked 
        ? "bg-purple-500/20 hover:bg-purple-500/40 border-purple-400/50 hover:border-purple-400"
        : "bg-blue-500/20 hover:bg-blue-500/40 border-blue-400/50 hover:border-blue-400";

      const textColor = isClicked ? "text-purple-200" : "text-blue-200";
      const urlColor = isClicked ? "text-purple-400/70" : "text-blue-400/70";
      
      const shadowColor = isClicked 
        ? 'rgba(168, 85, 247, 0.15)'
        : 'rgba(59, 130, 246, 0.15)';

      const borderColor = isClicked 
        ? 'rgba(168, 85, 247, 0.4)' 
        : 'rgba(59, 130, 246, 0.4)';

      // Сокращаем URL для отображения
      const displayUrl = result.url.replace(/^https?:\/\//, '').substring(0, 40);

      elements.push(
        <div
          key={`result-${index}`}
          className={`clickable-web-result cursor-pointer ${baseClasses} rounded-md px-1 py-0.5 my-0.5 transition-all duration-200 transform hover:-translate-y-0.5 hover:shadow-lg inline-block w-full ${isLoading ? 'opacity-50 pointer-events-none' : ''}`}
          onClick={() => handleWebResultClick(result)}
          title={`Нажмите, чтобы извлечь контакты с "${result.siteName}"${isClicked ? ' (уже добавлен)' : ''}`}
          data-testid={`clickable-web-result-${index}`}
          style={{ 
            boxShadow: `0 0 6px ${shadowColor}`,
            border: `1px solid ${borderColor}`
          }}
        >
          <div className="flex justify-between items-center">
            <span className={`font-bold ${textColor} text-xs leading-tight truncate flex-1 pr-2`}>
              {isLoading ? '⏳ ' : ''}{result.siteName}
            </span>
            <span className={`${urlColor} text-[10px] leading-tight flex-shrink-0`}>
              {displayUrl}
            </span>
          </div>
        </div>
      );

      lastIndex = result.endIndex;
    });

    // Добавляем оставшийся текст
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

  return renderContentWithClickableWebResults();
}
