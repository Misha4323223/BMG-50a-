/**
 * WooCommerceAPIService - Работа с WooCommerce REST API
 * Заменяет парсинг сайта на прямые API вызовы
 */

export interface WooCommerceCredentials {
  id: string;
  consumerKey: string;
  consumerSecret: string;
  websiteUrl: string;
}

export interface WooCommerceCategory {
  id: number;
  name: string;
  slug: string;
  parent: number;
  description: string;
  display: string;
  image: {
    id: number;
    src: string;
    alt: string;
  } | null;
  menu_order: number;
  count: number;
}

export interface WooCommerceVariation {
  id: number;
  sku: string;
  price: string;
  regular_price: string;
  sale_price: string;
  stock_status: 'instock' | 'outofstock' | 'onbackorder';
  stock_quantity: number | null;
  attributes: Array<{
    name: string;
    option: string;
  }>;
}

export interface WooCommerceProduct {
  id: number;
  name: string;
  description: string;
  short_description: string;
  sku: string;
  price: string;
  regular_price: string;
  sale_price: string;
  stock_status: 'instock' | 'outofstock' | 'onbackorder';
  stock_quantity: number | null;
  categories: Array<{
    id: number;
    name: string;
    slug: string;
  }>;
  images: Array<{
    id: number;
    src: string;
    alt: string;
  }>;
  attributes: Array<{
    id: number;
    name: string;
    options: string[];
  }>;
  permalink: string;
  date_created: string;
  date_modified: string;
  status: 'publish' | 'draft' | 'private';
  // Новые поля для поддержки вариантов
  variations?: number[]; // ID вариантов товара
  type: 'simple' | 'variable' | 'grouped' | 'external';
}

// Импортируем интерфейсы из существующего сервиса для совместимости
export interface WholesiteProduct {
  id: string;
  wholesiteSku: string;
  name: string;
  description?: string;
  price: number;
  discountPrice?: number;
  currency: string;
  category: string;
  subcategory?: string;
  availability: boolean;
  stockQuantity?: number;
  images: string[];
  specifications: Record<string, any>;
  wholesiteUrl: string;
  lastUpdated: Date;
}

export interface SyncResult {
  success: boolean;
  productsFound: number;
  pricesUpdated: number;
  newProducts: number;
  errors: string[];
  summary: string;
  duration: number;
  products: WholesiteProduct[];
}

export class WooCommerceAPIService {
  private consumerKey: string;
  private consumerSecret: string;
  private baseUrl: string;
  private apiUrl: string;
  
  // Кеш для детальной информации о товарах (TTL: 10 минут)
  private productDetailsCache: Map<number, {
    data: { product: WooCommerceProduct; variations: WooCommerceVariation[] } | null;
    timestamp: number;
  }> = new Map();
  private readonly CACHE_TTL = 10 * 60 * 1000; // 10 минут

  // Настройки для retry логики
  private readonly MAX_RETRIES = 3;
  private readonly INITIAL_RETRY_DELAY = 1000; // 1 секунда
  private readonly RATE_LIMIT_DELAY = 60000; // 60 секунд для 429 ошибки (по умолчанию)
  private readonly REQUEST_DELAY = 200; // 200мс между запросами

  // Счетчик запросов и мьютекс для синхронизации
  private requestCount = 0;
  private lastRequestTime = 0;
  private requestQueue: Promise<void> = Promise.resolve();

  constructor() {
    this.consumerKey = process.env.WOOCOMMERCE_CONSUMER_KEY || '';
    this.consumerSecret = process.env.WOOCOMMERCE_CONSUMER_SECRET || '';
    
    if (!this.consumerKey || !this.consumerSecret) {
      throw new Error('WooCommerce API ключи не найдены в переменных окружения');
    }

    // Базовый URL сайта opt.booomerangs.ru
    this.baseUrl = 'https://opt.booomerangs.ru';
    this.apiUrl = `${this.baseUrl}/wp-json/wc/v3`;
  }

  /**
   * Создание заголовков авторизации для WooCommerce API
   */
  private getAuthHeaders(): Record<string, string> {
    const auth = Buffer.from(`${this.consumerKey}:${this.consumerSecret}`).toString('base64');
    
    return {
      'Authorization': `Basic ${auth}`,
      'Content-Type': 'application/json',
      'User-Agent': 'BMGBrand-WooCommerce-Integration/1.0'
    };
  }

