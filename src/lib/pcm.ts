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
