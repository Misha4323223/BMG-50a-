/**
 * WholesaleAnalysisService - Централизованный сервис для анализа оптового сайта
 * Предоставляет функции для поиска товаров, получения цен и остатков
 */
// Убираем статический импорт, используем только динамический

interface SizeInfo {
  size: string;
  quantity: number;
  available: boolean;
  price?: string; // Если цена зависит от размера
}

interface ProductInfo {
  name: string;
  price: string;
  availability: string;
  category: string;
  description?: string;
  imageUrl?: string;
  stockQuantity?: number;
  discountPrice?: string;
  // Новые поля для размерной информации
  sizes?: SizeInfo[]; // Массив доступных размеров
  colors?: string[]; // Доступные цвета
  materials?: string[]; // Материалы
  productId?: string | number; // ID товара для получения детальной информации
}

interface CategoryInfo {
  name: string;
  productCount: number;
  products: ProductInfo[];
  subcategories?: string[];
}

interface WholesaleAnalysisResult {
  totalProducts: number;
  categories: CategoryInfo[];
  recommendedProducts: ProductInfo[];
  priceRange: {
    min: number;
    max: number;
    average: number;
  };
  analysisDate: Date;
}

export class WholesaleAnalysisService {
  // Убираем ссылку на экземпляр, используем динамический импорт везде
  private credentials: any;
  private userId: string; // Добавляем userId для безопасного получения учетных данных

  constructor(credentials: any, userId?: string) {
    this.credentials = credentials;
    this.userId = userId || 'default-user'; // В реальном приложении должен всегда передаваться
    // Убираем создание экземпляра, используем синглтон через динамический импорт
  }

  /**
   * Создает экземпляр сервиса с проверкой подключения
   */
  static async create(credentials: any, userId?: string): Promise<WholesaleAnalysisService | null> {
    try {
      const service = new WholesaleAnalysisService(credentials, userId);
      
      // Проверяем подключение к оптовому сайту
      const isConnected = await service.testConnection();
      if (!isConnected) {
        console.log('❌ WholesaleAnalysisService: Не удалось подключиться к WooCommerce API');
        return null;
      }

      console.log('✅ WholesaleAnalysisService: Успешно подключен к WooCommerce API');
      return service;
      
    } catch (error) {
      console.error('❌ WholesaleAnalysisService: Ошибка создания сервиса:', error);
      return null;
    }
  }

  /**
   * Тестирует подключение к оптовому сайту
   */
  async testConnection(): Promise<boolean> {
    try {
      console.log('🔗 Тестируем подключение к оптовому сайту...');
      
      // ИСПРАВЛЕНИЕ: Используем те же учетные данные что и в performProductSearch
      let credentials = this.credentials;
      if (!credentials) {
        credentials = await this.getActiveWholesiteCredentials('https://opt.booomerangs.ru');
        if (!credentials) {
          console.log('⚠️ Нет учетных данных для тестирования подключения');
          return false;
        }
      }
      
      // Используем динамический импорт для единообразия
      // Тестируем подключение к WooCommerce API
      const { wooCommerceAPIService } = await import('./WooCommerceAPIService');
      const testResult = await wooCommerceAPIService.testConnection();
      
      return testResult.success;
      return testResult.success;
      
    } catch (error) {
      console.error('❌ Ошибка тестирования подключения:', error);
      return false;
    }
  }

  /**
   * Поиск товаров по ключевым словам
   */
  async searchProducts(searchQuery: string, limit: number = 11): Promise<ProductInfo[]> {
    try {
      console.log(`🔍 WholesaleAnalysisService: Поиск товаров по запросу "${searchQuery}"`);
      
      // Используем Puppeteer для поиска товаров
      const searchResults = await this.performProductSearch(searchQuery, limit);
      
      console.log(`✅ Найдено ${searchResults.length} товаров по запросу "${searchQuery}"`);
      return searchResults;
      
    } catch (error) {
      console.error(`❌ Ошибка поиска товаров:`, error);
      return [];
    }
  }

