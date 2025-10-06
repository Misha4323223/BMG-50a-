import puppeteer, { Browser, Page } from 'puppeteer';
import { execSync } from 'child_process';

interface ParsedContact {
  companyName: string;
  website: string;
  contactEmail?: string;
  contactPhone?: string;
  socialMedia?: string[];
  description?: string;
  region?: string;
}

export class WebContactParserService {
  
  /**
   * Парсит контактную информацию с веб-сайта
   */
  async parseWebContact(url: string): Promise<ParsedContact> {
    let browser: Browser | null = null;
    
    try {
      console.log('🔍 Начинаем парсинг веб-сайта:', url);
      
      // Валидация URL
      const parsedUrl = new URL(url);
      if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
        throw new Error('Недопустимый протокол URL. Поддерживаются только HTTP и HTTPS.');
      }
      
      // Запускаем браузер
      browser = await this.launchBrowser();
      const page = await browser.newPage();
      
      // Устанавливаем user agent и viewport
      await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
      await page.setViewport({ width: 1920, height: 1080 });
      
      // Переходим на сайт с таймаутом
      console.log('🌐 Загружаем страницу:', url);
      await page.goto(url, { 
        waitUntil: 'networkidle2',
        timeout: 30000 
      });
      
      // Ждем загрузки контента
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      // Извлекаем данные со страницы
      const contactData = await page.evaluate(() => {
        // Функция для извлечения email из текста
        const extractEmails = (text: string): string[] => {
          const emailRegex = /([a-zA-Z0-9._-]+@[a-zA-Z0-9._-]+\.[a-zA-Z0-9_-]+)/gi;
          const matches = text.match(emailRegex) || [];
          // Фильтруем типичные не-контактные email
          return matches.filter(email => 
            !email.includes('example.com') && 
            !email.includes('test.com') &&
            !email.includes('wix.com') &&
            !email.includes('placeholder')
          );
        };
        
        // Функция для извлечения телефонов
        const extractPhones = (text: string): string[] => {
          const phoneRegex = /(\+?[78][\s\-]?\(?\d{3}\)?[\s\-]?\d{3}[\s\-]?\d{2}[\s\-]?\d{2})/gi;
          return text.match(phoneRegex) || [];
        };
        
        // Функция для извлечения социальных сетей
        const extractSocialMedia = (): string[] => {
          const socialLinks: string[] = [];
          const links = Array.from(document.querySelectorAll('a[href]'));
          
          links.forEach(link => {
            const href = (link as HTMLAnchorElement).href;
            if (
              href.includes('vk.com/') ||
              href.includes('instagram.com/') ||
              href.includes('facebook.com/') ||
              href.includes('t.me/') ||
              href.includes('telegram.me/') ||
              href.includes('twitter.com/') ||
              href.includes('youtube.com/')
            ) {
              socialLinks.push(href);
            }
          });
          
          return Array.from(new Set(socialLinks));
        };
        
        // Получаем весь текст страницы
        const bodyText = document.body.innerText;
        
        // Извлекаем название компании (из title или h1)
        const title = document.title;
        const h1 = document.querySelector('h1')?.innerText || '';
        const companyName = h1 || title || 'Неизвестная компания';
        
        // Извлекаем описание (из meta description или первый абзац)
        const metaDescription = document.querySelector('meta[name="description"]')?.getAttribute('content');
        const firstParagraph = document.querySelector('p')?.innerText;
        const description = metaDescription || firstParagraph || '';
        
        // Извлекаем email и телефоны
        const emails = extractEmails(bodyText);
        const phones = extractPhones(bodyText);
        const socialMedia = extractSocialMedia();
        
        // Пытаемся определить регион из текста
        const regions = [
          { pattern: /москв|msk|moscow/i, value: 'moscow' },
          { pattern: /санкт-петербург|спб|питер|spb/i, value: 'spb' },
          { pattern: /екатеринбург|екб/i, value: 'ekb' },
          { pattern: /новосибирск|нск/i, value: 'nsk' },
          { pattern: /казан/i, value: 'kzn' },
        ];
        
        let detectedRegion = '';
        for (const region of regions) {
          if (region.pattern.test(bodyText)) {
            detectedRegion = region.value;
            break;
          }
        }
        
        return {
          companyName: companyName.substring(0, 200), // Ограничиваем длину
          description: description.substring(0, 500),
          emails,
          phones,
          socialMedia,
          region: detectedRegion
        };
      });
      
      console.log('✅ Парсинг завершен:', {
        companyName: contactData.companyName,
        emailsFound: contactData.emails.length,
        phonesFound: contactData.phones.length,
        socialMediaFound: contactData.socialMedia.length
      });
      
      // Закрываем браузер
      await browser.close();
      
      // Формируем результат
      const result: ParsedContact = {
        companyName: contactData.companyName,
        website: url,
        contactEmail: contactData.emails[0], // Берем первый email
        contactPhone: contactData.phones[0], // Берем первый телефон
        socialMedia: contactData.socialMedia.length > 0 ? contactData.socialMedia : undefined,
        description: contactData.description || undefined,
        region: contactData.region || undefined
      };
      
      return result;
      
    } catch (error) {
      console.error('❌ Ошибка парсинга веб-контакта:', error);
      
      if (browser) {
        try {
          await browser.close();
        } catch (e) {
          console.error('❌ Ошибка закрытия браузера:', e);
        }
      }
      
      throw new Error(`Не удалось спарсить веб-сайт: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  
  /**
   * Запускает браузер Puppeteer
   */
  private async launchBrowser(): Promise<Browser> {
    try {
      console.log('🚀 Запуск Puppeteer браузера...');
      
      // Динамически находим путь к Chromium
      let executablePath: string | undefined;
      try {
        const chromiumPath = execSync('which chromium').toString().trim();
        executablePath = chromiumPath;
        console.log('✅ Найден Chromium:', executablePath);
      } catch (error) {
        console.log('⚠️ Chromium не найден, используем Puppeteer по умолчанию');
      }
      
      const browser = await puppeteer.launch({
        headless: true,
        executablePath,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-accelerated-2d-canvas',
          '--no-first-run',
          '--disable-gpu',
          '--disable-web-security',
          '--disable-features=VizDisplayCompositor'
        ],
        timeout: 60000
      });
      
      return browser;
      
    } catch (error) {
      console.error('❌ Ошибка запуска браузера:', error);
      throw new Error('Не удалось запустить браузер для парсинга');
    }
  }
}
