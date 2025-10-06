import fetch from 'node-fetch';
import crypto from 'crypto';

// Типы для VK Long Poll API
interface VKLongPollServer {
  key: string;
  server: string;
  ts: string;
}

interface VKLongPollUpdate {
  type: string;
  object: {
    message?: {
      id: number;
      from_id: number;
      peer_id: number;
      text: string;
      date: number;
      out: number;
      attachments?: any[];
      conversation_message_id: number;
    };
    user_id?: number;
    extra?: any;
  };
  group_id?: number;
}

// VK Long Poll API v3 использует массивы для событий
type VKLongPollEventArray = any[];

interface VKLongPollResponse {
  ts?: string;
  updates?: VKLongPollEventArray[]; // Изменено для v3 API
  failed?: number;
}

interface VKMessageEvent {
  messageId: number;
  fromId: number;
  peerId: number;
  text: string;
  date: Date;
  isOutgoing: boolean;
  attachments: any[];
  conversationMessageId: number;
}

export class VKLongPollService {
  private accessToken: string;
  private apiVersion: string = '5.199';
  private isRunning = false;
  private currentTs: string | null = null;
  private longPollServer: VKLongPollServer | null = null;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 10;
  private reconnectDelay = 5000; // 5 секунд
  private onNewMessage?: (event: VKMessageEvent) => void;
  private onStatusUpdate?: (userId: number, isOnline: boolean) => void;
  private onError?: (error: string) => void;

  constructor(
    accessToken: string,
    callbacks: {
      onNewMessage?: (event: VKMessageEvent) => void;
      onStatusUpdate?: (userId: number, isOnline: boolean) => void;
      onError?: (error: string) => void;
    }
  ) {
    this.accessToken = accessToken;
    this.onNewMessage = callbacks.onNewMessage;
    this.onStatusUpdate = callbacks.onStatusUpdate;
    this.onError = callbacks.onError;
  }

  /**
   * Запустить Long Poll сервис
   */
  async start(): Promise<void> {
    if (this.isRunning) {
      console.log('🔄 VK Long Poll уже запущен');
      return;
    }

    console.log('🚀 Запуск VK Long Poll сервиса...');
    this.isRunning = true;
    this.reconnectAttempts = 0;

    try {
      await this.initializeLongPollServer();
      await this.startPolling();
    } catch (error) {
      console.error('❌ Ошибка запуска VK Long Poll:', error);
      this.onError?.(`Ошибка запуска Long Poll: ${error}`);
      await this.handleReconnect();
    }
  }

  /**
   * Остановить Long Poll сервис
   */
  stop(): void {
    console.log('🛑 Остановка VK Long Poll сервиса...');
    this.isRunning = false;
    this.currentTs = null;
    this.longPollServer = null;
    this.reconnectAttempts = 0;
  }

  /**
   * Получить Long Poll сервер от VK API
   */
  private async initializeLongPollServer(): Promise<void> {
    console.log('🔧 Инициализация VK Long Poll сервера...');
    
    const response = await fetch(
      `https://api.vk.com/method/messages.getLongPollServer?access_token=${this.accessToken}&v=${this.apiVersion}&need_pts=1&lp_version=3`
    );

    if (!response.ok) {
      throw new Error(`HTTP Error: ${response.status}`);
    }

    const data: any = await response.json();

    if (data.error) {
      throw new Error(`VK API Error: ${data.error.error_msg} (${data.error.error_code})`);
    }

    if (!data.response) {
      throw new Error('Нет данных сервера в ответе VK API');
    }

    this.longPollServer = {
      key: data.response.key,
      server: data.response.server,
      ts: data.response.ts
    };

    this.currentTs = data.response.ts;
    console.log('✅ VK Long Poll сервер инициализирован:', this.longPollServer.server);
  }

  /**
   * Основной цикл Long Poll
   */
  private async startPolling(): Promise<void> {
    while (this.isRunning && this.longPollServer && this.currentTs) {
      try {
        await this.poll();
        this.reconnectAttempts = 0; // Сброс счетчика при успешном подключении
      } catch (error) {
        console.error('❌ Ошибка в Long Poll:', error);
        this.onError?.(`Long Poll ошибка: ${error}`);
        await this.handleReconnect();
      }
    }
  }

