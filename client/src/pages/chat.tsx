import { useEffect, useState } from "react";
import { User, MessageWithUser } from "@shared/schema";
import Sidebar from "@/components/chat/sidebar";
import MessageList from "@/components/chat/message-list";
import MessageInput from "@/components/chat/message-input";
import UserRegistration from "@/components/user-registration";
import { useWebSocket } from "@/hooks/use-websocket";
import { useChat } from "@/hooks/use-chat";
import { useAuthQuery } from "@/hooks/use-auth";
import { useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Menu, Search, Video, Settings, Users, Bot, Trash2, Palette, Package, ChevronDown, ChevronUp, Cpu, Volume2, VolumeX, Mic, MicOff } from "lucide-react";
import { useHologram } from "@/hooks/use-hologram";
import DraggableHologram from "@/components/draggable-hologram";
import { getCacheUserKey } from "@/lib/cache-keys";
import { ResizablePanelGroup, ResizablePanel, ResizableHandle } from "@/components/ui/resizable";
import { useIsMobile } from "@/hooks/use-mobile";

interface ChatProps {
  initialChatType?: "general" | "private" | "design" | "wholesale";
}

export default function Chat({ initialChatType = "general" }: ChatProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isAiActive, setIsAiActive] = useState(true);
  const [currentChatType, setCurrentChatType] = useState<"general" | "private" | "design" | "wholesale">(initialChatType);
  const [selectedTargetUserId, setSelectedTargetUserId] = useState<string | undefined>(undefined);
  const [vkCommandsOpen, setVkCommandsOpen] = useState(false);
  const [inputMessage, setInputMessage] = useState("");
  const [ttsChunks, setTtsChunks] = useState<Record<string, Array<{id: string, audioUrl: string, order: number}>>>({});
  const queryClient = useQueryClient();
  const isMobile = useIsMobile();
  
  // Получаем текущего пользователя из авторизации
  const { user: currentUser, isLoading: authLoading } = useAuthQuery();
  
  // Глобальное состояние голограммы
  const { isVisible: isHologramVisible, hideHologram, isListening, toggleHologram, setStreamingState, streamingTtsEnabled, toggleStreamingTts, voiceInputEnabled, toggleVoiceInput } = useHologram();

  // Синхронизация currentChatType с initialChatType (при смене роута)
  useEffect(() => {
    setCurrentChatType(initialChatType);
  }, [initialChatType]);
  
  // Dynamic colors based on chat type
  const getChatColors = (chatType: "general" | "private" | "design" | "wholesale") => {
    switch (chatType) {
      case "general":
        return {
          primary: "green-500",
          light: "green-300", 
          dark: "green-900",
          text: "green-400",
          hover: "green-300",
          bg: "green-900/20"
        };
      case "private":
        return {
          primary: "red-500",
          light: "red-300",
          dark: "red-900", 
          text: "red-400",
          hover: "red-300",
          bg: "red-900/20"
        };
      case "design":
        return {
          primary: "purple-500",
          light: "purple-300",
          dark: "purple-900",
          text: "purple-400",
          hover: "purple-300",
          bg: "purple-900/20"
        };
      case "wholesale":
        return {
          primary: "orange-500",
          light: "orange-300",
          dark: "orange-900",
          text: "orange-400",
          hover: "orange-300",
          bg: "orange-900/20"
        };
      default:
        return {
          primary: "cyan-500",
          light: "cyan-300",
          dark: "cyan-900",
          text: "cyan-400",
          hover: "cyan-300",
          bg: "cyan-900/20"
        };
    }
  };
  
  const colors = getChatColors(currentChatType);
  
  // ИСПРАВЛЕНИЕ ИЗОЛЯЦИИ: для private чатов передаем selectedTargetUserId 
  const { messages, users, sendMessage, isLoading, messageAudioUrls } = useChat(currentChatType, selectedTargetUserId);
  const { isConnected, socket } = useWebSocket(currentUser?.id);

  // Определяем, идет ли стриминг AI для текущего чата
  const isAiStreaming = messages.some(msg => 
    msg.isAI && 
    msg.isTyping && 
    msg.chatType === currentChatType &&
    (currentChatType !== "private" || msg.privateChatUserId === selectedTargetUserId)
  );

  // Пользователь теперь получается из авторизации
  // useEffect больше не нужен

  // Listen for WebSocket messages
  useEffect(() => {
    if (!socket) return;

    const handleMessage = (event: MessageEvent) => {
      try {
        const wsMessage = JSON.parse(event.data);
        
        switch (wsMessage.type) {
          case "message":
            // Invalidate and refetch messages when new message arrives
            // ИЗОЛЯЦИЯ КЭША: для private чатов используем target user из WebSocket сообщения
            const targetUserId = currentChatType === "private" ? wsMessage.data.privateChatUserId : selectedTargetUserId;
            const cacheUserId = getCacheUserKey(currentChatType, currentUser?.id, targetUserId);
            queryClient.invalidateQueries({ queryKey: ["/api/messages", currentChatType, cacheUserId] });
            break;
            
          case "message_update":
            // Handle streaming AI responses - update specific chat cache
            // ИЗОЛЯЦИЯ КЭША: используем chatType и privateChatUserId из WebSocket сообщения для правильной изоляции кэшей
            const chatTypeForUpdate = wsMessage.data.chatType || currentChatType;
            const targetUserIdForUpdate = chatTypeForUpdate === "private" ? wsMessage.data.privateChatUserId : selectedTargetUserId;
            const userIdForUpdate = getCacheUserKey(chatTypeForUpdate, currentUser?.id, targetUserIdForUpdate);
            
            queryClient.setQueryData(["/api/messages", chatTypeForUpdate, userIdForUpdate], (oldMessages: MessageWithUser[] | undefined) => {
              if (!oldMessages) return oldMessages;
              
              const messageId = wsMessage.data.id;
              const existingMessageIndex = oldMessages.findIndex(msg => msg.id === messageId);
              
              if (existingMessageIndex >= 0) {
                // Update existing message
                const updatedMessages = [...oldMessages];
                const existingMessage = updatedMessages[existingMessageIndex];
                
                // Определяем, завершен ли стрим (если сообщение не изменилось значительно или есть маркер завершения)
                const isStreamFinished = wsMessage.data.finished || 
                  (existingMessage.content.length > 0 && 
                   wsMessage.data.content === existingMessage.content);
                
                updatedMessages[existingMessageIndex] = {
                  ...existingMessage,
                  content: wsMessage.data.content,
                  isTyping: existingMessage.isAI ? !isStreamFinished : existingMessage.isTyping,
                  attachments: wsMessage.data.attachments || existingMessage.attachments,
                  attachmentTypes: wsMessage.data.attachmentTypes || existingMessage.attachmentTypes,
                  attachmentNames: wsMessage.data.attachmentNames || existingMessage.attachmentNames,
                };
                
                console.log('🔄 AI message updated:', {
                  messageId,
                  contentLength: wsMessage.data.content.length,
                  isTyping: updatedMessages[existingMessageIndex].isTyping,
                  isStreamFinished
                });
                
                return updatedMessages;
              } else {
                // Add new streaming message with correct chat type - начинаем со стриминга
                const isNewAiMessage = wsMessage.data.isAI !== false; // Предполагаем AI, если не указано иное
                const newMessage: MessageWithUser = {
                  id: messageId,
                  content: wsMessage.data.content,
                  userId: null,
                  isAI: true,
                  timestamp: new Date(),
                  isTyping: isNewAiMessage && !wsMessage.data.finished, // AI стримит, если не завершено
                  chatType: chatTypeForUpdate,
                  privateChatUserId: userIdForUpdate || null,
                  attachments: wsMessage.data.attachments || null,
                  attachmentTypes: wsMessage.data.attachmentTypes || null,
                  attachmentNames: wsMessage.data.attachmentNames || null,
                  originalImageUrl: null,
                  editPrompt: null,
                  audioUrl: null,
                  user: undefined
                };
                
                console.log('🆕 New AI message created:', {
                  messageId,
                  contentLength: wsMessage.data.content.length,
                  isTyping: newMessage.isTyping,
                  finished: wsMessage.data.finished
                });
                
                return [...oldMessages, newMessage];
              }
            });
            break;
            
          case "client_created":
            // Update client list when new client is created
            console.log("✅ New client created:", wsMessage.data);
            queryClient.invalidateQueries({ queryKey: ["/api/clients"] });
            break;
            
          case "typing":
            // Handle typing indicators here if needed
            console.log("User typing:", wsMessage.data);
            break;

          case "tts_chunk":
            // Handle TTS chunk for streaming audio
            const { messageId, chunkId, audioUrl, order } = wsMessage.data;
            console.log(`🔊 TTS chunk received for message ${messageId}: chunk ${order}`);
            
            setTtsChunks(prev => {
              const messageChunks = prev[messageId] || [];
              // Проверяем, нет ли уже этого чанка
              if (messageChunks.some(c => c.id === chunkId)) {
                return prev;
              }
              
              return {
                ...prev,
                [messageId]: [...messageChunks, { id: chunkId, audioUrl, order }]
              };
            });
            break;
        }
      } catch (error) {
        console.error("Error parsing WebSocket message:", error);
      }
    };

    socket.addEventListener("message", handleMessage);
    return () => socket.removeEventListener("message", handleMessage);
  }, [socket, queryClient]);

  const onlineCount = users.filter(u => u.isOnline).length;

  // Function to clear chat history
  const clearChatHistory = async (chatType: "general" | "private" | "design" | "wholesale") => {
    try {
      // ИСПРАВЛЕНИЕ ИЗОЛЯЦИИ: для private чатов передаем selectedTargetUserId
      const userId = chatType === "private" ? selectedTargetUserId : undefined;
      await apiRequest("/api/clear-chat", {
        method: "DELETE",
        body: JSON.stringify({ chatType, userId: userId || null })
      });
      
      // Refresh messages after clearing  
      // ИЗОЛЯЦИЯ КЭША: для private чатов используем selectedTargetUserId
      const cacheUserId = getCacheUserKey(chatType, currentUser?.id, selectedTargetUserId);
      queryClient.invalidateQueries({ queryKey: ["/api/messages", chatType, cacheUserId] });
      
      console.log(`${chatType} chat history cleared`);
    } catch (error) {
      console.error("Failed to clear chat history:", error);
    }
  };

  // Функция для вставки VK-команды в поле ввода
  const insertVkCommand = (command: string) => {
    setInputMessage(command);
    setVkCommandsOpen(false); // Закрываем панель команд после выбора
  };

  // Show registration form if no current user
  if (!currentUser) {
    return (
      <UserRegistration 
        onUserCreated={(user) => {
          // Пользователь создан, обновляем данные авторизации
          queryClient.invalidateQueries({ queryKey: ["/api/users"] });
          queryClient.invalidateQueries({ queryKey: ["/api/auth/me"] });
        }} 
      />
    );
  }

  return (
    <div className="flex h-[100dvh] w-full max-w-[100vw] bg-chat-bg cyberpunk-grid overflow-x-hidden">
      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div 
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm lg:hidden" 
          onClick={() => setSidebarOpen(false)}
        />
      )}
      
      {/* Mobile Sidebar */}
      <div className={`
        fixed z-50 lg:hidden
        w-80 max-w-[85vw]
        holographic border-r border-${colors.primary}/30
        ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'} 
        flex flex-col
        transition-transform duration-300 ease-in-out
        h-full
      `}>
        <Sidebar 
          users={users} 
          currentUser={currentUser} 
          onlineCount={onlineCount}
          isAiActive={isAiActive}
          onAiToggle={() => setIsAiActive(!isAiActive)}
          currentChatType={currentChatType}
          onClose={() => setSidebarOpen(false)}
        />
      </div>

      {/* Desktop Layout with ResizablePanelGroup */}
      {!isMobile && (
        <ResizablePanelGroup direction="horizontal" className="flex-1 min-h-0">
        {/* Resizable Sidebar - Hidden on mobile */}
        <ResizablePanel defaultSize={20} minSize={15} maxSize={35} className="hidden lg:flex lg:flex-col holographic border-r border-${colors.primary}/30">
          <Sidebar 
            users={users} 
            currentUser={currentUser} 
            onlineCount={onlineCount}
            isAiActive={isAiActive}
            onAiToggle={() => setIsAiActive(!isAiActive)}
            currentChatType={currentChatType}
          />
        </ResizablePanel>

        <ResizableHandle withHandle className="hidden lg:flex bg-${colors.primary}/20 hover:bg-${colors.primary}/40 transition-colors" />

        {/* Main Chat Area - Full width on mobile, 80% on desktop */}
        <ResizablePanel defaultSize={80} className="flex flex-col min-h-0">
        {/* Chat Header */}
        <div className={`holographic border-b border-${colors.primary}/30 p-3 lg:p-4`}>
          <div className="flex items-center justify-between mb-2 lg:mb-3">
            <div className="flex items-center space-x-2 lg:space-x-3 flex-1 min-w-0">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className={`lg:hidden text-${colors.text} hover:text-${colors.hover} hover:bg-${colors.bg} p-2 touch-manipulation`}
                onClick={() => setSidebarOpen(!sidebarOpen)}
                data-testid="button-toggle-sidebar"
              >
                <Menu className="h-6 w-6" />
              </Button>
              <h2 className="text-base lg:text-lg font-semibold neon-text truncate" data-testid="text-chat-title">
                BOOOMERANGS AI
              </h2>
              {currentChatType === "general" && (
                <span className={`hidden sm:inline px-2 py-1 bg-${colors.dark}/50 text-${colors.light} text-xs font-medium rounded-full border border-${colors.primary}/50`} data-testid="text-online-count">
                  {onlineCount} {onlineCount === 1 ? 'активный' : 'активных'}
                </span>
              )}
              {currentChatType === "private" && (
                <span className={`hidden sm:inline px-2 py-1 bg-${colors.dark}/50 text-${colors.light} text-xs font-medium rounded-full border border-${colors.primary}/50`} data-testid="text-private-indicator">
                  🤖 Приватный чат
                </span>
              )}
              {currentChatType === "design" && (
                <span className={`hidden sm:inline px-2 py-1 bg-${colors.dark}/50 text-${colors.light} text-xs font-medium rounded-full border border-${colors.primary}/50`} data-testid="text-design-indicator">
                  🎨 Арт-цех
                </span>
              )}
              {currentChatType === "wholesale" && (
                <span className={`hidden sm:inline px-2 py-1 bg-${colors.dark}/50 text-${colors.light} text-xs font-medium rounded-full border border-${colors.primary}/50`} data-testid="text-wholesale-indicator">
                  📦 Оптовый отдел
                </span>
              )}
            </div>
            <div className="flex items-center space-x-1 lg:space-x-2">
              {/* Кнопка голограммы - всегда видна */}
              <Button 
                type="button"
                variant="ghost" 
                size="sm" 
                title={isHologramVisible ? "Скрыть голограмму" : "Показать голограмму"} 
                className={`${isHologramVisible ? 'text-blue-400 bg-blue-900/20' : `text-${colors.text}`} hover:text-blue-300 hover:bg-blue-900/20 p-2 touch-manipulation`} 
                onClick={toggleHologram}
                data-testid="button-toggle-hologram"
              >
                <Cpu className="h-5 w-5" />
              </Button>

              {/* Кнопка голосового стриминга - во всех чатах */}
              <Button 
                type="button"
                variant="ghost" 
                size="sm" 
                title={streamingTtsEnabled ? "Выключить голосовой стриминг" : "Включить голосовой стриминг"} 
                className={`${streamingTtsEnabled ? 'text-green-400 bg-green-900/20' : `text-${colors.text}`} hover:text-green-300 hover:bg-green-900/20 p-2 touch-manipulation`} 
                onClick={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  toggleStreamingTts();
                }}
                data-testid="button-toggle-streaming-tts"
              >
                {streamingTtsEnabled ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
              </Button>

              {/* Кнопка голосового ввода - во всех чатах */}
              <Button 
                type="button"
                variant="ghost" 
                size="sm" 
                title={voiceInputEnabled ? "Выключить голосовой ввод" : "Включить голосовой ввод"} 
                className={`${voiceInputEnabled ? 'text-blue-400 bg-blue-900/20' : `text-${colors.text}`} hover:text-blue-300 hover:bg-blue-900/20 p-2 touch-manipulation`} 
                onClick={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  toggleVoiceInput();
                }}
                data-testid="button-toggle-voice-input"
              >
                {voiceInputEnabled ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
              </Button>
              
              {/* Остальные кнопки скрыты на мобильных */}
              <div className="hidden sm:flex items-center space-x-1 lg:space-x-2">
                <Button type="button" variant="ghost" size="sm" title="Сканирование данных" className={`text-${colors.text} hover:text-${colors.hover} hover:bg-${colors.bg} p-2 touch-manipulation`} data-testid="button-search">
                  <Search className="h-5 w-5" />
                </Button>
                <Button type="button" variant="ghost" size="sm" title="Holo-связь" className={`text-${colors.text} hover:text-${colors.hover} hover:bg-${colors.bg} p-2 touch-manipulation`} data-testid="button-video">
                  <Video className="h-5 w-5" />
                </Button>
                <Button type="button" variant="ghost" size="sm" title="Системные настройки" className={`text-${colors.text} hover:text-${colors.hover} hover:bg-${colors.bg} p-2 touch-manipulation`} data-testid="button-settings">
                  <Settings className="h-5 w-5" />
                </Button>
              </div>
            </div>
          </div>
          
          {/* Chat Type Tabs */}
          <div className="flex flex-wrap gap-0.5 md:gap-1 pb-1">
            <div className="flex items-center gap-0.5">
              <Button
                type="button"
                variant={currentChatType === "general" ? "default" : "ghost"}
                size="sm"
                onClick={() => setCurrentChatType("general")}
                className={`flex items-center gap-1 md:gap-2 transition-colors touch-manipulation px-2 md:px-3 text-xs md:text-sm ${
                  currentChatType === "general" 
                    ? 'bg-green-500/20 text-green-300 border border-green-500/50' 
                    : 'text-green-400 hover:text-green-300 hover:bg-green-900/20'
                }`}
                data-testid="button-general-chat"
              >
                <Users className="h-4 w-4" />
                <span>{isMobile ? 'Общий' : 'Общий чат'}</span>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => clearChatHistory("general")}
                className="text-green-500 hover:text-green-400 hover:bg-green-900/20 p-1.5 md:p-2 touch-manipulation"
                title="Очистить историю общего чата"
                data-testid="button-clear-general-chat"
              >
                <Trash2 className="h-3 w-3" />
              </Button>
            </div>
            <div className="flex items-center gap-0.5">
              <Button
                type="button"
                variant={currentChatType === "private" ? "default" : "ghost"}
                size="sm"
                onClick={() => setCurrentChatType("private")}
                className={`flex items-center gap-1 md:gap-2 transition-colors touch-manipulation px-2 md:px-3 text-xs md:text-sm ${
                  currentChatType === "private" 
                    ? 'bg-red-500/20 text-red-300 border border-red-500/50' 
                    : 'text-red-400 hover:text-red-300 hover:bg-red-900/20'
                }`}
                data-testid="button-private-chat"
              >
                <Bot className="h-4 w-4" />
                <span>{isMobile ? 'AI' : 'AI Чат'}</span>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => clearChatHistory("private")}
                className="text-red-500 hover:text-red-400 hover:bg-red-900/20 p-1.5 md:p-2 touch-manipulation"
                title="Очистить историю AI чата"
                data-testid="button-clear-private-chat"
              >
                <Trash2 className="h-3 w-3" />
              </Button>
            </div>
            <div className="flex items-center gap-0.5">
              <Button
                type="button"
                variant={currentChatType === "design" ? "default" : "ghost"}
                size="sm"
                onClick={() => setCurrentChatType("design")}
                className={`flex items-center gap-1 md:gap-2 transition-colors touch-manipulation px-2 md:px-3 text-xs md:text-sm ${
                  currentChatType === "design" 
                    ? 'bg-purple-500/20 text-purple-300 border border-purple-500/50' 
                    : 'text-purple-400 hover:text-purple-300 hover:bg-purple-900/20'
                }`}
                data-testid="button-design-chat"
              >
                <Palette className="h-4 w-4" />
                <span>{isMobile ? 'Арт' : 'Арт-цех'}</span>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => clearChatHistory("design")}
                className="text-purple-500 hover:text-purple-400 hover:bg-purple-900/20 p-1.5 md:p-2 touch-manipulation"
                title="Очистить историю Арт-цеха"
                data-testid="button-clear-design-chat"
              >
                <Trash2 className="h-3 w-3" />
              </Button>
            </div>
            <div className="flex items-center gap-0.5">
              <Button
                type="button"
                variant={currentChatType === "wholesale" ? "default" : "ghost"}
                size="sm"
                onClick={() => setCurrentChatType("wholesale")}
                className={`flex items-center gap-1 md:gap-2 transition-colors touch-manipulation px-2 md:px-3 text-xs md:text-sm ${
                  currentChatType === "wholesale" 
                    ? 'bg-orange-500/20 text-orange-300 border border-orange-500/50' 
                    : 'text-orange-400 hover:text-orange-300 hover:bg-orange-900/20'
                }`}
                data-testid="button-wholesale-chat"
              >
                <Package className="h-4 w-4" />
                <span>{isMobile ? 'Опт' : 'Оптовый отдел'}</span>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => clearChatHistory("wholesale")}
                className="text-orange-500 hover:text-orange-400 hover:bg-orange-900/20 p-1.5 md:p-2 touch-manipulation"
                title="Очистить историю оптового отдела"
                data-testid="button-clear-wholesale-chat"
              >
                <Trash2 className="h-3 w-3" />
              </Button>
            </div>
          </div>
        </div>

        {/* Connection Status */}
        {!isConnected && (
          <div className="bg-red-900/20 border-b border-red-500/30 px-4 py-2">
            <p className="text-sm text-red-400" data-testid="text-connection-status">
              Восстановление нейронных связей...
            </p>
          </div>
        )}

        {/* Chat Content Area with Fixed Input Panel */}
        <div className={`flex-1 min-h-0 flex cyberpunk-grid ${isHologramVisible ? 'justify-center' : ''}`}>
          {/* Messages and Input - Fixed Layout */}
          <div className="flex-1 min-h-0 relative transition-all duration-300 flex flex-col">
            {/* Messages Panel - scrollable area */}
            <MessageList 
              messages={messages} 
              currentUser={currentUser} 
              users={users}
              chatType={currentChatType}
              isLoading={isLoading}
              userId={selectedTargetUserId}
              isAiStreaming={isAiStreaming}
              messageAudioUrls={messageAudioUrls}
              ttsChunks={ttsChunks}
              streamingTtsEnabled={streamingTtsEnabled}
              isHologramVisible={isHologramVisible}
            />

            {/* Message Input Panel - Fixed at bottom */}
            <div className="flex-shrink-0">
              <MessageInput 
                onSendMessage={(content, userId, aiActive, attachments, isDeepResearch) => 
                  sendMessage(content, userId, aiActive, attachments, isDeepResearch, streamingTtsEnabled)
                }
                currentUser={currentUser} 
                isAiActive={isAiActive}
                currentChatType={currentChatType}
                voiceInputEnabled={voiceInputEnabled}
                externalMessage={inputMessage}
                onMessageChange={setInputMessage}
              />
            </div>
          </div>

          {/* Голограмма справа от чата */}
          {isHologramVisible && (
            <div className="relative flex-shrink-0">
              <DraggableHologram
                isVisible={true}
                onClose={hideHologram}
                isStreaming={isAiStreaming}
                isListening={isListening}
                chatType={currentChatType}
                hideControls={true}
                positionMode="absolute"
                storageKey="hologram-chat-v6"
                defaultSize={{ width: 320, height: 480 }}
              />
            </div>
          )}
        </div>
        </ResizablePanel>
      </ResizablePanelGroup>
      )}

      {/* Mobile Layout - Simple Flexbox */}
      {isMobile && (
        <div className="flex-1 flex flex-col min-h-0 w-full max-w-full overflow-x-hidden">
          {/* Chat Header */}
          <div className={`holographic border-b border-${colors.primary}/30 p-3 flex-shrink-0 w-full max-w-full overflow-x-hidden`}>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center space-x-2 flex-1 min-w-0">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className={`text-${colors.text} hover:text-${colors.hover} hover:bg-${colors.bg} p-2 touch-manipulation min-w-[44px] min-h-[44px]`}
                  onClick={() => setSidebarOpen(!sidebarOpen)}
                  data-testid="button-toggle-sidebar"
                >
                  <Menu className="h-6 w-6" />
                </Button>
                <h2 className="text-base font-semibold neon-text truncate" data-testid="text-chat-title">
                  BOOOMERANGS AI
                </h2>
                {currentChatType === "general" && (
                  <span className={`hidden sm:inline px-2 py-1 bg-${colors.dark}/50 text-${colors.light} text-xs font-medium rounded-full border border-${colors.primary}/50`} data-testid="text-online-count">
                    {onlineCount} {onlineCount === 1 ? 'активный' : 'активных'}
                  </span>
                )}
                {currentChatType === "private" && (
                  <span className={`hidden sm:inline px-2 py-1 bg-${colors.dark}/50 text-${colors.light} text-xs font-medium rounded-full border border-${colors.primary}/50`} data-testid="text-private-indicator">
                    🤖 Приватный чат
                  </span>
                )}
                {currentChatType === "design" && (
                  <span className={`hidden sm:inline px-2 py-1 bg-${colors.dark}/50 text-${colors.light} text-xs font-medium rounded-full border border-${colors.primary}/50`} data-testid="text-design-indicator">
                    🎨 Арт-цех
                  </span>
                )}
                {currentChatType === "wholesale" && (
                  <span className={`hidden sm:inline px-2 py-1 bg-${colors.dark}/50 text-${colors.light} text-xs font-medium rounded-full border border-${colors.primary}/50`} data-testid="text-wholesale-indicator">
                    📦 Оптовый отдел
                  </span>
                )}
              </div>
              <div className="flex items-center space-x-1">
                <Button 
                  type="button"
                  variant="ghost" 
                  size="sm" 
                  title={isHologramVisible ? "Скрыть голограмму" : "Показать голограмму"} 
                  className={`${isHologramVisible ? 'text-blue-400 bg-blue-900/20' : `text-${colors.text}`} hover:text-blue-300 hover:bg-blue-900/20 p-2 touch-manipulation min-w-[44px] min-h-[44px]`} 
                  onClick={toggleHologram}
                  data-testid="button-toggle-hologram"
                >
                  <Cpu className="h-5 w-5" />
                </Button>

                <Button 
                  type="button"
                  variant="ghost" 
                  size="sm" 
                  title={streamingTtsEnabled ? "Выключить голосовой стриминг" : "Включить голосовой стриминг"} 
                  className={`${streamingTtsEnabled ? 'text-green-400 bg-green-900/20' : `text-${colors.text}`} hover:text-green-300 hover:bg-green-900/20 p-2 touch-manipulation min-w-[44px] min-h-[44px]`} 
                  onClick={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    toggleStreamingTts();
                  }}
                  data-testid="button-toggle-streaming-tts"
                >
                  {streamingTtsEnabled ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
                </Button>

                <Button 
                  type="button"
                  variant="ghost" 
                  size="sm" 
                  title={voiceInputEnabled ? "Выключить голосовой ввод" : "Включить голосовой ввод"} 
                  className={`${voiceInputEnabled ? 'text-blue-400 bg-blue-900/20' : `text-${colors.text}`} hover:text-blue-300 hover:bg-blue-900/20 p-2 touch-manipulation min-w-[44px] min-h-[44px]`} 
                  onClick={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    toggleVoiceInput();
                  }}
                  data-testid="button-toggle-voice-input"
                >
                  {voiceInputEnabled ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
                </Button>
              </div>
            </div>
            
            {/* Chat Type Tabs */}
            <div className="flex flex-nowrap gap-0 md:gap-1 pb-1 w-full overflow-x-auto">
              <div className="flex items-center gap-0">
                <Button
                  type="button"
                  variant={currentChatType === "general" ? "default" : "ghost"}
                  size="sm"
                  onClick={() => setCurrentChatType("general")}
                  className={`flex items-center gap-0 md:gap-2 px-1 md:px-3 py-1 text-[10px] md:text-sm transition-colors touch-manipulation ${
                    currentChatType === "general" 
                      ? 'bg-green-500/20 text-green-300 border border-green-500/50' 
                      : 'text-green-400 hover:text-green-300 hover:bg-green-900/20'
                  }`}
                  data-testid="button-general-chat"
                >
                  <Users className="h-3.5 w-3.5" />
                  <span className="text-[10px]">Общий</span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => clearChatHistory("general")}
                  className="text-green-500 hover:text-green-400 hover:bg-green-900/20 p-0.5 md:p-2 touch-manipulation -ml-1 md:ml-0"
                  title="Очистить историю общего чата"
                  data-testid="button-clear-general-chat"
                >
                  <Trash2 className="h-3 w-3" />
                </Button>
              </div>
              <div className="flex items-center gap-0">
                <Button
                  type="button"
                  variant={currentChatType === "private" ? "default" : "ghost"}
                  size="sm"
                  onClick={() => setCurrentChatType("private")}
                  className={`flex items-center gap-0 md:gap-2 px-1 md:px-3 py-1 text-[10px] md:text-sm transition-colors touch-manipulation ${
                    currentChatType === "private" 
                      ? 'bg-red-500/20 text-red-300 border border-red-500/50' 
                      : 'text-red-400 hover:text-red-300 hover:bg-red-900/20'
                  }`}
                  data-testid="button-private-chat"
                >
                  <Bot className="h-3.5 w-3.5" />
                  <span className="text-[10px]">AI</span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => clearChatHistory("private")}
                  className="text-red-500 hover:text-red-400 hover:bg-red-900/20 p-0.5 md:p-2 touch-manipulation -ml-1 md:ml-0"
                  title="Очистить историю AI чата"
                  data-testid="button-clear-private-chat"
                >
                  <Trash2 className="h-3 w-3" />
                </Button>
              </div>
              <div className="flex items-center gap-0">
                <Button
                  type="button"
                  variant={currentChatType === "design" ? "default" : "ghost"}
                  size="sm"
                  onClick={() => setCurrentChatType("design")}
                  className={`flex items-center gap-0 md:gap-2 px-1 md:px-3 py-1 text-[10px] md:text-sm transition-colors touch-manipulation ${
                    currentChatType === "design" 
                      ? 'bg-purple-500/20 text-purple-300 border border-purple-500/50' 
                      : 'text-purple-400 hover:text-purple-300 hover:bg-purple-900/20'
                  }`}
                  data-testid="button-design-chat"
                >
                  <Palette className="h-3.5 w-3.5" />
                  <span className="text-[10px]">Арт</span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => clearChatHistory("design")}
                  className="text-purple-500 hover:text-purple-400 hover:bg-purple-900/20 p-0.5 md:p-2 touch-manipulation -ml-1 md:ml-0"
                  title="Очистить історію Арт-цеха"
                  data-testid="button-clear-design-chat"
                >
                  <Trash2 className="h-3 w-3" />
                </Button>
              </div>
              <div className="flex items-center gap-0">
                <Button
                  type="button"
                  variant={currentChatType === "wholesale" ? "default" : "ghost"}
                  size="sm"
                  onClick={() => setCurrentChatType("wholesale")}
                  className={`flex items-center gap-0 md:gap-2 px-1 md:px-3 py-1 text-[10px] md:text-sm transition-colors touch-manipulation ${
                    currentChatType === "wholesale" 
                      ? 'bg-orange-500/20 text-orange-300 border border-orange-500/50' 
                      : 'text-orange-400 hover:text-orange-300 hover:bg-orange-900/20'
                  }`}
                  data-testid="button-wholesale-chat"
                >
                  <Package className="h-3.5 w-3.5" />
                  <span className="text-[10px]">Опт</span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => clearChatHistory("wholesale")}
                  className="text-orange-500 hover:text-orange-400 hover:bg-orange-900/20 p-0.5 md:p-2 touch-manipulation -ml-1 md:ml-0"
                  title="Очистить историю оптового отдела"
                  data-testid="button-clear-wholesale-chat"
                >
                  <Trash2 className="h-3 w-3" />
                </Button>
              </div>
            </div>
          </div>

          {/* Connection Status */}
          {!isConnected && (
            <div className="bg-red-900/20 border-b border-red-500/30 px-4 py-2 flex-shrink-0">
              <p className="text-sm text-red-400" data-testid="text-connection-status">
                Восстановление нейронных связей...
              </p>
            </div>
          )}

          {/* Messages and Input - Fixed Layout */}
          <div className="flex-1 min-h-0 flex flex-col w-full max-w-full overflow-x-hidden">
            {/* Messages Panel - scrollable area */}
            <MessageList 
              messages={messages} 
              currentUser={currentUser} 
              users={users}
              chatType={currentChatType}
              isLoading={isLoading}
              userId={selectedTargetUserId}
              isAiStreaming={isAiStreaming}
              messageAudioUrls={messageAudioUrls}
              ttsChunks={ttsChunks}
              streamingTtsEnabled={streamingTtsEnabled}
              isHologramVisible={isHologramVisible}
            />

            {/* Message Input Panel - Fixed at bottom */}
            <div className="flex-shrink-0 safe-area-inset-bottom">
              <MessageInput 
                onSendMessage={(content, userId, aiActive, attachments, isDeepResearch) => 
                  sendMessage(content, userId, aiActive, attachments, isDeepResearch, streamingTtsEnabled)
                }
                currentUser={currentUser} 
                isAiActive={isAiActive}
                currentChatType={currentChatType}
                voiceInputEnabled={voiceInputEnabled}
                externalMessage={inputMessage}
                onMessageChange={setInputMessage}
              />
            </div>
          </div>

          {/* Голограмма - Fixed overlay for mobile */}
          {isHologramVisible && (
            <DraggableHologram
              isVisible={true}
              onClose={hideHologram}
              isStreaming={isAiStreaming}
              isListening={isListening}
              chatType={currentChatType}
              hideControls={false}
              positionMode="fixed"
              storageKey="hologram-mobile-v1"
              defaultSize={{ width: 280, height: 400 }}
            />
          )}
        </div>
      )}
    </div>
  );
}