  /**
   * Задержка выполнения (Promise-based sleep)
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Добавляет задержку между запросами для предотвращения rate limit
   * Использует очередь для предотвращения race conditions при конкурентных запросах
   */
  private async throttleRequest(): Promise<void> {
    // Добавляем запрос в очередь для синхронизации
    const previousRequest = this.requestQueue;
    let resolveQueue: () => void;
    
    this.requestQueue = new Promise<void>(resolve => {
      resolveQueue = resolve;
    });

    // Ждём завершения предыдущего запроса
    await previousRequest;

    // Проверяем сколько времени прошло с последнего запроса
    const now = Date.now();
    const timeSinceLastRequest = now - this.lastRequestTime;
    
    if (timeSinceLastRequest < this.REQUEST_DELAY) {
      const delayNeeded = this.REQUEST_DELAY - timeSinceLastRequest;
      await this.sleep(delayNeeded);
    }
    
    this.lastRequestTime = Date.now();
    this.requestCount++;
    
    // Освобождаем очередь для следующего запроса
    resolveQueue!();
  }

  /**
   * Retry логика с экспоненциальной задержкой и jitter
   */
  private async retryWithBackoff<T>(
    operation: () => Promise<T>,
    attempt = 1,
    retryAfterMs?: number
  ): Promise<T> {
    try {
      return await operation();
    } catch (error: any) {
      // Проверяем тип ошибки
      const status = error.status || error.response?.status;
      const retryAfter = error.retryAfter; // Передаётся из makeRequest
      
      // 401/403 - проблемы авторизации, повтор не поможет
      if (status === 401 || status === 403) {
        console.error(`❌ Ошибка авторизации ${status}: Проверьте API ключи WooCommerce`);
        throw new Error(`Авторизация WooCommerce провалилась (${status}). Проверьте ключи в настройках.`);
      }
      
      // 429 - rate limit, используем Retry-After заголовок если есть
      if (status === 429) {
        if (attempt < this.MAX_RETRIES) {
          const delay = retryAfter || this.RATE_LIMIT_DELAY;
          console.warn(`⚠️ Rate limit (429) - попытка ${attempt}/${this.MAX_RETRIES}. Ждём ${delay / 1000} секунд...`);
          await this.sleep(delay);
          return this.retryWithBackoff(operation, attempt + 1, retryAfter);
        } else {
          throw new Error(`Rate limit превышен после ${this.MAX_RETRIES} попыток`);
        }
      }
      
      // 500/503 - ошибки сервера, можно повторить с экспоненциальным backoff
      if ((status >= 500 && status < 600) || status === 0) {
        if (attempt < this.MAX_RETRIES) {
          // Экспоненциальная задержка с jitter: 1s, 2s, 4s + случайность ±25%
          const baseDelay = this.INITIAL_RETRY_DELAY * Math.pow(2, attempt - 1);
          const jitter = baseDelay * 0.25 * (Math.random() - 0.5); // ±12.5%
          const delay = Math.round(baseDelay + jitter);
          
          console.warn(`⚠️ Ошибка сервера (${status || 'network'}) - попытка ${attempt}/${this.MAX_RETRIES}. Повтор через ${(delay / 1000).toFixed(2)}s...`);
          await this.sleep(delay);
          return this.retryWithBackoff(operation, attempt + 1, retryAfterMs);
        } else {
          console.error(`❌ Не удалось выполнить запрос после ${this.MAX_RETRIES} попыток`);
        }
      }
      
      // Для остальных ошибок - пробрасываем дальше
      throw error;
    }
  }