  /**
   * Выполнить один Long Poll запрос
   */
  private async poll(): Promise<void> {
    if (!this.longPollServer || !this.currentTs) {
      throw new Error('Long Poll сервер не инициализирован');
    }

    const url = `https://${this.longPollServer.server}?act=a_check&key=${this.longPollServer.key}&ts=${this.currentTs}&wait=25&mode=2&version=3`;
    
    console.log('🔍 Выполняю Long Poll запрос...');
    
    const response = await fetch(url, {
      timeout: 30000 // 30 секунд таймаут
    });

    if (!response.ok) {
      throw new Error(`HTTP Error: ${response.status}`);
    }

    const data: VKLongPollResponse = await response.json();

    // Обработка ошибок Long Poll
    if (data.failed) {
      await this.handleLongPollError(data.failed);
      return;
    }

    // Обновляем ts для следующего запроса
    if (data.ts) {
      this.currentTs = data.ts;
    }

    // Обрабатываем события
    if (data.updates && data.updates.length > 0) {
      console.log(`📨 Получено ${data.updates.length} событий от VK Long Poll`);
      console.log('🔍 Детальная информация о событиях:', JSON.stringify(data.updates, null, 2));
      
      for (const update of data.updates) {
        console.log('🔄 Обрабатывается событие:', JSON.stringify(update));
        await this.handleUpdate(update);
      }
    }
  }

  /**
   * Обработать событие от VK Long Poll (API v3 формат - массивы)
   */
  private async handleUpdate(update: VKLongPollEventArray): Promise<void> {
    try {
      if (!Array.isArray(update) || update.length === 0) {
        console.log('⚠️ Неверный формат события VK:', update);
        return;
      }

      const eventType = update[0];
      console.log('🔄 Обработка события VK (тип:', eventType, ')');

      switch (eventType) {
        case 4: // Новое сообщение
          await this.handleNewMessageV3(update);
          break;

        case 5: // Редактирование сообщения
          await this.handleMessageEditV3(update);
          break;

        case 8: // Пользователь онлайн
          await this.handleUserOnlineV3(update);
          break;

        case 9: // Пользователь офлайн
          await this.handleUserOfflineV3(update);
          break;

        case 61: // Набор сообщения
        case 62: // Остановка набора
          // Игнорируем события набора для упрощения
          break;

        default:
          console.log('ℹ️ Неизвестный тип события VK:', eventType, 'данные:', update.slice(1));
          break;
      }
    } catch (error) {
      console.error('❌ Ошибка обработки события VK:', error);
    }
  }

  /**
   * Обработать новое сообщение (VK Long Poll API v3)
   * Формат: [4, message_id, flags, peer_id, timestamp, text, {from_id, conversation_message_id, ...}]
   */
  private async handleNewMessageV3(update: VKLongPollEventArray): Promise<void> {
    try {
      if (update.length < 7) {
        console.log('⚠️ Неполные данные сообщения:', update);
        return;
      }

      const [eventType, messageId, flags, peerId, timestamp, text, extra] = update;
      
      // Проверяем что это входящее сообщение (флаг 2 не установлен)
      const isOutgoing = (flags & 2) !== 0;
      if (isOutgoing) {
        console.log('⏭️ Пропуск исходящего сообщения (ID:', messageId, ')');
        return;
      }

      // Проверяем что это личное сообщение (peer_id === from_id)
      const fromId = extra?.from_id || peerId;
      if (peerId !== fromId && peerId > 2000000000) {
        console.log('⏭️ Пропуск группового сообщения (peer_id:', peerId, ')');
        return;
      }

      console.log('💬 Новое VK сообщение v3:', {
        messageId,
        fromId,
        peerId,
        text: text?.substring(0, 50) + '...'
      });

      const messageEvent: VKMessageEvent = {
        messageId: messageId,
        fromId: fromId,
        peerId: peerId,
        text: text || '',
        date: new Date(timestamp * 1000),
        isOutgoing: isOutgoing,
        attachments: extra?.attachments || [],
        conversationMessageId: extra?.conversation_message_id || messageId
      };

      this.onNewMessage?.(messageEvent);
      
    } catch (error) {
      console.error('❌ Ошибка обработки нового сообщения v3:', error);
    }
  }

  /**
   * Обработать редактирование сообщения (VK Long Poll API v3)
   */
  private async handleMessageEditV3(update: VKLongPollEventArray): Promise<void> {
    console.log('✏️ Сообщение отредактировано v3:', update[1]);
    // Обрабатываем как новое сообщение
    await this.handleNewMessageV3(update);
  }

  /**
   * Обработать пользователя онлайн (VK Long Poll API v3)
   * Формат: [8, user_id, platform]
   */
  private async handleUserOnlineV3(update: VKLongPollEventArray): Promise<void> {
    try {
      if (update.length < 2) return;
      
      const userId = Math.abs(update[1]); // Убираем знак если есть
      console.log(`👤 VK пользователь ${userId} онлайн (v3)`);
      
      this.onStatusUpdate?.(userId, true);
    } catch (error) {
      console.error('❌ Ошибка обработки статуса онлайн v3:', error);
    }
  }

