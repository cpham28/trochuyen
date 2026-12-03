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
      this.ctx = new AudioContext({ latencyHint: 'interactive' });
      this.nextStartTime = this.ctx.currentTime;
    }
    return this.ctx;
  }

  /** Cho 1 chunk base64 PCM16 → lên lịch phát. */
  enqueue(base64: string): void {
    const ctx = this.ensureContext();
    const floats = decodeAiAudioChunk(base64);
    if (floats.length === 0) return;
    const buffer: AudioBuffer = ctx.createBuffer(1, floats.length, AI_AUDIO_SAMPLE_RATE);
    buffer.copyToChannel(new Float32Array(floats), 0);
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