  /**
   * Базовый метод для выполнения API запросов с retry логикой
   */
  private async makeRequest<T>(endpoint: string, params: Record<string, any> = {}): Promise<T> {
    // Добавляем задержку между запросами для предотвращения rate limit
    await this.throttleRequest();

    return this.retryWithBackoff(async () => {
      try {
        const url = new URL(`${this.apiUrl}${endpoint}`);
        
        // Добавляем параметры к URL
        Object.entries(params).forEach(([key, value]) => {
          if (value !== undefined && value !== null) {
            url.searchParams.append(key, String(value));
          }
        });

        console.log(`🔗 WooCommerce API запрос #${this.requestCount}: ${url.toString()}`);
        
        const response = await fetch(url.toString(), {
          method: 'GET',
          headers: this.getAuthHeaders()
        });

        if (!response.ok) {
          const errorText = await response.text();
          console.error(`❌ WooCommerce API ошибка ${response.status}:`, errorText);
          
          // Создаём ошибку со статусом для retry логики
          const error: any = new Error(`WooCommerce API error ${response.status}: ${response.statusText}`);
          error.status = response.status;
          error.response = { status: response.status };
          
          // Для 429 извлекаем Retry-After заголовок (в секундах)
          if (response.status === 429) {
            const retryAfter = response.headers.get('Retry-After');
            if (retryAfter) {
              error.retryAfter = parseInt(retryAfter, 10) * 1000; // Конвертируем в миллисекунды
              console.warn(`⏰ Retry-After заголовок: ${retryAfter} секунд`);
            }
          }
          
          throw error;
        }

        const data = await response.json();
        console.log(`✅ WooCommerce API ответ получен, ${Array.isArray(data) ? data.length : 1} элементов`);
        
        return data;
      } catch (error: any) {
        // Если ошибка уже имеет статус, пробрасываем её для retry логики
        if (error.status) {
          throw error;
        }
        
        // Для сетевых ошибок добавляем информацию
        console.error('❌ Сетевая ошибка WooCommerce API:', error);
        const networkError: any = new Error(`API запрос failed: ${error.message}`);
        networkError.status = 0; // Сетевая ошибка
        throw networkError;
      }
    });
  }

  /**
   * Получение всех товаров с фильтрацией
   */
  async getProducts(params: {
    per_page?: number;
    page?: number;
    search?: string;
    category?: string;
    status?: string;
    stock_status?: string;
  } = {}): Promise<WooCommerceProduct[]> {
    const defaultParams = {
      per_page: 100,
      page: 1,
      status: 'publish',
      ...params
    };

    return await this.makeRequest<WooCommerceProduct[]>('/products', defaultParams);
  }

  /**
   * Получение категорий товаров
   */
  async getCategories(params: { per_page?: number; search?: string; parent?: number } = {}): Promise<WooCommerceCategory[]> {
    const defaultParams = {
      per_page: 100,
      ...params
    };

    return await this.makeRequest<WooCommerceCategory[]>('/products/categories', defaultParams);
  }

  /**
   * Поиск категорий по имени (с частичным совпадением)
   */
  async findCategoriesByName(searchTerm: string): Promise<WooCommerceCategory[]> {
    try {
      console.log(`🔍 Поиск категорий по имени: "${searchTerm}"`);
      
      // Получаем все категории
      const allCategories = await this.getCategories({ per_page: 100 });
      
      // Нормализуем поисковый термин
      const normalizedSearchTerm = searchTerm.toLowerCase().trim();
      
      // Ищем категории с частичным совпадением имени
      const matchingCategories = allCategories.filter(category => {
        const categoryName = category.name.toLowerCase();
        return categoryName.includes(normalizedSearchTerm);
      });
      
      console.log(`✅ Найдено категорий: ${matchingCategories.length}`);
      matchingCategories.forEach(cat => 
        console.log(`   - ${cat.name} (ID: ${cat.id}, parent: ${cat.parent})`)
      );
      
      return matchingCategories;
      
    } catch (error) {
      console.error('❌ Ошибка поиска категорий:', error);
      return [];
    }
  }