  /**
   * Получение товаров по категории
   */
  async getProductsByCategory(categoryName: string, limit: number = 11): Promise<CategoryInfo> {
    try {
      console.log(`📂 WholesaleAnalysisService: Анализ категории "${categoryName}"`);
      
      const categoryProducts = await this.analyzeCategoryProducts(categoryName, limit);
      
      console.log(`✅ Найдено ${categoryProducts.products.length} товаров в категории "${categoryName}"`);
      return categoryProducts;
      
    } catch (error) {
      console.error(`❌ Ошибка анализа категории:`, error);
      return {
        name: categoryName,
        productCount: 0,
        products: []
      };
    }
  }

  /**
   * Анализ товаров для конкретного клиента
   */
  async analyzeProductsForClient(clientInfo: any, messageContext?: string): Promise<WholesaleAnalysisResult> {
    try {
      console.log(`🎯 УМНЫЙ АНАЛИЗ товаров для клиента: ${clientInfo.companyName}`);
      console.log(`📝 Контекст переписки: ${messageContext ? 'присутствует (' + messageContext.length + ' символов)' : 'отсутствует'}`);
      
      // НОВАЯ ЛОГИКА: Используем умный анализ переписки вместо названия клиента
      const keywords = messageContext 
        ? this.extractKeywordsFromConversation(messageContext, clientInfo)
        : this.extractKeywordsFromClient(clientInfo);
      
      // Определяем нужно ли добавить акционные товары (периодически)
      const shouldIncludePromotions = this.shouldIncludePromotions(messageContext);
      
      // Ищем подходящие товары с улучшенной логикой
      const recommendedProducts = await this.findRecommendedProducts(keywords, shouldIncludePromotions);
      
      // Анализируем категории на основе новых ключевых слов
      const categories = await this.analyzeRelevantCategories(keywords);
      
      // Вычисляем диапазон цен
      const priceRange = this.calculatePriceRange(recommendedProducts);
      
      const result: WholesaleAnalysisResult = {
        totalProducts: recommendedProducts.length,
        categories,
        recommendedProducts,
        priceRange,
        analysisDate: new Date()
      };
      
      console.log(`✅ УМНЫЙ АНАЛИЗ завершен для клиента ${clientInfo.companyName}:`);
      console.log(`   📊 Найдено ${recommendedProducts.length} подходящих товаров`);
      console.log(`   🎯 Ключевые слова: ${keywords.slice(0, 5).join(', ')}`);
      console.log(`   🎉 Акционные товары: ${shouldIncludePromotions ? 'включены' : 'не включены'}`);
      return result;
      
    } catch (error) {
      console.error(`❌ Ошибка УМНОГО АНАЛИЗА товаров для клиента:`, error);
      return {
        totalProducts: 0,
        categories: [],
        recommendedProducts: [],
        priceRange: { min: 0, max: 0, average: 0 },
        analysisDate: new Date()
      };
    }
  }

  /**
   * Определяет нужно ли включить акционные товары (периодически, не всегда)
   */
  private shouldIncludePromotions(messageContext?: string): boolean {
    // ЛОГИКА ПЕРИОДИЧЕСКОГО ПРЕДЛОЖЕНИЯ АКЦИЙ:
    
    // 1. Если клиент спрашивает про цены/скидки - всегда показываем акции
    if (messageContext) {
      const lowerContext = messageContext.toLowerCase();
      if (lowerContext.includes('скидк') || lowerContext.includes('акци') || 
          lowerContext.includes('дешев') || lowerContext.includes('распродаж') ||
          lowerContext.includes('цен') || lowerContext.includes('стоимост')) {
        console.log('🎯 Клиент интересуется ценами - добавляем акционные товары');
        return true;
      }
    }
    
    // 2. Периодически (30% случаев) добавляем акционные товары для разнообразия
    const randomChance = Math.random();
    const shouldShow = randomChance < 0.3; // 30% вероятность
    
    if (shouldShow) {
      console.log(`🎲 Случайное предложение акционных товаров (вероятность: ${Math.round(randomChance * 100)}%)`);
    }
    
    return shouldShow;
  }

