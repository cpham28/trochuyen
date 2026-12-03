import { AudioContext, type AudioBuffer, type AudioBufferSourceNode } from 'react-native-audio-api';
import { decodeAiAudioChunk } from './geminiLive';
import { AI_AUDIO_SAMPLE_RATE } from './config';

/**
 * Trình phát audio từ AI — nhận các chunk PCM16 24kHz base64, chuyển thành
 * AudioBuffer và phát liền mạch (scheduled playback) qua Web Audio API.
 *
 * Có thể clear queue ngay khi AI bị interrupt (user nói đè).
 */
export class AiAudioPlayer {
  private ctx: AudioContext | null = null;
  private sources: { source: AudioBufferSourceNode; stopAt: number }[] = [];
  private nextStartTime = 0;
  private onSpeakingChange?: (speaking: boolean) => void;
  private speaking = false;

  constructor(onSpeakingChange?: (speaking: boolean) => void) {
    this.onSpeakingChange = onSpeakingChange;
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      try {
        // Yêu cầu context chạy đúng 24 kHz để khớp PCM Gemini, tránh phải resample.
        this.ctx = new AudioContext({
          sampleRate: AI_AUDIO_SAMPLE_RATE,
          latencyHint: 'interactive',
          // 'voiceCommunication' đưa output vào cùng đường truyền voice với mic
          // để AEC của hệ điều hành lấy được tín hiệu tham chiếu (giọng AI).
          androidOutputProfile: 'voiceCommunication',
        });
      } catch {
        this.ctx = new AudioContext({
          latencyHint: 'interactive',
          androidOutputProfile: 'voiceCommunication',
        });
      }
      this.nextStartTime = this.ctx.currentTime;
    }
    // Android có thể suspend context sau lượt phát trước → phải resume lại
    // mỗi lần phát, không chỉ lúc tạo.
    this.resumeIfNeeded();
    return this.ctx;
  }

  /** Đảm bảo AudioContext đang chạy (Android hay suspend sau một thời gian). */
  private resumeIfNeeded(): void {
    if (this.ctx && this.ctx.state !== 'running') {
      this.ctx.resume().catch((e) => {
        console.warn('[AiAudioPlayer] không resume được AudioContext:', e);
      });
    }
  }

  /** Cho 1 chunk base64 PCM16 → lên lịch phát. */
  enqueue(base64: string): void {
    const ctx = this.ensureContext();
    const floats = decodeAiAudioChunk(base64);
    if (floats.length === 0) return;

    try {
      // Nếu context không chạy được 24 kHz (hardware ép 48 kHz) thì resample.
      const sampleRate = ctx.sampleRate;
      const pcm =
        sampleRate === AI_AUDIO_SAMPLE_RATE
          ? floats
          : resampleLinear(floats, AI_AUDIO_SAMPLE_RATE, sampleRate);

      const buffer: AudioBuffer = ctx.createBuffer(1, pcm.length, sampleRate);
      // Copy sang Float32Array mới để khớp type ArrayBuffer của copyToChannel.
      buffer.copyToChannel(new Float32Array(pcm), 0);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);

      // Lên lịch phát liên tiếp nhau, không chồng lấn
      const now = ctx.currentTime;
      if (this.nextStartTime < now) this.nextStartTime = now + 0.02;
      const dur = buffer.duration;
      source.start(this.nextStartTime);
      const stopAt = this.nextStartTime + dur;
      this.sources.push({ source, stopAt });
      this.nextStartTime = stopAt;

      if (!this.speaking) {
        this.speaking = true;
        this.onSpeakingChange?.(true);
      }
      this.trimFinished(now);
      // Kiểm tra hoàn tất bằng polling (không dùng onended — API native có thể thiếu)
      this.scheduleDoneCheck();
    } catch (e) {
      // Không để lỗi audio làm sập cuộc gọi — log để debug trên dev client.
      console.warn('[AiAudioPlayer] Không phát được chunk audio:', e);
    }
  }

  /** Ngừng phát toàn bộ audio đang chờ (khi user interrupt). */
  clear(): void {
    const now = this.ctx?.currentTime ?? 0;
    for (const s of this.sources) {
      try {
        s.source.stop();
      } catch {
        // đã dừng
      }
    }
    this.sources = [];
    this.nextStartTime = Math.max(this.nextStartTime, now);
    this.speaking = false;
    this.onSpeakingChange?.(false);
  }

  private doneCheckTimer: ReturnType<typeof setInterval> | null = null;

  private scheduleDoneCheck(): void {
    if (this.doneCheckTimer) return;
    this.doneCheckTimer = setInterval(() => {
      const now = this.ctx?.currentTime ?? 0;
      this.trimFinished(now);
      if (this.speaking && this.sources.length === 0 && this.nextStartTime <= now) {
        this.speaking = false;
        this.onSpeakingChange?.(false);
        if (this.doneCheckTimer) clearInterval(this.doneCheckTimer);
        this.doneCheckTimer = null;
      }
    }, 300);
  }

  private trimFinished(now: number): void {
    this.sources = this.sources.filter((s) => s.stopAt > now);
  }

  /** Giải phóng tài nguyên. */
  dispose(): void {
    this.clear();
    if (this.doneCheckTimer) clearInterval(this.doneCheckTimer);
    this.doneCheckTimer = null;
    try {
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
  }
}

/**
 * Resample tuyến tính đơn giản — đủ tốt cho giọng nói PCM 24 kHz → 48 kHz
 * khi thiết bị không cho tạo AudioContext ở 24 kHz.
 */
function resampleLinear(input: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (fromRate === toRate || input.length === 0) return input;
  const ratio = toRate / fromRate;
  const outLength = Math.max(1, Math.round(input.length * ratio));
  const out = new Float32Array(outLength);
  for (let i = 0; i < outLength; i++) {
    const pos = i / ratio;
    const i0 = Math.floor(pos);
    const i1 = Math.min(input.length - 1, i0 + 1);
    const frac = pos - i0;
    out[i] = input[i0] * (1 - frac) + input[i1] * frac;
  }
  return out;
}