  /**
   * Обработать пользователя офлайн (VK Long Poll API v3)
   * Формат: [9, user_id, flags, timestamp]
   */
  private async handleUserOfflineV3(update: VKLongPollEventArray): Promise<void> {
    try {
      if (update.length < 2) return;
      
      const userId = Math.abs(update[1]); // Убираем знак если есть
      console.log(`👤 VK пользователь ${userId} офлайн (v3)`);
      
      this.onStatusUpdate?.(userId, false);
    } catch (error) {
      console.error('❌ Ошибка обработки статуса офлайн v3:', error);
    }
  }

  /**
   * Обработать новое сообщение (старый формат)
   */
  private async handleNewMessage(message: any): Promise<void> {
    // Пропускаем исходящие сообщения (наши собственные)
    if (message.out === 1) {
      console.log('⏭️ Пропуск исходящего сообщения');
      return;
    }

    // Обрабатываем только личные сообщения
    if (message.peer_id !== message.from_id) {
      console.log('⏭️ Пропуск группового сообщения');
      return;
    }

    console.log('💬 Новое сообщение от пользователя:', message.from_id);

    const messageEvent: VKMessageEvent = {
      messageId: message.id,
      fromId: message.from_id,
      peerId: message.peer_id,
      text: message.text || '',
      date: new Date(message.date * 1000),
      isOutgoing: message.out === 1,
      attachments: message.attachments || [],
      conversationMessageId: message.conversation_message_id
    };

    this.onNewMessage?.(messageEvent);
  }

  /**
   * Обработать редактирование сообщения
   */
  private async handleMessageEdit(message: any): Promise<void> {
    console.log('✏️ Сообщение отредактировано:', message.id);
    // В данном случае можно обработать как новое сообщение
    // или создать отдельный callback для редактирования
    await this.handleNewMessage(message);
  }

  /**
   * Обработать ошибки Long Poll
   */
  private async handleLongPollError(errorCode: number): Promise<void> {
    console.error('🚨 Ошибка VK Long Poll:', errorCode);

    switch (errorCode) {
      case 1:
        // История событий устарела или была частично утеряна
        console.log('🔄 Обновление ts из-за устаревшей истории');
        await this.initializeLongPollServer();
        break;

      case 2:
        // Истёк срок действия ключа
        console.log('🔑 Обновление ключа Long Poll');
        await this.initializeLongPollServer();
        break;

      case 3:
        // Информация утеряна
        console.log('📊 Полная переинициализация Long Poll');
        await this.initializeLongPollServer();
        break;

      case 4:
        // Неверная версия
        console.log('⚠️ Неверная версия Long Poll API');
        throw new Error('Неверная версия Long Poll API');

      default:
        console.log('❓ Неизвестная ошибка Long Poll:', errorCode);
        await this.initializeLongPollServer();
        break;
    }
  }

  /**
   * Обработать переподключение с экспоненциальной задержкой
   */
  private async handleReconnect(): Promise<void> {
    if (!this.isRunning) {
      return;
    }

    this.reconnectAttempts++;

    if (this.reconnectAttempts > this.maxReconnectAttempts) {
      console.error('❌ Превышено максимальное количество попыток переподключения');
      this.onError?.('Превышено максимальное количество попыток переподключения к VK Long Poll');
      this.stop();
      return;
    }

    // Экспоненциальная задержка: 5s, 10s, 20s, 40s, ...
    const delay = this.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1);
    console.log(`🔄 Попытка переподключения ${this.reconnectAttempts}/${this.maxReconnectAttempts} через ${delay}ms`);

    await new Promise(resolve => setTimeout(resolve, delay));

    if (this.isRunning) {
      try {
        await this.initializeLongPollServer();
        await this.startPolling();
      } catch (error) {
        console.error('❌ Ошибка переподключения:', error);
        await this.handleReconnect();
      }
    }
  }

  /**
   * Проверить статус работы сервиса
   */
  isActive(): boolean {
    return this.isRunning;
  }

  /**
   * Получить информацию о состоянии
   */
  getStatus(): { isRunning: boolean; reconnectAttempts: number; hasServer: boolean } {
    return {
      isRunning: this.isRunning,
      reconnectAttempts: this.reconnectAttempts,
      hasServer: this.longPollServer !== null
    };
  }
}