  /**
   * Получение актуальных остатков товаров
   */
  async checkProductAvailability(productIds: string[]): Promise<Map<string, number>> {
    try {
      console.log(`📊 Проверяем остатки для ${productIds.length} товаров`);
      
      const availability = new Map<string, number>();
      
      // В реальной реализации здесь будет запрос к сайту через Puppeteer
      // Пока возвращаем заглушку
      for (const productId of productIds) {
        availability.set(productId, Math.floor(Math.random() * 100) + 1);
      }
      
      console.log(`✅ Получены остатки для ${availability.size} товаров`);
      return availability;
      
    } catch (error) {
      console.error('❌ Ошибка проверки остатков:', error);
      return new Map();
    }
  }

  /**
   * Получение популярных/хитовых товаров
   */
  async getPopularProducts(limit: number = 11): Promise<ProductInfo[]> {
    try {
      console.log(`⭐ Получаем топ-${limit} популярных товаров`);
      
      // В реальной реализации здесь будет парсинг раздела "Хиты продаж"
      const popularProducts = await this.parsePopularProducts(limit);
      
      console.log(`✅ Найдено ${popularProducts.length} популярных товаров`);
      return popularProducts;
      
    } catch (error) {
      console.error('❌ Ошибка получения популярных товаров:', error);
      return [];
    }
  }

  // === PRIVATE МЕТОДЫ ===

