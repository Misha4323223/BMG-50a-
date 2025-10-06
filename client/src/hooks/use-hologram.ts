import { useState, useEffect, createContext, useContext } from "react";

interface HologramContextType {
  isVisible: boolean;
  isStreaming: boolean;
  isListening: boolean;
  isSpeaking: boolean;
  // TTS управление
  autoPlayEnabled: boolean;
  streamingTtsEnabled: boolean;
  voiceInputEnabled: boolean;
  currentSpeakingMessageId: string | null;
  volume: number;
  selectedVoice: string;
  showHologram: () => void;
  hideHologram: () => void;
  toggleHologram: () => void;
  setStreamingState: (streaming: boolean) => void;
  setListeningState: (listening: boolean) => void;
  setSpeakingState: (speaking: boolean) => void;
  // TTS методы
  toggleAutoPlay: () => void;
  toggleStreamingTts: () => void;
  toggleVoiceInput: () => void;
  setCurrentSpeakingMessage: (messageId: string | null) => void;
  setVolume: (volume: number) => void;
  setSelectedVoice: (voice: string) => void;
  requestAudioPermission: () => Promise<boolean>;
}

const HologramContext = createContext<HologramContextType | undefined>(undefined);

const HOLOGRAM_STORAGE_KEY = "hologram-visibility";
const TTS_SETTINGS_STORAGE_KEY = "tts-settings";

interface TTSSettings {
  autoPlayEnabled: boolean;
  streamingTtsEnabled: boolean;
  voiceInputEnabled: boolean;
  volume: number;
  selectedVoice: string;
}

export function useHologramState() {
  // Load visibility state from localStorage
  const [isVisible, setIsVisible] = useState(() => {
    try {
      const saved = localStorage.getItem(HOLOGRAM_STORAGE_KEY);
      return saved ? JSON.parse(saved) : false; // По умолчанию скрываем голограмму в чатах
    } catch {
      return false;
    }
  });

  // Load TTS settings from localStorage
  const [ttsSettings, setTtsSettings] = useState<TTSSettings>(() => {
    try {
      const saved = localStorage.getItem(TTS_SETTINGS_STORAGE_KEY);
      return saved ? JSON.parse(saved) : {
        autoPlayEnabled: true,
        streamingTtsEnabled: true,
        voiceInputEnabled: false,
        volume: 0.8,
        selectedVoice: "Orus"
      };
    } catch {
      return {
        autoPlayEnabled: true,
        streamingTtsEnabled: true,
        voiceInputEnabled: false,
        volume: 0.8,
        selectedVoice: "Orus"
      };
    }
  });

  const [isStreaming, setIsStreaming] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [currentSpeakingMessageId, setCurrentSpeakingMessageId] = useState<string | null>(null);

  // Save visibility state to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(HOLOGRAM_STORAGE_KEY, JSON.stringify(isVisible));
    } catch (error) {
      console.error("Failed to save hologram visibility:", error);
    }
  }, [isVisible]);

  // Save TTS settings to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(TTS_SETTINGS_STORAGE_KEY, JSON.stringify(ttsSettings));
    } catch (error) {
      console.error("Failed to save TTS settings:", error);
    }
  }, [ttsSettings]);

  const showHologram = () => setIsVisible(true);
  const hideHologram = () => setIsVisible(false);
  const toggleHologram = () => setIsVisible(!isVisible);
  const setStreamingState = (streaming: boolean) => setIsStreaming(streaming);
  const setListeningState = (listening: boolean) => setIsListening(listening);

  // TTS methods
  const toggleAutoPlay = () => {
    setTtsSettings(prev => ({ ...prev, autoPlayEnabled: !prev.autoPlayEnabled }));
  };

  const toggleStreamingTts = () => {
    setTtsSettings(prev => ({ ...prev, streamingTtsEnabled: !prev.streamingTtsEnabled }));
  };

  const toggleVoiceInput = () => {
    setTtsSettings(prev => ({ ...prev, voiceInputEnabled: !prev.voiceInputEnabled }));
  };

  const setCurrentSpeakingMessage = (messageId: string | null) => {
    setCurrentSpeakingMessageId(messageId);
    // Если начинаем говорить, включаем состояние стриминга для голограммы
    setIsStreaming(messageId !== null);
  };

  const setVolume = (volume: number) => {
    setTtsSettings(prev => ({ ...prev, volume: Math.max(0, Math.min(1, volume)) }));
  };

  const setSelectedVoice = (voice: string) => {
    setTtsSettings(prev => ({ ...prev, selectedVoice: voice }));
  };

  const setSpeakingState = (speaking: boolean) => {
    if (!speaking) {
      setCurrentSpeakingMessageId(null);
    }
    setIsStreaming(speaking);
  };

  const requestAudioPermission = async (): Promise<boolean> => {
    try {
      // Пробуем создать пустой audio элемент и запустить его
      const audio = new Audio();
      audio.muted = true;
      await audio.play();
      console.log("✅ Audio permission granted");
      return true;
    } catch (error) {
      console.log("❌ Audio permission denied or blocked:", error);
      return false;
    }
  };

  return {
    isVisible,
    isStreaming,
    isListening,
    isSpeaking: currentSpeakingMessageId !== null,
    // TTS properties
    autoPlayEnabled: ttsSettings.autoPlayEnabled,
    streamingTtsEnabled: ttsSettings.streamingTtsEnabled,
    voiceInputEnabled: ttsSettings.voiceInputEnabled,
    currentSpeakingMessageId,
    volume: ttsSettings.volume,
    selectedVoice: ttsSettings.selectedVoice,
    showHologram,
    hideHologram,
    toggleHologram,
    setStreamingState,
    setListeningState,
    setSpeakingState,
    // TTS methods
    toggleAutoPlay,
    toggleStreamingTts,
    toggleVoiceInput,
    setCurrentSpeakingMessage,
    setVolume,
    setSelectedVoice,
    requestAudioPermission
  };
}

export const HologramProvider = HologramContext.Provider;

export function useHologram() {
  const context = useContext(HologramContext);
  if (context === undefined) {
    throw new Error("useHologram must be used within a HologramProvider");
  }
  return context;
}