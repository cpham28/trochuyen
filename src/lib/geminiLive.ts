import { pcm16BufferToBase64, pcm16Base64ToFloat32 } from './pcm';
import { MIC_SAMPLE_RATE, AI_AUDIO_SAMPLE_RATE } from './config';

/**
 * Client WebSocket cho Gemini Live API (BidiGenerateContent).
 *
 * Kiến trúc bảo mật: app KHÔNG giữ API key. App gọi Cloud Function
 * `issueAiToken` để nhận ephemeral token ngắn hạn, sau đó kết nối
 * trực tiếp tới Gemini qua WebSocket bằng token đó.
 *
 * Tài liệu: https://ai.google.dev/api/live
 */

const LIVE_WS_BASE =
  'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService';

/** Endpoint cho ephemeral token (`access_token`) — bắt buộc dùng bản Constrained. */
const LIVE_WS_URL_CONSTRAINED = `${LIVE_WS_BASE}.BidiGenerateContentConstrained`;

/** Endpoint cho API key trực tiếp — CHỈ dùng ở chế độ dev. */
const LIVE_WS_URL_API_KEY = `${LIVE_WS_BASE}.BidiGenerateContent`;

export interface GeminiLiveEvents {
  /** Kết nối & setup hoàn tất, có thể bắt đầu nói. */
  onReady: () => void;
  /** Nhận được 1 chunk audio từ AI (base64 PCM16 24kHz mono). */
  onAudio: (base64: string) => void;
  /** AI đã bị ngắt (user nói đè) — cần ngừng phát audio đang chờ. */
  onInterrupted: () => void;
  /** AI vừa kết thúc một lượt nói (turnComplete / generationComplete). */
  onTurnComplete: () => void;
  /** Transcript audio AI đang nói (hiển thị phụ đề). */
  onOutputTranscript: (text: string) => void;
  /** Transcript user đã nói (lưu lịch sử). */
  onInputTranscript: (text: string) => void;
  /** Lỗi kết nối. */
  onError: (message: string) => void;
  /** Kết nối đóng. */
  onClose: (reason: string) => void;
}

export interface GeminiLiveOptions {
  /** Ephemeral token (production) — lấy từ Cloud Function `issueAiToken`. */
  token: string;
  /** API key trực tiếp — CHỈ dùng ở chế độ dev khi chưa có backend. */
  apiKey?: string;
  systemInstruction: string;
  voiceName: string;
  /** Mã ngôn ngữ cho giọng (vd: vi-VN). */
  languageCode?: string;
  events: GeminiLiveEvents;
}

interface SetupMessage {
  setup: {
    model: string;
    generationConfig: {
      responseModalities: string[];
      speechConfig: {
        languageCode?: string;
        voiceConfig: { prebuiltVoiceConfig: { voiceName: string } };
      };
    };
    systemInstruction: { parts: { text: string }[] };
    realtimeInputConfig: {
      automaticActivityDetection: {
        disabled: boolean;
        prefixPaddingMs: number;
        silenceDurationMs: number;
      };
    };
    inputAudioTranscription: object;
    outputAudioTranscription: object;
    contextWindowCompression: { slidingWindow: object };
  };
}

export class GeminiLiveClient {
  private ws: WebSocket | null = null;
  private opts: GeminiLiveOptions;
  private closedByUs = false;
  private setupDone = false;
  private currentModel: string;

  constructor(opts: GeminiLiveOptions, model: string) {
    this.opts = opts;
    this.currentModel = model;
  }

