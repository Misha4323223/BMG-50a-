import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Mic, Square, Loader2 } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";

interface VoiceRecorderProps {
  onTranscriptionComplete: (text: string) => void;
  disabled?: boolean;
}

// Настройки детекции тишины
const SILENCE_THRESHOLD = 3500; // 3.5 секунды тишины → автоотправка
const VOLUME_THRESHOLD = 0.015; // Порог RMS амплитуды, ниже = тишина
const CHECK_INTERVAL = 100; // Проверка каждые 100ms
const INITIAL_DELAY = 1000; // Игнорируем тишину в первые 1000ms после старта записи

export default function VoiceRecorder({ onTranscriptionComplete, disabled }: VoiceRecorderProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [volumeLevel, setVolumeLevel] = useState(0);
  
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const silenceStartRef = useRef<number | null>(null);
  const volumeCheckIntervalRef = useRef<number | null>(null);
  const isStoppingRef = useRef<boolean>(false); // Флаг для предотвращения множественных вызовов stopRecording
  const recordingStartTimeRef = useRef<number | null>(null); // Время начала записи

  // Проверка уровня громкости для детекции тишины (используем RMS во временной области)
  const checkVolume = () => {
    if (!analyserRef.current) return;

    const bufferLength = analyserRef.current.fftSize;
    const dataArray = new Float32Array(bufferLength);
    analyserRef.current.getFloatTimeDomainData(dataArray);

    // Вычисляем RMS (среднеквадратичную амплитуду)
    let sumSquares = 0;
    for (let i = 0; i < bufferLength; i++) {
      sumSquares += dataArray[i] * dataArray[i];
    }
    const rms = Math.sqrt(sumSquares / bufferLength);
    
    setVolumeLevel(rms * 10); // Масштабируем для визуального индикатора

    // Проверяем тишину (только если еще не останавливаем запись)
    if (isStoppingRef.current) return;
    
    // Игнорируем тишину в первые INITIAL_DELAY миллисекунд
    const timeSinceStart = Date.now() - (recordingStartTimeRef.current || 0);
    if (timeSinceStart < INITIAL_DELAY) {
      return; // Еще рано проверять тишину
    }
    
    if (rms < VOLUME_THRESHOLD) {
      // Началась тишина
      if (silenceStartRef.current === null) {
        silenceStartRef.current = Date.now();
        console.log('🔇 Silence detected, starting timer... RMS:', rms.toFixed(4));
      } else {
        // Проверяем длительность тишины
        const silenceDuration = Date.now() - silenceStartRef.current;
        if (silenceDuration >= SILENCE_THRESHOLD && !isStoppingRef.current) {
          console.log(`✅ Silence threshold reached (${silenceDuration}ms), auto-stopping... RMS:`, rms.toFixed(4));
          stopRecording();
        }
      }
    } else {
      // Есть звук, сбрасываем таймер тишины
      if (silenceStartRef.current !== null) {
        console.log('🔊 Sound detected, resetting silence timer. RMS:', rms.toFixed(4));
        silenceStartRef.current = null;
      }
    }
  };

  const startRecording = async () => {
    try {
      console.log('🎤 Requesting microphone access...');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      
      console.log('✅ Microphone access granted');
      
      // Создаём AudioContext для анализа громкости
      const audioContext = new AudioContext();
      const analyser = audioContext.createAnalyser();
      const source = audioContext.createMediaStreamSource(stream);
      
      analyser.fftSize = 2048; // Больше сэмплов для точного RMS
      analyser.smoothingTimeConstant = 0.1; // Быстрая реакция на тишину
      source.connect(analyser);
      
      audioContextRef.current = audioContext;
      analyserRef.current = analyser;
      
      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: 'audio/webm'
      });
      
      mediaRecorderRef.current = mediaRecorder;
      chunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        console.log('🎙️ Recording stopped, processing...');
        
        // Очистка ресурсов
        if (volumeCheckIntervalRef.current) {
          clearInterval(volumeCheckIntervalRef.current);
          volumeCheckIntervalRef.current = null;
        }
        
        if (audioContextRef.current) {
          audioContextRef.current.close();
          audioContextRef.current = null;
        }
        
        if (streamRef.current) {
          streamRef.current.getTracks().forEach(track => track.stop());
          streamRef.current = null;
        }
        
        silenceStartRef.current = null;
        isStoppingRef.current = false; // Сбрасываем флаг после полной остановки
        setVolumeLevel(0);
        
        const audioBlob = new Blob(chunksRef.current, { type: 'audio/webm' });
        await transcribeAudio(audioBlob);
      };

      mediaRecorder.start();
      setIsRecording(true);
      isStoppingRef.current = false; // Сбрасываем флаг при старте записи
      recordingStartTimeRef.current = Date.now(); // Запоминаем время старта
      
      // Запускаем мониторинг громкости
      volumeCheckIntervalRef.current = window.setInterval(checkVolume, CHECK_INTERVAL);
      
      console.log('🔴 Recording started with auto-silence detection (initial delay: 1s)');
    } catch (error) {
      console.error('❌ Error starting recording:', error);
      alert('Не удалось получить доступ к микрофону. Проверьте разрешения браузера.');
    }
  };

  const stopRecording = () => {
    console.log('⏹️ stopRecording called, isStoppingRef:', isStoppingRef.current, 'hasMediaRecorder:', !!mediaRecorderRef.current, 'isRecording:', isRecording);
    
    // Предотвращаем множественные вызовы
    if (isStoppingRef.current || !mediaRecorderRef.current) {
      console.log('❌ stopRecording blocked - already stopping or no mediaRecorder');
      return;
    }
    
    console.log('⏹️ Stopping recording... mediaRecorder.state:', mediaRecorderRef.current.state);
    isStoppingRef.current = true; // Устанавливаем флаг СРАЗУ
    
    // ВАЖНО: Сразу очищаем интервал, чтобы он не мешал
    if (volumeCheckIntervalRef.current) {
      clearInterval(volumeCheckIntervalRef.current);
      volumeCheckIntervalRef.current = null;
      console.log('✅ Interval cleared');
    }
    
    if (mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
      console.log('✅ mediaRecorder.stop() called');
    } else {
      console.log('⚠️ mediaRecorder is not in recording state:', mediaRecorderRef.current.state);
    }
    setIsRecording(false);
  };

  const transcribeAudio = async (audioBlob: Blob) => {
    setIsTranscribing(true);
    
    try {
      console.log('📤 Uploading audio for transcription...');
      console.log('📊 Audio size:', audioBlob.size, 'bytes');
      
      const formData = new FormData();
      formData.append('audio', audioBlob, 'recording.webm');

      const response = await fetch('/api/transcribe-audio', {
        method: 'POST',
        body: formData
      });

      const result = await response.json();

      if (result.success && result.text) {
        console.log('✅ Transcription received:', result.text);
        onTranscriptionComplete(result.text);
      } else {
        console.error('❌ Transcription failed:', result);
        alert('Не удалось распознать речь. Попробуйте ещё раз.');
      }
    } catch (error) {
      console.error('❌ Error transcribing audio:', error);
      alert('Ошибка при распознавании речи. Попробуйте ещё раз.');
    } finally {
      setIsTranscribing(false);
    }
  };

  // Очистка ресурсов при размонтировании компонента
  useEffect(() => {
    return () => {
      if (volumeCheckIntervalRef.current) {
        clearInterval(volumeCheckIntervalRef.current);
      }
      if (audioContextRef.current) {
        audioContextRef.current.close();
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }
    };
  }, []);

  if (isTranscribing) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled
        className="text-blue-400 p-2"
        data-testid="button-transcribing"
      >
        <Loader2 className="h-5 w-5 animate-spin" />
      </Button>
    );
  }

  if (isRecording) {
    return (
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={stopRecording}
          className="text-red-400 hover:text-red-300 bg-red-900/20 hover:bg-red-900/30 p-2 animate-pulse"
          data-testid="button-stop-recording"
          title="Остановить запись (или подождите 3.5 сек тишины)"
        >
          <Square className="h-5 w-5" />
        </Button>
        
        {/* Визуальный индикатор громкости */}
        <div className="flex items-center gap-1">
          {[...Array(5)].map((_, i) => (
            <div
              key={i}
              className={`w-1 h-3 rounded-full transition-all ${
                volumeLevel * 5 > i 
                  ? 'bg-blue-400 opacity-100' 
                  : 'bg-gray-600 opacity-30'
              }`}
              style={{
                height: `${8 + i * 2}px`
              }}
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={startRecording}
      disabled={disabled}
      className="text-blue-400 hover:text-blue-300 hover:bg-blue-900/20 p-2"
      data-testid="button-start-recording"
      title="Начать запись"
    >
      <Mic className="h-5 w-5" />
    </Button>
  );
}
