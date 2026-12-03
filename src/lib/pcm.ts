import { base64ToBytes, bytesToBase64 } from './base64';

/**
 * Chuyển đổi PCM audio giữa các định dạng mà Gemini Live API và
 * Web Audio API (react-native-audio-api) sử dụng.
 */

/** PCM Int16 (base64) → Float32Array (giá trị -1..1, dùng cho AudioBuffer). */
export function pcm16Base64ToFloat32(b64: string): Float32Array {
  const bytes = base64ToBytes(b64);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = Math.floor(bytes.byteLength / 2);
  const out = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    out[i] = view.getInt16(i * 2, true) / 32768;
  }
  return out;
}

/** ArrayBuffer PCM Int16 little-endian → chuỗi base64 (gửi lên Gemini). */
export function pcm16BufferToBase64(buffer: ArrayBuffer): string {
  return bytesToBase64(new Uint8Array(buffer));
}

/** Float32Array → PCM Int16 ArrayBuffer (nếu cần ghi file WAV). */
export function float32ToPcm16Buffer(input: Float32Array): ArrayBuffer {
  const out = new ArrayBuffer(input.length * 2);
  const view = new DataView(out);
  for (let i = 0; i < input.length; i++) {
    const s = Math.max(-1, Math.min(1, input[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return out;
}

/**
 * Resample PCM16 little-endian giữa hai sample rate.
 * - Hạ tần số (48k → 16k): lấy trung bình theo cửa sổ để hạn chế aliasing.
 * - Tăng tần số: nội suy tuyến tính.
 *
 * Gemini Live chỉ nhận input `audio/pcm;rate=16000`, nên mic phải về 16 kHz.
 */
export function resamplePcm16(
  buffer: ArrayBuffer,
  fromRate: number,
  toRate: number,
): ArrayBuffer {
  if (fromRate === toRate || buffer.byteLength < 4) return buffer;
  const view = new DataView(buffer);
  const inCount = Math.floor(buffer.byteLength / 2);
  const outCount = Math.max(1, Math.round((inCount * toRate) / fromRate));
  const out = new Float32Array(outCount);

  if (toRate < fromRate) {
    // Downsample: trung bình các sample nằm trong cửa sổ tương ứng.
    const step = fromRate / toRate;
    for (let i = 0; i < outCount; i++) {
      const start = Math.min(inCount - 1, Math.floor(i * step));
      const end = Math.min(inCount, Math.max(start + 1, Math.floor((i + 1) * step)));
      let sum = 0;
      for (let j = start; j < end; j++) sum += view.getInt16(j * 2, true) / 32768;
      out[i] = sum / (end - start);
    }
  } else {
    const ratio = toRate / fromRate;
    for (let i = 0; i < outCount; i++) {
      const pos = i / ratio;
      const i0 = Math.min(inCount - 1, Math.floor(pos));
      const i1 = Math.min(inCount - 1, i0 + 1);
      const frac = pos - i0;
      const s0 = view.getInt16(i0 * 2, true) / 32768;
      const s1 = view.getInt16(i1 * 2, true) / 32768;
      out[i] = s0 * (1 - frac) + s1 * frac;
    }
  }
  return float32ToPcm16Buffer(out);
}