  /**
   * Получение товаров по ID категорий (исправлено: отдельный запрос для каждой категории)
   */
  async getProductsByCategoryIds(categoryIds: number[], limit = 50): Promise<WholesiteProduct[]> {
    try {
      console.log(`📦 Получение товаров для категорий: [${categoryIds.join(', ')}]`);
      
      if (categoryIds.length === 0) {
        return [];
      }
      
      let allProducts: WholesiteProduct[] = [];
      const seenIds = new Set<string>();
      let remainingLimit = limit;
      
      // WooCommerce API НЕ поддерживает множественные ID через запятую
      // Делаем отдельный запрос для каждой категории
      for (const categoryId of categoryIds) {
        if (remainingLimit <= 0) break;
        
        try {
          const wooProducts = await this.getProducts({
            category: categoryId.toString(),
            per_page: Math.min(remainingLimit, 100),
            status: 'publish'
          });
          
          const products = wooProducts
            .map(product => this.transformToWholesiteProduct(product))
            .filter(product => {
              if (seenIds.has(product.id)) return false;
              seenIds.add(product.id);
              return true;
            });
          
          allProducts.push(...products);
          remainingLimit -= products.length;
          
          console.log(`   - Категория ${categoryId}: найдено ${products.length} товаров`);
          
        } catch (error) {
          console.warn(`⚠️ Ошибка получения товаров категории ${categoryId}:`, error);
        }
      }
      
      console.log(`✅ Общее количество найденных товаров: ${allProducts.length}`);
      return allProducts;
      
    } catch (error) {
      console.error('❌ Ошибка получения товаров по категориям:', error);
      return [];
    }
  }

  /**
   * Разбор поискового запроса с удалением стоп-слов и улучшенным парсингом
   */
  private parseSearchQuery(query: string): { mainCategory?: string; subCategory?: string; fullQuery: string; cleanedQuery: string } {
    const normalizedQuery = query.toLowerCase().trim();
    
    // Русские стоп-слова, которые нужно убрать из запроса
    const stopWords = [
      'найди', 'найти', 'найдите', 'покажи', 'покажите', 'поиск', 'ищи', 'искать',
      'на', 'в', 'по', 'из', 'для', 'с', 'о', 'от', 'до', 'под', 'над', 'при',
      'пожалуйста', 'мне', 'нам', 'нас', 'какие', 'какая', 'какой', 'что',
      'у', 'есть', 'ли', 'где', 'куда', 'откуда', 'когда', 'как',
      'склад', 'складе', 'склада', 'сайт', 'сайте', 'каталог', 'каталоге',
      'товар', 'товары', 'товаров', 'продукт', 'продукты', 'продуктов'
    ];
    
    // Удаляем знаки препинания и разбиваем на слова
    const cleanText = normalizedQuery.replace(/[^\w\s\u0400-\u04FF]/g, ' ');
    const words = cleanText.split(/\s+/).filter(word => word.length > 1);
    
    // Убираем стоп-слова
    const meaningfulWords = words.filter(word => !stopWords.includes(word));
    const cleanedQuery = meaningfulWords.join(' ');
    
    // Определяем основные категории товаров
    const mainCategories = [
      'носки', 'одежда', 'обувь', 'аксессуары', 'сумки', 'украшения',
      'футболки', 'свитшоты', 'худи', 'брюки', 'джинсы', 'шорты',
      'куртки', 'пальто', 'платья', 'юбки', 'блузки', 'рубашки'
    ];
    
    let mainCategory: string | undefined;
    let subCategory: string | undefined;
    
    // Ищем основную категорию среди очищенных слов
    for (const category of mainCategories) {
      if (meaningfulWords.includes(category)) {
        mainCategory = category;
        // Убираем найденную категорию и получаем остальные слова как подкатегорию
        const remainingWords = meaningfulWords.filter(word => word !== category);
        subCategory = remainingWords.length > 0 ? remainingWords.join(' ') : undefined;
        break;
      }
    }
    
    // Если не нашли основную категорию, то вся очищенная строка - это потенциальная подкатегория
    if (!mainCategory && meaningfulWords.length > 0) {
      subCategory = cleanedQuery;
    }
    
    console.log(`🔍 Парсинг запроса "${query}":`, {
      mainCategory,
      subCategory,
      cleanedQuery,
      meaningfulWords: meaningfulWords.join(', ')
    });
    
    return {
      mainCategory,
      subCategory,
      fullQuery: normalizedQuery,
      cleanedQuery
    };
  }

