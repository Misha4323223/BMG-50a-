/**
 * Конвертирует PCM16 аудио данные в WAV формат
 * Gemini TTS возвращает PCM16 (24kHz, 16-bit, mono), который нужно конвертировать в WAV
 */

export function convertPCM16ToWAV(pcmBuffer: Buffer, sampleRate: number = 24000, channels: number = 1): Buffer {
  const bitsPerSample = 16;
  const byteRate = sampleRate * channels * (bitsPerSample / 8);
  const blockAlign = channels * (bitsPerSample / 8);
  const dataSize = pcmBuffer.length;
  const fileSize = 36 + dataSize;

  // Создаем WAV заголовок
  const header = Buffer.alloc(44);
  let offset = 0;

  // RIFF header
  header.write('RIFF', offset); offset += 4;
  header.writeUInt32LE(fileSize, offset); offset += 4;
  header.write('WAVE', offset); offset += 4;

  // fmt chunk
  header.write('fmt ', offset); offset += 4;
  header.writeUInt32LE(16, offset); offset += 4; // fmt chunk size
  header.writeUInt16LE(1, offset); offset += 2; // audio format (PCM)
  header.writeUInt16LE(channels, offset); offset += 2; // number of channels
  header.writeUInt32LE(sampleRate, offset); offset += 4; // sample rate
  header.writeUInt32LE(byteRate, offset); offset += 4; // byte rate
  header.writeUInt16LE(blockAlign, offset); offset += 2; // block align
  header.writeUInt16LE(bitsPerSample, offset); offset += 2; // bits per sample

  // data chunk
  header.write('data', offset); offset += 4;
  header.writeUInt32LE(dataSize, offset);

  // Объединяем заголовок и PCM данные
  return Buffer.concat([header, pcmBuffer]);
}

/**
 * Проверяет, является ли буфер PCM16 данными от Gemini TTS
 */
export function isPCM16Data(buffer: Buffer): boolean {
  // PCM16 данные обычно не имеют стандартного заголовка
  // Проверяем размер (должен быть четным для 16-bit данных)
  if (buffer.length % 2 !== 0) return false;
  
  // Дополнительная проверка: PCM данные не должны начинаться с известных аудио заголовков
  const start = buffer.slice(0, 4).toString();
  return !start.includes('RIFF') && !start.includes('ID3') && !start.includes('fLaC');
}