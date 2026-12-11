/**
 * Sinh file audio mẫu cho từng giọng AI (dùng để nghe thử trong VoicePicker).
 *
 * Dùng đúng engine mà cuộc gọi thật dùng — Gemini Live (`BidiGenerateContent`),
 * cùng `voiceName` + `languageCode` trong `src/data/voices.ts` — nên bấm nghe
 * thử là nghe đúng chất giọng của phiên gọi.
 *
 * Cách chạy:
 *   node scripts/gen-voice-samples.mjs            # sinh các giọng còn thiếu
 *   node scripts/gen-voice-samples.mjs --force    # sinh lại tất cả
 *   node scripts/gen-voice-samples.mjs --voice nu-am
 *   node scripts/gen-voice-samples.mjs --format mp3   # mp3 (dùng ffmpeg nếu có, không thì lamejs)
 *
 * Kết quả:
 *   - `assets/voices/<profileId>.wav` (hoặc .mp3)
 *   - `src/data/voiceSamples.generated.ts` — map profile ID → require(asset)
 *
 * Key lấy từ `.env` (EXPO_PUBLIC_GEMINI_API_KEY) hoặc GEMINI_API_KEY.
 * Script chỉ chạy ở máy dev, không nhúng key vào app.
 */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const VOICES_FILE = path.join(ROOT, 'src', 'data', 'voices.ts');
const OUT_DIR = path.join(ROOT, 'assets', 'voices');
const GENERATED_FILE = path.join(ROOT, 'src', 'data', 'voiceSamples.generated.ts');

const WS_BASE =
  'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService';
const DEFAULT_MODEL = 'gemini-4-live';
const LANGUAGE_CODE = 'vi-VN';
const SAMPLE_RATE_FALLBACK = 24000;

/** Câu mẫu đọc đúng nguyên văn để cảm nhận chất giọng (~4-5 giây). */
const DEFAULT_SAMPLE_TEXT =
  'Chào bạn, mình rất vui được trò chuyện cùng bạn. Cứ thoải mái kể mình nghe nhé.';

/** Chỉ dẫn để model đọc lại y nguyên câu mẫu, không tự sáng tác. */
const SAMPLE_INSTRUCTION =
  'Bạn là diễn viên lồng tiếng người Việt. Khi nhận được một câu, hãy đọc lại đúng nguyên văn câu đó ' +
  'bằng giọng tự nhiên, ấm áp, truyền cảm, nhịp chậm rãi vừa phải và ngắt nghỉ tự nhiên. ' +
  'Không chào hỏi, không thêm bớt hay giải thích gì.';

function parseArgs() {
  const args = process.argv.slice(2);
  const opts = { force: false, voice: '', format: 'mp3', text: DEFAULT_SAMPLE_TEXT };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--force') opts.force = true;
    else if (arg === '--voice') opts.voice = args[++i] ?? '';
    else if (arg === '--format') opts.format = (args[++i] ?? 'mp3').toLowerCase();
    else if (arg === '--text') opts.text = args[++i] ?? opts.text;
  }
  if (!['wav', 'mp3'].includes(opts.format)) {
    console.error('❌ --format chỉ hỗ trợ wav | mp3');
    process.exit(1);
  }
  return opts;
}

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

/** Đọc danh sách profile từ voices.ts (không import TS trực tiếp). */
function readVoiceProfiles() {
  const src = fs.readFileSync(VOICES_FILE, 'utf8');
  const profiles = [];
  const block = /geminiVoiceName:\s*'([^']+)'/g;
  let match;
  // Mỗi profile gồm: id, name, gender, geminiVoiceName (theo thứ tự trong file).
  const re =
    /id:\s*'([^']+)',\s*\n\s*name:\s*'([^']+)',\s*\n\s*pitchLabel:\s*'([^']+)',\s*\n\s*gender:\s*'([^']+)',\s*\n\s*pitch:\s*'([^']+)',\s*\n\s*description:\s*'[^']*',\s*\n\s*geminiVoiceName:\s*'([^']+)'/g;
  while ((match = re.exec(src))) {
    profiles.push({
      id: match[1],
      name: match[2],
      gender: match[4],
      geminiVoiceName: match[6],
    });
  }
  // Nếu regex chặt thất bại (file bị format lại), fallback lấy id + voiceName.
  if (profiles.length === 0) {
    const ids = [...src.matchAll(/id:\s*'([^']+)'/g)].map((m) => m[1]);
    const names = [...src.matchAll(/geminiVoiceName:\s*'([^']+)'/g)].map((m) => m[1]);
    for (let i = 0; i < ids.length && i < names.length; i++) {
      profiles.push({ id: ids[i], name: ids[i], gender: '', geminiVoiceName: names[i] });
    }
  }
  if (profiles.length === 0) {
    console.error('❌ Không đọc được VOICE_PROFILES từ src/data/voices.ts');
    process.exit(1);
  }
  return profiles;
}

