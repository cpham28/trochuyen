/**
 * Base64 encode/decode thuần JS — hoạt động trên Hermes (React Native)
 * nơi không có btoa/atob.
 */

const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const LOOKUP: Record<string, number> = {};
for (let i = 0; i < CHARS.length; i++) LOOKUP[CHARS[i]] = i;

/** Encode Uint8Array/ArrayBuffer thành chuỗi base64. */
export function bytesToBase64(bytes: Uint8Array | ArrayBuffer): string {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let out = '';
  let i = 0;
  for (; i + 2 < u8.length; i += 3) {
    const n = (u8[i] << 16) | (u8[i + 1] << 8) | u8[i + 2];
    out += CHARS[(n >> 18) & 0x3f] + CHARS[(n >> 12) & 0x3f] + CHARS[(n >> 6) & 0x3f] + CHARS[n & 0x3f];
  }
  const remain = u8.length - i;
  if (remain === 1) {
    const n = u8[i] << 16;
    out += CHARS[(n >> 18) & 0x3f] + CHARS[(n >> 12) & 0x3f] + '==';
  } else if (remain === 2) {
    const n = (u8[i] << 16) | (u8[i + 1] << 8);
    out += CHARS[(n >> 18) & 0x3f] + CHARS[(n >> 12) & 0x3f] + CHARS[(n >> 6) & 0x3f] + '=';
  }
  return out;
}

/** Decode chuỗi base64 thành Uint8Array. */
export function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/[^A-Za-z0-9+/]/g, '');
  const len = Math.floor((clean.length * 3) / 4);
  const out = new Uint8Array(len);
  let p = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const c0 = LOOKUP[clean[i]] ?? 0;
    const c1 = LOOKUP[clean[i + 1]] ?? 0;
    const c2 = LOOKUP[clean[i + 2]] ?? 0;
    const c3 = LOOKUP[clean[i + 3]] ?? 0;
    const n = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
    if (p < len) out[p++] = (n >> 16) & 0xff;
    if (p < len) out[p++] = (n >> 8) & 0xff;
    if (p < len) out[p++] = n & 0xff;
  }
  return out;
}