  /**
   * Преобразование WooCommerce товара в формат WholesiteProduct для совместимости
   */
  private transformToWholesiteProduct(wooProduct: WooCommerceProduct): WholesiteProduct {
    const price = parseFloat(wooProduct.price) || 0;
    const regularPrice = parseFloat(wooProduct.regular_price) || price;
    const salePrice = parseFloat(wooProduct.sale_price) || 0;

    return {
      id: wooProduct.id.toString(),
      wholesiteSku: wooProduct.sku || wooProduct.id.toString(),
      name: wooProduct.name,
      description: wooProduct.description || wooProduct.short_description,
      price: regularPrice,
      discountPrice: salePrice > 0 ? salePrice : undefined,
      currency: '₽',
      category: wooProduct.categories.length > 0 ? wooProduct.categories[0].name : 'Без категории',
      subcategory: wooProduct.categories.length > 1 ? wooProduct.categories[1].name : undefined,
      availability: wooProduct.stock_status === 'instock',
      stockQuantity: wooProduct.stock_quantity || 0,
      images: wooProduct.images.map(img => img.src),
      specifications: {
        attributes: wooProduct.attributes,
        status: wooProduct.status,
        date_created: wooProduct.date_created,
        date_modified: wooProduct.date_modified
      },
      wholesiteUrl: wooProduct.permalink,
      lastUpdated: new Date()
    };
  }

  /**
   * Основной метод синхронизации - заменяет performFullSync из Puppeteer сервиса
   */
  async performFullSync(
    credentials: WooCommerceCredentials, 
    options: { limit?: number; searchQuery?: string } = {}
  ): Promise<SyncResult> {
    const startTime = Date.now();
    const { limit = 100, searchQuery } = options;
    
    try {
      console.log('🚀 Начинаем синхронизацию через WooCommerce API...');
      
      const syncParams: any = {
        per_page: Math.min(limit, 100), // WooCommerce ограничивает до 100 за раз
        status: 'publish'
      };

      if (searchQuery) {
        syncParams.search = searchQuery;
      }

      // Получаем товары через API
      const wooProducts = await this.getProducts(syncParams);
      
      // Преобразуем в формат WholesiteProduct
      const products = wooProducts.map(product => 
        this.transformToWholesiteProduct(product)
      );

      const duration = Date.now() - startTime;
      
      const result: SyncResult = {
        success: true,
        productsFound: products.length,
        pricesUpdated: products.length, // Все товары считаем обновленными
        newProducts: products.length,
        errors: [],
        summary: `Синхронизировано ${products.length} товаров через WooCommerce API за ${duration}мс`,
        duration,
        products
      };

      console.log('✅ Синхронизация через API завершена:', result.summary);
      return result;
      
    } catch (error) {
      const duration = Date.now() - startTime;
      const errorMessage = error instanceof Error ? error.message : String(error);
      
      console.error('❌ Ошибка синхронизации через API:', errorMessage);
      
      return {
        success: false,
        productsFound: 0,
        pricesUpdated: 0,
        newProducts: 0,
        errors: [errorMessage],
        summary: `Ошибка синхронизации: ${errorMessage}`,
        duration,
        products: []
      };
    }
  }

  /**
   * Проверка подключения к API
   */
  async testConnection(): Promise<{ success: boolean; message: string }> {
    try {
      console.log('🔗 Тестируем подключение к WooCommerce API...');
      
      // Пробуем получить первую страницу товаров
      const products = await this.getProducts({ per_page: 1 });
      
      return {
        success: true,
        message: `Подключение успешно. Найдено товаров в каталоге: ${products.length > 0 ? 'есть' : 'нет'}`
      };
      
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error('❌ Ошибка подключения к WooCommerce API:', errorMessage);
      
      return {
        success: false,
        message: `Ошибка подключения: ${errorMessage}`
      };
    }
  }

  /**
   * Получение вариантов товара (размеры, цвета и т.д.)
   */
  async getProductVariations(productId: number): Promise<WooCommerceVariation[]> {
    try {
      return await this.makeRequest<WooCommerceVariation[]>(`/products/${productId}/variations`);
    } catch (error) {
      console.error(`❌ Ошибка получения вариантов товара ${productId}:`, error);
      return [];
    }
  }

