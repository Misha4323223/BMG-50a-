import { useEffect, useRef, useState } from "react";

interface SmartTTSPlayerProps {
  messageId: string;
  audioUrl?: string; // URL приходит через WebSocket
  onStart?: () => void;
  onEnd?: () => void;
  showControls?: boolean; // Deprecated - будет всегда false
}

export default function SmartTTSPlayer({ 
  messageId,
  audioUrl,
  onStart,
  onEnd
}: SmartTTSPlayerProps) {
  console.log(`🎵 SmartTTSPlayer auto-play render for ${messageId}:`, { audioUrl });
  const audioRef = useRef<HTMLAudioElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  
  // Статические настройки для автопроигрывания без UI кнопок
  const volume = 0.8; // Фиксированная громкость

  // Конвертируем относительный путь в абсолютный URL
  const absoluteAudioUrl = audioUrl ? (audioUrl.startsWith('http') ? audioUrl : `${window.location.origin}${audioUrl}`) : undefined;

  // Простое автовоспроизведение без сложной логики hologram state
  const playAudio = async () => {
    if (!audioRef.current || !absoluteAudioUrl) {
      console.log("❌ Cannot autoplay: missing audio element or URL", { hasAudioRef: !!audioRef.current, audioUrl, absoluteAudioUrl });
      return false;
    }

    try {
      // Устанавливаем локальное состояние воспроизведения
      setIsPlaying(true);
      
      // Устанавливаем громкость
      audioRef.current.volume = volume;
      
      console.log("🎵 Auto-starting TTS playback for message:", messageId, "URL:", absoluteAudioUrl);
      
      onStart?.();
      await audioRef.current.play();
      console.log("🔊 TTS auto-playback started successfully for message:", messageId);
      
      return true;
      
    } catch (error) {
      console.error("❌ TTS auto-playback failed for message:", messageId);
      console.error("❌ Error details:", error);
      
      setIsPlaying(false);
      onEnd?.();
      return false;
    }
  };

  // Остановка воспроизведения
  const stopAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      setIsPlaying(false);
      onEnd?.();
      console.log("⏸️ TTS playback stopped for message:", messageId);
    }
  };

  // Обработка окончания воспроизведения
  const handleAudioEnd = () => {
    setIsPlaying(false);
    onEnd?.();
    console.log("✅ TTS playback completed for message:", messageId);
  };

  // Обработка ошибки воспроизведения
  const handleAudioError = (event: any) => {
    const audio = event.target;
    console.error("❌ TTS audio error for message:", messageId);
    console.error("❌ Audio error details:", {
      error: audio?.error,
      errorCode: audio?.error?.code,
      errorMessage: audio?.error?.message,
      src: audio?.src,
      readyState: audio?.readyState,
      networkState: audio?.networkState
    });
    
    // Сбрасываем состояние воспроизведения при ошибке
    setIsPlaying(false);
    onEnd?.();
  };

  // Автоматическое воспроизведение при получении аудио
  useEffect(() => {
    if (audioUrl && !isPlaying) {
      // Небольшая задержка для загрузки аудио, затем попытка автовоспроизведения
      const timer = setTimeout(async () => {
        try {
          // Пытаемся воспроизвести автоматически (будет работать после пользовательского взаимодействия)
          await playAudio();
        } catch (error) {
          console.log("🔇 Автовоспроизведение заблокировано браузером (это нормально для первого визита)");
          // Не показываем ошибку пользователю, это нормальное поведение браузера
        }
      }, 500);
      
      return () => clearTimeout(timer);
    }
  }, [audioUrl]);

  // Установка громкости при инициализации
  useEffect(() => {
    if (audioRef.current && absoluteAudioUrl) {
      audioRef.current.volume = volume;
    }
  }, [absoluteAudioUrl]);

  return (
    <div className="flex items-center space-x-2" data-testid={`smart-tts-player-${messageId}`}>
      {absoluteAudioUrl && (
        <audio
          ref={audioRef}
          src={absoluteAudioUrl}
          onEnded={handleAudioEnd}
          onError={handleAudioError}
          preload="metadata"
          style={{ display: 'none' }}
          data-testid={`tts-audio-${messageId}`}
        />
      )}
      
      {/* Индикатор воспроизведения - минимальный UI */}
      {isPlaying && (
        <div className="inline-flex items-center text-xs text-orange-400/70" data-testid={`tts-playing-${messageId}`}>
          <div className="flex space-x-1 mr-2">
            <div className="w-1 h-2 bg-orange-400 animate-pulse"></div>
            <div className="w-1 h-2 bg-orange-400 animate-pulse animation-delay-75"></div>
            <div className="w-1 h-2 bg-orange-400 animate-pulse animation-delay-150"></div>
          </div>
          <span>🔊</span>
        </div>
      )}
    </div>
  );
}