  /** Mở kết nối tới Gemini Live. */
  connect(): void {
    // Production: ephemeral token qua `access_token` → endpoint Constrained.
    // Dev (không có backend): dùng thẳng API key qua `key` → endpoint thường.
    const url = this.opts.apiKey
      ? `${LIVE_WS_URL_API_KEY}?key=${encodeURIComponent(this.opts.apiKey)}`
      : `${LIVE_WS_URL_CONSTRAINED}?access_token=${encodeURIComponent(this.opts.token)}`;
    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch (e) {
      this.opts.events.onError('Không thể mở kết nối: ' + String(e));
      return;
    }
    this.ws = ws;
    // Gemini Live trả JSON trong frame BINARY, không phải text frame.
    // Phải yêu cầu ArrayBuffer để decode được (mặc định RN trả Blob).
    ws.binaryType = 'arraybuffer';
    ws.onopen = () => {
      // Gửi setup ngay khi kết nối mở
      // Model phải khớp với model đã khóa trong ephemeral token (kèm prefix models/)
      const modelId = this.currentModel.startsWith('models/')
        ? this.currentModel
        : `models/${this.currentModel}`;
      const setup: SetupMessage = {
        setup: {
          model: modelId,
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              ...(this.opts.languageCode ? { languageCode: this.opts.languageCode } : {}),
              voiceConfig: { prebuiltVoiceConfig: { voiceName: this.opts.voiceName } },
            },
          },
          systemInstruction: { parts: [{ text: this.opts.systemInstruction }] },
          // VAD hơi "dễ tính" hơn để không cắt lời khi người dùng ngắt nhịp tự nhiên.
          realtimeInputConfig: {
            automaticActivityDetection: {
              disabled: false,
              prefixPaddingMs: 100,
              silenceDurationMs: 700,
            },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          contextWindowCompression: { slidingWindow: {} },
        },
      };
      ws.send(JSON.stringify(setup));
    };
    ws.onmessage = (ev: WebSocketMessageEvent) => {
      // Payload có thể là string (một số nền tảng) hoặc ArrayBuffer (Gemini thực tế).
      const text = decodeWsMessage(ev.data);
      if (!text) return;
      try {
        this.handleMessage(text);
      } catch {
        // bỏ qua message lỗi parse
      }
    };
    ws.onerror = () => {
      this.opts.events.onError('Lỗi kết nối tới AI. Vui lòng thử lại.');
    };
    ws.onclose = (ev: CloseEvent) => {
      if (!this.closedByUs) {
        if (ev.code !== 1000) {
          console.warn('[GeminiLive] đóng bất thường:', ev.code, ev.reason || '(không có lý do)');
        }
        this.opts.events.onClose(
          ev.reason || `Kết nối đã đóng${ev.code ? ` (code ${ev.code})` : ''}`,
        );
      }
    };
  }

  private handleMessage(raw: string): void {
    if (!raw) return;
    let msg: any;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    // Setup complete
    if (msg.setupComplete) {
      this.setupDone = true;
      this.opts.events.onReady();
      return;
    }
    const sc = msg.serverContent;
    if (!sc) return;
    // Model turn — audio chunks
    if (sc.modelTurn?.parts) {
      for (const part of sc.modelTurn.parts) {
        const inline = part.inlineData ?? part.inline_data;
        if (inline?.data) {
          this.opts.events.onAudio(inline.data);
        }
      }
    }
    if (sc.interrupted) {
      if (__DEV__) console.log('[GeminiLive] bị ngắt lời (interrupted)');
      this.opts.events.onInterrupted();
    }
    const outTr = sc.outputTranscription ?? sc.output_transcription;
    if (outTr?.text) {
      this.opts.events.onOutputTranscript(outTr.text);
    }
    const inTr = sc.inputTranscription ?? sc.input_transcription;
    if (inTr?.text) {
      this.opts.events.onInputTranscript(inTr.text);
    }
    if (sc.turnComplete || sc.generationComplete) {
      if (__DEV__) console.log('[GeminiLive] hết lượt (turnComplete/generationComplete)');
      this.opts.events.onTurnComplete();
    }
  }

  /**
   * Gửi một chunk mic PCM16 (ArrayBuffer) kèm sample rate thực tế của thiết bị.
   * Phải dùng đúng rate native trả về, nếu không Gemini sẽ giải mã sai → giọng méo.
   */
  sendAudioChunk(buffer: ArrayBuffer, sampleRate: number = MIC_SAMPLE_RATE): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.setupDone) return;
    const payload = {
      realtimeInput: {
        audio: {
          data: pcm16BufferToBase64(buffer),
          mimeType: `audio/pcm;rate=${Math.round(sampleRate) || MIC_SAMPLE_RATE}`,
        },
      },
    };
    this.ws.send(JSON.stringify(payload));
  }

  /** Báo hiệu micro đã tắt (flush audio đệm). */
  sendAudioStreamEnd(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.setupDone) return;
    this.ws.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } }));
  }

  /**
   * Gửi một lượt văn bản phía client để "châm" cho model bắt đầu nói
   * (dùng cho việc AI chủ động mở lời hỏi thăm trước).
   */
  sendUserText(text: string): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.setupDone) return;
    this.ws.send(
      JSON.stringify({
        clientContent: {
          turns: [{ role: 'user', parts: [{ text }] }],
          turnComplete: true,
        },
      }),
    );
  }

  /** Đóng kết nối. */
  close(): void {
    this.closedByUs = true;
    try {
      this.ws?.close();
    } catch {
      // ignore
    }
    this.ws = null;
  }

  get isOpen(): boolean {
    return !!this.ws && this.ws.readyState === WebSocket.OPEN && this.setupDone;
  }
}

/** Decode chunk audio AI thành Float32Array cho AudioBuffer. */
export function decodeAiAudioChunk(base64: string): Float32Array {
  return pcm16Base64ToFloat32(base64);
}

/** Sample rate audio AI trả về. */
export const aiAudioSampleRate = AI_AUDIO_SAMPLE_RATE;

/**
 * Chuyển payload WebSocket về string JSON.
 * Gemini Live gửi frame dạng binary (ArrayBuffer/Blob), không phải text frame.
 */
function decodeWsMessage(data: unknown): string {
  if (typeof data === 'string') return data;
  if (data instanceof ArrayBuffer) return utf8Decode(new Uint8Array(data));
  if (ArrayBuffer.isView(data)) {
    const view = data as ArrayBufferView;
    return utf8Decode(new Uint8Array(view.buffer, view.byteOffset, view.byteLength));
  }
  console.warn('[GeminiLive] Bỏ qua frame không hỗ trợ:', typeof data);
  return '';
}

/** Decode UTF-8 thủ công — Hermes không đảm bảo có TextDecoder. */
function utf8Decode(bytes: Uint8Array): string {
  let out = '';
  let i = 0;
  while (i < bytes.length) {
    const b0 = bytes[i++];
    if (b0 < 0x80) {
      out += String.fromCharCode(b0);
    } else if (b0 >= 0xc0 && b0 < 0xe0) {
      const b1 = (bytes[i++] ?? 0) & 0x3f;
      out += String.fromCharCode(((b0 & 0x1f) << 6) | b1);
    } else if (b0 >= 0xe0 && b0 < 0xf0) {
      const b1 = (bytes[i++] ?? 0) & 0x3f;
      const b2 = (bytes[i++] ?? 0) & 0x3f;
      out += String.fromCharCode(((b0 & 0x0f) << 12) | (b1 << 6) | b2);
    } else {
      const b1 = (bytes[i++] ?? 0) & 0x3f;
      const b2 = (bytes[i++] ?? 0) & 0x3f;
      const b3 = (bytes[i++] ?? 0) & 0x3f;
      const cp = (((b0 & 0x07) << 18) | (b1 << 12) | (b2 << 6) | b3) - 0x10000;
      out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
    }
  }
  return out;
}