  /**
   * Получение детальной информации о товаре включая варианты (с кешированием)
   */
  async getProductDetails(productId: number): Promise<{
    product: WooCommerceProduct;
    variations: WooCommerceVariation[];
  } | null> {
    try {
      // Проверяем кеш
      const cached = this.productDetailsCache.get(productId);
      const now = Date.now();
      
      if (cached && (now - cached.timestamp) < this.CACHE_TTL) {
        console.log(`📦 Используем кешированные данные для товара ${productId}`);
        return cached.data;
      }
      
      console.log(`🔍 Получаем детальную информацию о товаре ${productId}`);
      
      // Получаем основную информацию о товаре
      const product = await this.makeRequest<WooCommerceProduct>(`/products/${productId}`);
      
      // Получаем варианты товара (если есть)
      let variations: WooCommerceVariation[] = [];
      if (product.type === 'variable' && product.variations && product.variations.length > 0) {
        variations = await this.getProductVariations(productId);
      }
      
      const result = { product, variations };
      
      // Сохраняем в кеш
      this.productDetailsCache.set(productId, {
        data: result,
        timestamp: now
      });
      
      console.log(`✅ Данные товара ${productId} получены и закешированы`);
      return result;
      
    } catch (error) {
      console.error(`❌ Ошибка получения деталей товара ${productId}:`, error);
      
      // Сохраняем ошибку в кеш, чтобы не повторять неудачные запросы
      this.productDetailsCache.set(productId, {
        data: null,
        timestamp: Date.now()
      });
      
      return null;
    }
  }

  /**
   * Нормализует поисковый запрос для лучшего поиска товаров
   */
  private normalizeSearchQuery(query: string): string[] {
    // Приводим к нижнему регистру и убираем лишние пробелы
    let normalized = query.toLowerCase().trim();
    
    // Убираем знаки препинания
    normalized = normalized.replace(/[^\w\s\u0400-\u04FF]/g, ' ');
    
    // Разбиваем на слова
    const words = normalized.split(/\s+/).filter(word => word.length > 1);
    
    // Обрабатываем русские окончания (базовая нормализация)
    const normalizedWords = words.map(word => {
      // Убираем распространенные окончания для приведения к основе
      const endings = ['ом', 'ами', 'ах', 'ой', 'ей', 'ей', 'ы', 'и', 'а', 'о', 'у', 'е'];
      
      for (const ending of endings) {
        if (word.length > ending.length + 2 && word.endsWith(ending)) {
          return word.slice(0, -ending.length);
        }
      }
      return word;
    });
    
    // Убираем дубликаты
    const allTerms = words.concat(normalizedWords);
    return Array.from(new Set(allTerms));
  }

  /**
   * Умный поиск товаров - сначала по категориям, потом по тексту
   */
  async searchProducts(searchQuery: string, limit = 50): Promise<WholesiteProduct[]> {
    try {
      console.log(`🔍 Умный поиск товаров: "${searchQuery}"`);
      
      // Этап 1: Попытаемся найти товары через категории
      const categoryProducts = await this.searchByCategories(searchQuery, limit);
      
      if (categoryProducts.length > 0) {
        console.log(`✅ Найдено товаров через категории: ${categoryProducts.length}`);
        return categoryProducts;
      }
      
      // Этап 2: Fallback к обычному текстовому поиску
      console.log('🔄 Поиск по категориям не дал результатов, используем текстовый поиск...');
      return await this.searchByText(searchQuery, limit);
      
    } catch (error) {
      console.error('❌ Ошибка умного поиска товаров:', error);
      throw error;
    }
  }

