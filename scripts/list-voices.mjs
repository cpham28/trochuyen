/**
 * Liệt kê giọng prebuilt từ Gemini Voice Library, lọc theo ngôn ngữ/giới tính/cao độ.
 *
 * Cách chạy:
 *   node scripts/list-voices.mjs
 *   node scripts/list-voices.mjs --gender female --pitch low
 *   node scripts/list-voices.mjs --json > scripts/voices.vi-VN.json
 *
 * Lấy API key từ `.env` (EXPO_PUBLIC_GEMINI_API_KEY) hoặc biến môi trường
 * GEMINI_API_KEY. Script chỉ dùng ở máy dev, không nhúng key vào app.
 */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const ROOT = path.resolve(import.meta.dirname, '..');

function readEnvFile() {
  const file = path.join(ROOT, '.env');
  if (!fs.existsSync(file)) return {};
  const out = {};
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq < 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const value = trimmed
      .slice(eq + 1)
      .trim()
      .replace(/^(['"])(.*)\1$/, '$2');
    out[key] = value;
  }
  return out;
}

function parseArgs() {
  const args = process.argv.slice(2);
  const opts = {
    language: 'vi-VN',
    gender: [],
    pitch: [],
    type: ['prebuilt'],
    search: '',
    pageSize: 200,
    json: false,
  };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--json') opts.json = true;
    else if (arg === '--language') opts.language = args[++i] ?? opts.language;
    else if (arg === '--gender') opts.gender.push(args[++i]);
    else if (arg === '--pitch') opts.pitch.push(args[++i]);
    else if (arg === '--search') opts.search = args[++i] ?? '';
    else if (arg === '--page-size') opts.pageSize = Number(args[++i]) || opts.pageSize;
  }
  return opts;
}

function apiKey() {
  const env = readEnvFile();
  const key =
    process.env.GEMINI_API_KEY ||
    process.env.EXPO_PUBLIC_GEMINI_API_KEY ||
    env.GEMINI_API_KEY ||
    env.EXPO_PUBLIC_GEMINI_API_KEY;
  if (!key) {
    console.error(
      '❌ Thiếu GEMINI_API_KEY. Thêm EXPO_PUBLIC_GEMINI_API_KEY vào .env hoặc đặt biến môi trường GEMINI_API_KEY.',
    );
    process.exit(1);
  }
  return key;
}

function addMany(url, key, values) {
  for (const value of values) {
    if (value) url.searchParams.append(key, value);
  }
}

const opts = parseArgs();
const url = new URL('https://generativelanguage.googleapis.com/v1beta/voices');
addMany(url, 'language_code', [opts.language]);
addMany(url, 'gender', opts.gender);
addMany(url, 'pitch', opts.pitch);
addMany(url, 'type', opts.type);
if (opts.search) url.searchParams.set('search', opts.search);
url.searchParams.set('page_size', String(opts.pageSize));

const res = await fetch(url, {
  headers: { 'x-goog-api-key': apiKey() },
});

if (!res.ok) {
  const detail = await res.text().catch(() => '');
  console.error(`❌ Gemini voices.list lỗi ${res.status}: ${detail.slice(0, 500)}`);
  process.exit(1);
}

const data = await res.json();
const voices = data.voices ?? [];

const compact = voices.map((v) => ({
  name: v.name ?? v.id ?? '',
  displayName: v.displayName ?? v.display_name ?? '',
  languageCode: v.languageCode ?? v.language_code ?? '',
  gender: v.gender ?? '',
  pitch: v.pitch ?? '',
  persona: v.persona ?? v.description ?? '',
  description: v.description ?? '',
}));

if (opts.json) {
  console.log(JSON.stringify({ total: compact.length, voices: compact }, null, 2));
} else {
  console.log(`Tìm thấy ${compact.length} giọng (${opts.language}):\n`);
  for (const v of compact) {
    console.log(
      [
        v.name,
        v.displayName && `| ${v.displayName}`,
        v.gender && `| ${v.gender}`,
        v.pitch && `| pitch=${v.pitch}`,
        v.persona && `| ${v.persona}`,
      ]
        .filter(Boolean)
        .join(' '),
    );
  }
}