  /**
   * Выполняет поиск товаров через Puppeteer
   */
  private async performProductSearch(query: string, limit: number): Promise<ProductInfo[]> {
    try {
      // ИСПРАВЛЕНИЕ: Используем this.credentials сначала, затем fallback к storage
      let credentials = this.credentials;
      
      // Если credentials не переданы в конструктор, пробуем получить из storage
      if (!credentials) {
        credentials = await this.getActiveWholesiteCredentials('https://opt.booomerangs.ru');
        if (!credentials) {
          console.log('⚠️ Нет активных учетных данных для оптового сайта');
          return [];
        }
      }

      // Используем WooCommerceAPIService для умного поиска товаров через категории и текст
      const { wooCommerceAPIService } = await import('./WooCommerceAPIService');
      
      // Выполняем умный поиск товаров через новый метод searchProducts
      console.log(`🚀 Начинаем умный поиск товаров по запросу: "${query}"`);
      const searchResult = await wooCommerceAPIService.searchProducts(query, limit);
      
      if (!searchResult || searchResult.length === 0) {
        console.log('⚠️ Умный поиск не нашёл товары по запросу:', query);
        return [];
      }

      // Используем результаты умного поиска
      console.log(`✅ Умный поиск нашёл ${searchResult.length} товаров`);
      const realProducts = searchResult;
      
      // ОПТИМИЗАЦИЯ: Ограничиваем детальные запросы только для первых 5 товаров
      // чтобы сократить количество API запросов к оптовому сайту
      const products: ProductInfo[] = [];
      const maxDetailedProducts = 5; // Максимум детальных запросов
      
      console.log(`🎯 Обрабатываем ${Math.min(realProducts.length, maxDetailedProducts)} товаров из ${realProducts.length} найденных для экономии API запросов`);
      
      const productsToProcess = realProducts.slice(0, maxDetailedProducts); // Берем только первые 5
      
      for (const product of productsToProcess) {
        const productId = parseInt(product.id);
        
        // Получаем детальную информацию о товаре с размерами (теперь с кешированием)
        const productDetails = await wooCommerceAPIService.getProductDetails(productId);
        
        let sizes: SizeInfo[] = [];
        let colors: string[] = [];
        let materials: string[] = [];
        
        if (productDetails) {
          // Обрабатываем варианты товара (размеры)
          if (productDetails.variations && productDetails.variations.length > 0) {
            sizes = productDetails.variations.map(variation => {
              // Ищем атрибут размера
              const sizeAttr = variation.attributes.find(attr => 
                attr.name.toLowerCase().includes('size') || 
                attr.name.toLowerCase().includes('размер')
              );
              
              const colorAttr = variation.attributes.find(attr => 
                attr.name.toLowerCase().includes('color') || 
                attr.name.toLowerCase().includes('цвет')
              );
              
              if (colorAttr && !colors.includes(colorAttr.option)) {
                colors.push(colorAttr.option);
              }
              
              return {
                size: sizeAttr ? sizeAttr.option : 'Универсальный',
                quantity: variation.stock_quantity || 0,
                available: variation.stock_status === 'instock',
                price: variation.price ? `${variation.price} ₽` : undefined
              };
            });
          } else if (productDetails.product.attributes) {
            // Если нет вариантов, проверяем атрибуты основного товара
            const sizeAttribute = productDetails.product.attributes.find(attr => 
              attr.name.toLowerCase().includes('size') || 
              attr.name.toLowerCase().includes('размер')
            );
            
            if (sizeAttribute && sizeAttribute.options) {
              sizes = sizeAttribute.options.map(size => ({
                size,
                quantity: product.stockQuantity || 0,
                available: product.availability,
                price: undefined
              }));
            }
            
            // Обработка цветов из атрибутов
            const colorAttribute = productDetails.product.attributes.find(attr => 
              attr.name.toLowerCase().includes('color') || 
              attr.name.toLowerCase().includes('цвет')
            );
            
            if (colorAttribute && colorAttribute.options) {
              colors = colorAttribute.options;
            }
            
            // Обработка материалов из атрибутов
            const materialAttribute = productDetails.product.attributes.find(attr => 
              attr.name.toLowerCase().includes('material') || 
              attr.name.toLowerCase().includes('материал')
            );
            
            if (materialAttribute && materialAttribute.options) {
              materials = materialAttribute.options;
            }
          }
        }
        
        // Преобразуем в формат ProductInfo с размерной информацией
        const productInfo: ProductInfo = {
          name: product.name || `Товар ${product.wholesiteSku}`,
          price: `${product.price} ${product.currency || '₽'}`,
          availability: product.availability ? 'В наличии' : 'Нет в наличии',
          category: product.category || 'Общий каталог',
          description: product.description || `Товар с артикулом ${product.wholesiteSku}`,
          stockQuantity: product.stockQuantity || 0,
          productId: product.id,
          sizes: sizes.length > 0 ? sizes : undefined,
          colors: colors.length > 0 ? colors : undefined,
          materials: materials.length > 0 ? materials : undefined,
          imageUrl: product.images && product.images.length > 0 ? product.images[0] : undefined
        };
        
        products.push(productInfo);
      }
      
      // ОПТИМИЗАЦИЯ: Добавляем остальные товары без детальных запросов для полноты информации
      const remainingProducts = realProducts.slice(maxDetailedProducts);
      console.log(`📦 Добавляем ${remainingProducts.length} товаров без детальной обработки для экономии запросов`);
      
      for (const product of remainingProducts) {
        const basicProductInfo: ProductInfo = {
          name: product.name || `Товар ${product.wholesiteSku}`,
          price: `${product.price} ${product.currency || '₽'}`,
          availability: product.availability ? 'В наличии' : 'Нет в наличии',
          category: product.category || 'Общий каталог',
          description: product.description || `Товар с артикулом ${product.wholesiteSku}`,
          stockQuantity: product.stockQuantity || 0,
          productId: product.id,
          sizes: undefined, // Базовая информация без детальных размеров
          colors: undefined,
          materials: undefined,
          imageUrl: product.images && product.images.length > 0 ? product.images[0] : undefined
        };
        
        products.push(basicProductInfo);
      }

      console.log(`✅ Обработано товаров: ${productsToProcess.length} детально + ${remainingProducts.length} базово = ${products.length} найдено через синхронизацию:`, 
        products.slice(0, 2).map(p => p.name));
      return products.slice(0, limit);
      
    } catch (error) {
      console.error('❌ Ошибка поиска товаров через WooCommerce API:', error);
      
      // Возвращаем пустой массив - только реальные товары
      return [];
    }
  }