  /**
   * Поиск товаров через категории с улучшенным fallback
   */
  private async searchByCategories(searchQuery: string, limit = 50): Promise<WholesiteProduct[]> {
    try {
      // Разбираем запрос на составляющие
      const { mainCategory, subCategory, fullQuery, cleanedQuery } = this.parseSearchQuery(searchQuery);
      
      console.log(`🎯 Разбор запроса:`, { mainCategory, subCategory, cleanedQuery });
      
      let allProducts: WholesiteProduct[] = [];
      const seenIds = new Set<string>();
      let remainingLimit = limit;
      
      // Стратегия поиска: подкатегория → основная категория → очищенный запрос
      const searchSequence = [
        { term: subCategory, label: 'подкатегория' },
        { term: mainCategory, label: 'основная категория' },
        { term: cleanedQuery, label: 'очищенный запрос' }
      ].filter(item => item.term && item.term.length > 1);
      
      for (const { term, label } of searchSequence) {
        if (remainingLimit <= 0) break;
        
        console.log(`🔍 Ищем категории по термину "${term}" (${label})`);
        
        const categories = await this.findCategoriesByName(term!);
        
        if (categories.length > 0) {
          console.log(`✅ Найдено категорий: ${categories.length} для термина "${term}"`);
          
          const categoryIds = categories.map(cat => cat.id);
          const products = await this.getProductsByCategoryIds(categoryIds, remainingLimit);
          
          // Добавляем уникальные товары
          const uniqueProducts = products.filter(product => {
            if (seenIds.has(product.id)) return false;
            seenIds.add(product.id);
            return true;
          });
          
          allProducts.push(...uniqueProducts);
          remainingLimit -= uniqueProducts.length;
          
          console.log(`✅ Добавлено ${uniqueProducts.length} товаров из ${label}`);
          
          // Если нашли достаточно товаров, прекращаем поиск
          if (uniqueProducts.length > 0 && remainingLimit <= 0) {
            break;
          }
        } else {
          console.log(`⚠️ Категории не найдены для термина "${term}" (${label})`);
        }
      }
      
      console.log(`🎯 Итого найдено товаров через категории: ${allProducts.length}`);
      return allProducts.slice(0, limit);
      
    } catch (error) {
      console.error('❌ Ошибка поиска через категории:', error);
      return [];
    }
  }

  /**
   * Обычный текстовый поиск (fallback)
   */
  private async searchByText(searchQuery: string, limit = 50): Promise<WholesiteProduct[]> {
    try {
      console.log(`🔤 Текстовый поиск: "${searchQuery}"`);
      
      // Нормализуем поисковый запрос
      const searchTerms = this.normalizeSearchQuery(searchQuery);
      console.log(`🔍 Нормализованные термины: [${searchTerms.join(', ')}]`);
      
      let allProducts: WholesiteProduct[] = [];
      const seenIds = new Set<string>();
      
      // Ищем по каждому термину
      for (const term of searchTerms) {
        try {
          const wooProducts = await this.getProducts({
            search: term,
            per_page: Math.min(limit, 100)
          });
          
          const products = wooProducts
            .map(product => this.transformToWholesiteProduct(product))
            .filter(product => {
              if (seenIds.has(product.id)) return false;
              seenIds.add(product.id);
              return true;
            });
          
          allProducts.push(...products);
        } catch (error) {
          console.warn(`⚠️ Ошибка поиска по термину "${term}":`, error);
        }
      }
      
      // Если ничего не найдено, попробуем исходный запрос
      if (allProducts.length === 0) {
        console.log('🔄 Поиск по исходному запросу как last fallback...');
        try {
          const wooProducts = await this.getProducts({
            search: searchQuery,
            per_page: Math.min(limit, 100)
          });
          
          allProducts = wooProducts.map(product => 
            this.transformToWholesiteProduct(product)
          );
        } catch (error) {
          console.warn('⚠️ Last fallback поиск тоже не удался:', error);
        }
      }
      
      console.log(`✅ Найдено товаров через текстовый поиск: ${allProducts.length}`);
      return allProducts.slice(0, limit);
      
    } catch (error) {
      console.error('❌ Ошибка текстового поиска:', error);
      return [];
    }
  }

  /**
   * Получение товаров по категории
   */
  async getProductsByCategory(categorySlug: string, limit = 50): Promise<WholesiteProduct[]> {
    try {
      console.log(`📂 Получение товаров категории: "${categorySlug}"`);
      
      // Сначала найдем ID категории по slug
      const categories = await this.getCategories();
      const category = categories.find(cat => cat.slug === categorySlug);
      
      if (!category) {
        console.warn(`⚠️ Категория "${categorySlug}" не найдена`);
        return [];
      }
      
      const wooProducts = await this.getProducts({
        category: category.id.toString(),
        per_page: Math.min(limit, 100)
      });
      
      const products = wooProducts.map(product => 
        this.transformToWholesiteProduct(product)
      );
      
      console.log(`✅ Найдено товаров в категории "${categorySlug}": ${products.length}`);
      return products;
      
    } catch (error) {
      console.error('❌ Ошибка получения товаров категории:', error);
      throw error;
    }
  }
}

// Экспортируем singleton для использования в других частях приложения
export const wooCommerceAPIService = new WooCommerceAPIService();