/** Giãn khoảng lặng 20ms để cắt bớt im lặng đầu/cuối cho gọn. */
function trimSilence(pcm, sampleRate, threshold = 300) {
  const quiet = Math.round((sampleRate * 20) / 1000);
  let start = 0;
  while (start < pcm.length && Math.abs(pcm[start]) < threshold) start++;
  let end = pcm.length - 1;
  while (end > start && Math.abs(pcm[end]) < threshold) end--;
  if (end <= start) return pcm;
  start = Math.max(0, start - quiet);
  end = Math.min(pcm.length - 1, end + quiet);
  return pcm.subarray(start, end + 1);
}

function writeWav(file, pcm, sampleRate) {
  const dataSize = pcm.length * 2;
  const buffer = Buffer.alloc(44 + dataSize);
  buffer.write('RIFF', 0, 'ascii');
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8, 'ascii');
  buffer.write('fmt ', 12, 'ascii');
  buffer.writeUInt32LE(16, 16); // PCM chunk size
  buffer.writeUInt16LE(1, 20); // audioFormat = PCM
  buffer.writeUInt16LE(1, 22); // mono
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28); // byteRate
  buffer.writeUInt16LE(2, 32); // blockAlign
  buffer.writeUInt16LE(16, 34); // bitsPerSample
  buffer.write('data', 36, 'ascii');
  buffer.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < pcm.length; i++) buffer.writeInt16LE(pcm[i], 44 + i * 2);
  fs.writeFileSync(file, buffer);
}

function hasFfmpeg() {
  const res = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' });
  return res.status === 0;
}

/** Nén PCM16 mono sang MP3 bằng lamejs (không cần ffmpeg). */
async function encodeMp3(file, pcm, sampleRate) {
  const mod = await import('@breezystack/lamejs');
  const { Mp3Encoder } = mod.default ?? mod;
  const encoder = new Mp3Encoder(1, sampleRate, 64);
  const parts = [];
  const blockSize = 1152;
  for (let i = 0; i < pcm.length; i += blockSize) {
    const chunk = encoder.encodeBuffer(pcm.subarray(i, i + blockSize));
    if (chunk.length) parts.push(Buffer.from(chunk));
  }
  const tail = encoder.flush();
  if (tail.length) parts.push(Buffer.from(tail));
  fs.writeFileSync(file, Buffer.concat(parts));
}

/** Mở WebSocket: ưu tiên WebSocket toàn cục (Node 22+), fallback gói `ws`. */
async function openWebSocket(url) {
  if (typeof globalThis.WebSocket === 'function') return new globalThis.WebSocket(url);
  try {
    const mod = await import('ws');
    const WS = mod.default ?? mod.WebSocket;
    return new WS(url);
  } catch {
    throw new Error(
      'Node < 22 không có WebSocket toàn cục. Nâng lên Node 22+ hoặc cài `npm i -D ws`.',
    );
  }
}

/** Đọc PCM từ Gemini Live cho 1 giọng, trả về { pcm: Int16Array, sampleRate }. */
async function synthesizeSample({ voiceName, model, key, text }) {
  const url = `${WS_BASE}.BidiGenerateContent?key=${encodeURIComponent(key)}`;
  const ws = await openWebSocket(url);
  ws.binaryType = 'arraybuffer';

  return new Promise((resolve, reject) => {
    const chunks = [];
    let sampleRate = SAMPLE_RATE_FALLBACK;
    let setupDone = false;
    let finished = false;

    const timeout = setTimeout(() => fail(new Error('quá thời gian chờ (30s)')), 30_000);

    function cleanup() {
      clearTimeout(timeout);
      try {
        ws.close();
      } catch {
        // ignore
      }
    }

    function fail(err) {
      if (finished) return;
      finished = true;
      cleanup();
      reject(err);
    }

    function finish() {
      if (finished) return;
      finished = true;
      cleanup();
      if (chunks.length === 0) {
        reject(new Error('model không trả về audio'));
        return;
      }
      let total = 0;
      for (const c of chunks) total += c.length;
      const pcm = new Int16Array(total);
      let offset = 0;
      for (const c of chunks) {
        pcm.set(c, offset);
        offset += c.length;
      }
      resolve({ pcm: trimSilence(pcm, sampleRate), sampleRate });
    }

    ws.addEventListener('error', () => fail(new Error('lỗi kết nối WebSocket')));
    ws.addEventListener('close', (ev) => {
      if (!finished && chunks.length > 0) finish();
      else if (!finished) fail(new Error(`kết nối đóng (code ${ev.code})`));
    });
    ws.addEventListener('open', () => {
      ws.send(
        JSON.stringify({
          setup: {
            model: model.startsWith('models/') ? model : `models/${model}`,
            generationConfig: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                languageCode: LANGUAGE_CODE,
                voiceConfig: { prebuiltVoiceConfig: { voiceName } },
              },
            },
            systemInstruction: { parts: [{ text: SAMPLE_INSTRUCTION }] },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            contextWindowCompression: { slidingWindow: {} },
          },
        }),
      );
    });
    ws.addEventListener('message', (ev) => {
      const raw = decodeFrame(ev.data);
      if (!raw) return;
      let msg;
      try {
        msg = JSON.parse(raw);
      } catch {
        return;
      }
      if (msg.setupComplete) {
        setupDone = true;
        ws.send(
          JSON.stringify({
            clientContent: {
              turns: [{ role: 'user', parts: [{ text }] }],
              turnComplete: true,
            },
          }),
        );
        return;
      }
      if (!setupDone) return;
      const sc = msg.serverContent;
      if (!sc) return;
      for (const part of sc.modelTurn?.parts ?? []) {
        const inline = part.inlineData ?? part.inline_data;
        if (!inline?.data) continue;
        const mime = inline.mimeType ?? inline.mime_type ?? '';
        const rate = Number(/rate=(\d+)/.exec(mime)?.[1]);
        if (Number.isFinite(rate) && rate > 0) sampleRate = rate;
        chunks.push(toInt16(Buffer.from(inline.data, 'base64')));
      }
      if (sc.turnComplete || sc.generationComplete) finish();
    });
  });
}