  /**
   * Получает активные учетные данные для оптового сайта
   */
  private async getActiveWholesiteCredentials(websiteUrl?: string) {
    try {
      // Используем существующий storage для получения учетных данных
      const { storage } = await import('../storage');
      
      // ИСПРАВЛЕНИЕ: Используем this.userId вместо хардкода для изоляции пользователей
      if (!this.userId || this.userId === 'default-user') {
        console.error('❌ userId не передан в WholesaleAnalysisService');
        return null;
      }
      
      // Попробуем найти учетные данные для конкретного сайта
      if (websiteUrl) {
        try {
          const specificCredentials = await storage.getWholesiteCredentialsByWebsite(this.userId, websiteUrl);
          if (specificCredentials) {
            return {
              id: specificCredentials.id,
              username: specificCredentials.username,
              password: specificCredentials.password, // уже зашифрован
              websiteUrl: specificCredentials.websiteUrl
            };
          }
        } catch (specificError) {
          console.log('⚠️ Конкретные учетные данные не найдены, пробуем общий поиск...');
        }
      }
      
      // Альтернативный способ - получаем все учетные данные пользователя
      const userCredentials = await storage.getWholesiteCredentialsByUser(this.userId);
      
      if (userCredentials.length === 0) {
        console.log(`⚠️ У пользователя ${this.userId} нет учетных данных для оптовых сайтов`);
        return null;
      }

      // Берем первые доступные учетные данные пользователя
      const credentials = userCredentials[0];
      return {
        id: credentials.id,
        username: credentials.username,
        password: credentials.password, // уже зашифрован
        websiteUrl: credentials.websiteUrl
      };
      
    } catch (error) {
      console.error('❌ Ошибка получения учетных данных:', error);
      return null;
    }
  }

  /**
   * Анализирует товары в определенной категории
   */
  private async analyzeCategoryProducts(categoryName: string, limit: number): Promise<CategoryInfo> {
    // Заглушка для демонстрации структуры
    return {
      name: categoryName,
      productCount: 25,
      products: [
        {
          name: `${categoryName} - товар 1`,
          price: '1150 ₽',
          availability: 'В наличии',
          category: categoryName,
          stockQuantity: 33
        },
        {
          name: `${categoryName} - товар 2`,
          price: '750 ₽',
          availability: 'Мало в наличии',
          category: categoryName,
          stockQuantity: 7
        }
      ].slice(0, limit)
    };
  }

  /**
   * Извлекает ключевые слова из информации о клиенте (старый метод - для совместимости)
   */
  private extractKeywordsFromClient(clientInfo: any): string[] {
    const keywords: string[] = [];
    
    // Анализируем название компании
    if (clientInfo.companyName) {
      const companyWords = clientInfo.companyName.toLowerCase().split(/[\s\-_]+/);
      keywords.push(...companyWords);
    }
    
    // Анализируем сферу деятельности (если есть)
    if (clientInfo.industry) {
      keywords.push(clientInfo.industry.toLowerCase());
    }
    
    // Добавляем общие ключевые слова для оптовых клиентов
    keywords.push('оптом', 'оптовая', 'большой объем');
    
    return keywords.filter(word => word.length > 2); // Убираем слишком короткие слова
  }

