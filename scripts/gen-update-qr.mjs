#!/usr/bin/env node
/**
 * Sinh mã QR "kích hoạt cập nhật" cho app Trò Chuyện.
 *
 * Mã chỉ chứa thông tin nhận diện (app + EAS project id + kênh + runtime + ghi
 * chú) — KHÔNG chứa link tải APK và không có bí mật. App đọc mã rồi tự gọi
 * `expo-updates` để kiểm tra/tải bản mới trên kênh đã nhúng trong bản cài.
 *
 * Cách dùng:
 *   npm run gen:update-qr
 *   npm run gen:update-qr -- --note "Bản 11/12" --channel preview
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  if (i === -1) return fallback;
  const value = process.argv[i + 1];
  return value && !value.startsWith('--') ? value : fallback;
}

const { expo } = JSON.parse(await readFile(path.join(root, 'app.json'), 'utf8'));
const projectId = expo?.extra?.eas?.projectId;
if (!projectId) {
  console.error('❌ Không tìm thấy expo.extra.eas.projectId trong app.json');
  process.exit(1);
}

// Giữ khớp với `UPDATE_QR_APP` trong src/lib/updateQr.ts
const APP_TAG = 'trochuyen';
const channel = arg('channel', 'preview');
const runtime =
  arg('runtime', typeof expo.runtimeVersion === 'string' ? expo.runtimeVersion : undefined) ?? '';
const note = arg('note', '');
const out = path.resolve(root, arg('out', `update-qr-${channel}.png`));

const payload = { v: 1, app: APP_TAG, pid: projectId, ch: channel };
if (runtime) payload.rt = runtime;
if (note) payload.note = note;

const text = JSON.stringify(payload);

await QRCode.toFile(out, text, {
  width: 720,
  margin: 2,
  errorCorrectionLevel: 'M',
  color: { dark: '#0F1114', light: '#FFFFFF' },
});

const terminal = await QRCode.toString(text, { type: 'terminal', small: true });

console.log(terminal);
console.log('Nội dung QR :', text);
console.log('Kênh        :', channel);
console.log('Runtime     :', runtime || '(bỏ trống)');
console.log('Ảnh đã lưu  :', out);
console.log('\nMở màn "Cập nhật ứng dụng" trong app, bấm "Quét mã QR" và quét ảnh trên.');