function decodeFrame(data) {
  if (typeof data === 'string') return data;
  if (data instanceof ArrayBuffer) return new TextDecoder().decode(new Uint8Array(data));
  if (ArrayBuffer.isView(data)) {
    return new TextDecoder().decode(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
  }
  if (data && typeof data.text === 'function') return null; // Blob, không hỗ trợ ở Node
  return null;
}

function toInt16(buffer) {
  const count = Math.floor(buffer.length / 2);
  const out = new Int16Array(count);
  for (let i = 0; i < count; i++) out[i] = buffer.readInt16LE(i * 2);
  return out;
}

function generateManifest(profiles) {
  const lines = [
    '// AUTO-GENERATED bởi scripts/gen-voice-samples.mjs — KHÔNG sửa tay.',
    '// Chạy lại script khi thêm/đổi giọng để cập nhật file mẫu.',
    '',
    "import type { AudioSource } from 'expo-audio';",
    '',
    'export const VOICE_SAMPLE_SOURCES: Record<string, AudioSource> = {',
  ];
  for (const p of profiles) {
    // Hỗ trợ cả khi các giọng được sinh ở định dạng khác nhau.
    const ext = ['mp3', 'wav'].find((e) => fs.existsSync(path.join(OUT_DIR, `${p.id}.${e}`)));
    if (!ext) continue;
    lines.push(`  '${p.id}': require('../../assets/voices/${p.id}.${ext}'),`);
  }
  lines.push('};', '');
  fs.writeFileSync(GENERATED_FILE, lines.join('\n'));
}

async function main() {
  const opts = parseArgs();
  const key = apiKey();
  const model = process.env.GEMINI_LIVE_MODEL || DEFAULT_MODEL;
  const profiles = readVoiceProfiles().filter((p) => !opts.voice || p.id === opts.voice);
  if (profiles.length === 0) {
    console.error(`❌ Không có giọng nào khớp --voice "${opts.voice}"`);
    process.exit(1);
  }

  const useMp3 = opts.format === 'mp3';
  const ffmpegAvailable = useMp3 && hasFfmpeg();
  fs.mkdirSync(OUT_DIR, { recursive: true });

  console.log(
    `Model: ${model} · format: ${opts.format}` +
      (useMp3 ? ` (${ffmpegAvailable ? 'ffmpeg' : 'lamejs'})` : '') +
      ` · ${profiles.length} giọng\n`,
  );

  for (const p of profiles) {
    const wavFile = path.join(OUT_DIR, `${p.id}.wav`);
    const finalFile = path.join(OUT_DIR, `${p.id}.${opts.format}`);
    if (!opts.force && fs.existsSync(finalFile)) {
      console.log(`⏭  ${p.id} — đã có, bỏ qua (dùng --force để ghi đè)`);
      continue;
    }
    process.stdout.write(`🎙  ${p.id} (${p.geminiVoiceName})… `);
    try {
      const { pcm, sampleRate } = await synthesizeSample({
        voiceName: p.geminiVoiceName,
        model,
        key,
        text: opts.text,
      });
      if (!useMp3) {
        writeWav(finalFile, pcm, sampleRate);
      } else if (ffmpegAvailable) {
        writeWav(wavFile, pcm, sampleRate);
        const res = spawnSync(
          'ffmpeg',
          ['-y', '-loglevel', 'error', '-i', wavFile, '-codec:a', 'libmp3lame', '-q:a', '5', finalFile],
          { stdio: 'inherit' },
        );
        if (res.status !== 0) throw new Error('ffmpeg chuyển MP3 thất bại');
        fs.unlinkSync(wavFile);
      } else {
        await encodeMp3(finalFile, pcm, sampleRate);
      }
      const seconds = (pcm.length / sampleRate).toFixed(1);
      console.log(`✅ ${seconds}s`);
    } catch (err) {
      console.log('❌');
      console.error(`   ${err?.message ?? err}`);
    }
  }

  generateManifest(readVoiceProfiles());
  console.log(`\n📝 Đã cập nhật ${path.relative(ROOT, GENERATED_FILE)}`);
}

main().catch((err) => {
  console.error('❌', err);
  process.exit(1);
});