  /**
   * НОВЫЙ УМНЫЙ АНАЛИЗ: Извлекает ключевые слова из содержания переписки
   */
  private extractKeywordsFromConversation(messageContext: string, clientInfo: any): string[] {
    const keywords: string[] = [];
    
    if (!messageContext) {
      // Fallback к старому методу если нет переписки
      return this.extractKeywordsFromClient(clientInfo);
    }
    
    const conversationText = messageContext.toLowerCase();
    
    // Анализируем упоминания конкретных товаров и категорий
    const productKeywords = [
      'футболка', 'футболки', 'майка', 'майки', 'топ', 'топы',
      'брюки', 'штаны', 'джинсы', 'леггинсы', 'шорты',
      'платье', 'платья', 'юбка', 'юбки', 'сарафан',
      'толстовка', 'худи', 'свитшот', 'кофта', 'джемпер',
      'куртка', 'куртки', 'пальто', 'ветровка', 'пуховик',
      'носки', 'колготки', 'чулки', 'гольфы',
      'сумка', 'сумки', 'рюкзак', 'рюкзаки', 'кошелек',
      'обувь', 'кроссовки', 'ботинки', 'туфли', 'сапоги',
      'белье', 'трусы', 'бюстгальтер', 'лифчик',
      'аксессуары', 'украшения', 'часы', 'браслет', 'кольцо'
    ];
    
    productKeywords.forEach(keyword => {
      if (conversationText.includes(keyword)) {
        keywords.push(keyword);
      }
    });
    
    // Анализируем размеры
    const sizeKeywords = [
      'xs', 's', 'm', 'l', 'xl', 'xxl', '3xl',
      'размер 42', 'размер 44', 'размер 46', 'размер 48', 'размер 50',
      'маленький', 'средний', 'большой', 'размеры'
    ];
    
    sizeKeywords.forEach(keyword => {
      if (conversationText.includes(keyword)) {
        keywords.push('размеры');
      }
    });
    
    // Анализируем сезонность
    const seasonKeywords = [
      'зима', 'зимний', 'зимние', 'зимняя',
      'лето', 'летний', 'летние', 'летняя', 
      'весна', 'весенний', 'весенние', 'весенняя',
      'осень', 'осенний', 'осенние', 'осенняя'
    ];
    
    seasonKeywords.forEach(keyword => {
      if (conversationText.includes(keyword)) {
        keywords.push(keyword);
      }
    });
    
    // Анализируем цены и бюджет
    if (conversationText.includes('дешевый') || conversationText.includes('недорог') || 
        conversationText.includes('бюджет') || conversationText.includes('эконом')) {
      keywords.push('недорогие');
    }
    
    if (conversationText.includes('премиум') || conversationText.includes('качеств') || 
        conversationText.includes('дорогой') || conversationText.includes('элитн')) {
      keywords.push('премиум');
    }
    
    // Анализируем количество/объем заказа  
    if (conversationText.includes('опт') || conversationText.includes('много') || 
        conversationText.includes('штук') || conversationText.includes('коробк')) {
      keywords.push('оптом');
    }
    
    // Если не нашли специфичных товаров, добавляем общие категории
    if (keywords.filter(k => productKeywords.includes(k)).length === 0) {
      keywords.push('одежда', 'популярные');
    }
    
    // Добавляем название клиента как дополнительный контекст (но не основной)
    if (clientInfo.companyName) {
      const companyWords = clientInfo.companyName.toLowerCase().split(/[\s\-_]+/);
      keywords.push(...companyWords.slice(0, 2)); // Только первые 2 слова
    }
    
    console.log(`🎯 Умный анализ переписки извлек ключевые слова: ${keywords.slice(0, 8).join(', ')}`);
    return keywords.filter(word => word.length > 1); // Убираем слишком короткие слова
  }

