import { GoogleGenAI, Modality } from "@google/genai";
import { convertPCM16ToWAV, isPCM16Data } from "./pcm-to-wav";

// DON'T DELETE THIS COMMENT - using Gemini integration
// Инициализация Gemini TTS с правильной библиотекой
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

export interface TTSOptions {
  text: string;
  languageCode?: string;
  prompt?: string;
  voice?: string;
}

/**
 * Генерирует аудио из текста с помощью Gemini TTS API
 */
export async function generateSpeech(options: TTSOptions): Promise<Buffer> {
  const { text, languageCode = "ru-RU", prompt, voice = "Orus" } = options;

  try {
    console.log("🎤 Генерация TTS для текста:", text.substring(0, 50) + "...");

    // Настройка промпта для русского профессионального голоса
    const ttsPrompt = prompt || "Говори профессионально и дружелюбно, как менеджер оптового отдела. Используй деловой тон.";
    
    // Объединяем промпт и текст для TTS
    const fullPrompt = `${ttsPrompt}\n\nСкажи на русском языке: ${text}`;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-preview-tts",
      contents: [{ 
        parts: [{ text: fullPrompt }] 
      }],
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: voice // Можно использовать: Kore, Puck, Charon, Callirhoe, Orus
            }
          }
        }
      }
    });

    // Извлекаем аудио данные из ответа
    const candidate = response.candidates?.[0];
    const audioPart = candidate?.content?.parts?.[0];
    
    if (audioPart?.inlineData?.data) {
      const pcmBuffer = Buffer.from(audioPart.inlineData.data, 'base64');
      console.log("✅ TTS PCM данные получены, размер:", pcmBuffer.length, "байт");
      
      // Конвертируем PCM16 в WAV формат (Gemini TTS возвращает PCM16: 24kHz, 16-bit, mono)
      const wavBuffer = convertPCM16ToWAV(pcmBuffer, 24000, 1);
      console.log("🔄 PCM конвертирован в WAV, новый размер:", wavBuffer.length, "байт");
      
      return wavBuffer;
    } else {
      throw new Error("Нет аудио данных в ответе от Gemini TTS");
    }

  } catch (error) {
    console.error("❌ Ошибка генерации TTS:", error);
    
    // Fallback: пробуем с более простым промптом
    try {
      console.log("🔄 Пробуем упрощенный TTS...");
      
      const fallbackResponse = await ai.models.generateContent({
        model: "gemini-2.5-flash-preview-tts",
        contents: [{ 
          parts: [{ text: `Скажи дружелюбно по-русски: ${text}` }] 
        }],
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: "Puck" // Женский голос как fallback
              }
            }
          }
        }
      });

      const fallbackCandidate = fallbackResponse.candidates?.[0];
      const fallbackAudioPart = fallbackCandidate?.content?.parts?.[0];
      
      if (fallbackAudioPart?.inlineData?.data) {
        const pcmBuffer = Buffer.from(fallbackAudioPart.inlineData.data, 'base64');
        console.log("✅ Fallback TTS PCM данные получены, размер:", pcmBuffer.length, "байт");
        
        // Конвертируем PCM16 в WAV формат для fallback
        const wavBuffer = convertPCM16ToWAV(pcmBuffer, 24000, 1);
        console.log("🔄 Fallback PCM конвертирован в WAV, размер:", wavBuffer.length, "байт");
        
        return wavBuffer;
      }
    } catch (fallbackError) {
      console.error("❌ Fallback TTS тоже не сработал:", fallbackError);
    }
    
    throw new Error(`Не удалось сгенерировать речь: ${error}`);
  }
}

/**
 * Проверяет, поддерживает ли Gemini TTS
 */
export function isTTSAvailable(): boolean {
  return !!process.env.GEMINI_API_KEY;
}

// Алиас для функции generateSpeech для совместимости
export const generateTTS = (text: string, languageCode: string = "ru-RU"): Promise<Buffer> => {
  return generateSpeech({ text, languageCode });
};