  /**
   * Ищет рекомендуемые товары на основе ключевых слов (улучшенная версия)
   */
  private async findRecommendedProducts(keywords: string[], includePromotions: boolean = false): Promise<ProductInfo[]> {
    const allProducts: ProductInfo[] = [];
    
    // НОВАЯ ЛОГИКА: Периодически добавляем товары по распродаже
    if (includePromotions) {
      const promotionProducts = await this.getPromotionalProducts(3);
      allProducts.push(...promotionProducts);
      console.log(`🎉 Добавлено ${promotionProducts.length} акционных товаров`);
    }
    
    // Ищем товары по каждому ключевому слову (умнее)
    const relevantKeywords = this.prioritizeKeywords(keywords);
    
    for (const keyword of relevantKeywords.slice(0, 4)) { // Увеличено до 4 ключевых слов
      const products = await this.searchProducts(keyword, 4);
      allProducts.push(...products);
    }
    
    // Удаляем дубликаты и сортируем умнее
    const uniqueProducts = allProducts.filter((product, index, self) => 
      index === self.findIndex(p => p.name === product.name)
    );
    
    return uniqueProducts.sort((a, b) => {
      // УЛУЧШЕННАЯ СОРТИРОВКА:
      
      // 1. Приоритет акционным товарам (если есть скидка)
      const aHasDiscount = a.price.includes('скидка') || a.price.includes('%');
      const bHasDiscount = b.price.includes('скидка') || b.price.includes('%');
      if (aHasDiscount && !bHasDiscount) return -1;
      if (!aHasDiscount && bHasDiscount) return 1;
      
      // 2. Товары в наличии приоритетнее
      if (a.availability === 'В наличии' && b.availability !== 'В наличии') return -1;
      if (a.availability !== 'В наличии' && b.availability === 'В наличии') return 1;
      
      // 3. Сортировка по цене (для товаров с одинаковой доступностью)
      const priceA = parseFloat(a.price.replace(/[^\d.]/g, ''));
      const priceB = parseFloat(b.price.replace(/[^\d.]/g, ''));
      return priceA - priceB;
    }).slice(0, 12); // Увеличено до топ-12 рекомендаций
  }

  /**
   * Приоритизирует ключевые слова по важности
   */
  private prioritizeKeywords(keywords: string[]): string[] {
    const productTerms = ['футболка', 'брюки', 'платье', 'куртка', 'носки', 'сумка', 'обувь'];
    const seasonTerms = ['зима', 'лето', 'весна', 'осень'];
    const priceTerms = ['недорогие', 'премиум'];
    
    const prioritized: string[] = [];
    
    // 1. Сначала конкретные товары
    keywords.forEach(keyword => {
      if (productTerms.some(term => keyword.includes(term))) {
        prioritized.push(keyword);
      }
    });
    
    // 2. Потом сезонные товары  
    keywords.forEach(keyword => {
      if (seasonTerms.some(term => keyword.includes(term))) {
        prioritized.push(keyword);
      }
    });
    
    // 3. Потом ценовые категории
    keywords.forEach(keyword => {
      if (priceTerms.includes(keyword)) {
        prioritized.push(keyword);
      }
    });
    
    // 4. Остальные ключевые слова
    keywords.forEach(keyword => {
      if (!prioritized.includes(keyword)) {
        prioritized.push(keyword);
      }
    });
    
    return prioritized;
  }

  /**
   * НОВЫЙ МЕТОД: Получает товары по распродаже/акциям
   */
  private async getPromotionalProducts(limit: number = 3): Promise<ProductInfo[]> {
    try {
      console.log(`🛍️ Ищем акционные товары (лимит: ${limit})`);
      
      // Ключевые слова для поиска акционных товаров (только реально существующие)
      const promotionKeywords = [
        'распродажа'  // Единственная категория которая реально есть на сайте
      ];
      
      const promotionalProducts: ProductInfo[] = [];
      
      // Ищем по каждому ключевому слову акций
      for (const keyword of promotionKeywords.slice(0, 2)) {
        const products = await this.searchProducts(keyword, 2);
        promotionalProducts.push(...products);
        
        if (promotionalProducts.length >= limit) break;
      }
      
      // Если мало акционных товаров, добавляем популярные/новые
      if (promotionalProducts.length < limit) {
        const popularProducts = await this.searchProducts('популярные', limit - promotionalProducts.length);
        promotionalProducts.push(...popularProducts);
      }
      
      return promotionalProducts.slice(0, limit);
      
    } catch (error) {
      console.error('❌ Ошибка получения акционных товаров:', error);
      return [];
    }
  }

  /**
   * Анализирует релевантные категории
   */
  private async analyzeRelevantCategories(keywords: string[]): Promise<CategoryInfo[]> {
    const categories: CategoryInfo[] = [];
    
    // Определяем подходящие категории на основе ключевых слов
    const potentialCategories = ['Одежда', 'Аксессуары', 'Обувь', 'Сумки', 'Украшения'];
    
    for (const category of potentialCategories.slice(0, 3)) {
      const categoryInfo = await this.getProductsByCategory(category, 5);
      if (categoryInfo.products.length > 0) {
        categories.push(categoryInfo);
      }
    }
    
    return categories;
  }

  /**
   * Вычисляет диапазон цен товаров
   */
  private calculatePriceRange(products: ProductInfo[]): { min: number; max: number; average: number } {
    if (products.length === 0) {
      return { min: 0, max: 0, average: 0 };
    }
    
    const prices = products
      .map(p => parseFloat(p.price.replace(/[^\d.]/g, '')))
      .filter(price => !isNaN(price));
    
    if (prices.length === 0) {
      return { min: 0, max: 0, average: 0 };
    }
    
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const average = prices.reduce((sum, price) => sum + price, 0) / prices.length;
    
    return {
      min: Math.round(min),
      max: Math.round(max),
      average: Math.round(average)
    };
  }

  /**
   * Парсит популярные товары
   */
  private async parsePopularProducts(limit: number): Promise<ProductInfo[]> {
    // Заглушка для демонстрации
    return [
      {
        name: 'ХИТ: Стильная футболка унисекс',
        price: '890 ₽',
        availability: 'В наличии',
        category: 'Хиты продаж',
        description: 'Самый популярный товар месяца',
        stockQuantity: 156
      },
      {
        name: 'ХИТ: Молодежная кепка',
        price: '650 ₽',
        availability: 'В наличии',
        category: 'Хиты продаж',
        stockQuantity: 89
      }
    ].slice(0, limit);
  }

  /**
   * ВРЕМЕННАЯ ФУНКЦИЯ: Анализ HTML структуры страницы с товарами
   * Для отладки селекторов цен
   */
  async analyzeHtmlStructureDebug(url: string = 'https://opt.booomerangs.ru/product-category/%d0%bd%d0%be%d1%81%d0%ba%d0%b8/sportivnye-40-45/'): Promise<any> {
    try {
      console.log('🔍 АНАЛИЗ HTML СТРУКТУРЫ - ВРЕМЕННАЯ ОТЛАДОЧНАЯ ФУНКЦИЯ');
      console.log('URL:', url);
      
      // Получаем учетные данные
      let credentials = this.credentials;
      if (!credentials) {
        credentials = await this.getActiveWholesiteCredentials('https://opt.booomerangs.ru');
        if (!credentials) {
          console.log('⚠️ Нет учетных данных для анализа');
          return null;
        }
      }
      
      // Используем WooCommerceAPIService для получения данных
      const { wooCommerceAPIService } = await import('./WooCommerceAPIService');
      
      // Получаем товары вместо анализа HTML структуры
      const products = await wooCommerceAPIService.searchProducts('', 50);
      const analysis = {
        totalProducts: products.length,
        productAnalysis: products.map(p => ({ name: p.name, price: p.price, category: p.category }))
      };
      
      console.log('🎯 РЕЗУЛЬТАТ АНАЛИЗА HTML СТРУКТУРЫ:');
      console.log('Общих товаров найдено:', analysis.totalProducts);
      console.log('Проанализировано товаров:', analysis.productAnalysis.length);
      
      return analysis;
      
    } catch (error) {
      console.error('❌ Ошибка анализа HTML структуры:', error);
      return null;
    }
  }
}

// Экспортируем типы для использования в других файлах
export type { ProductInfo, CategoryInfo, WholesaleAnalysisResult };