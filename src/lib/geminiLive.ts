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

const LIVE_WS_URL =
  'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent';

export interface GeminiLiveEvents {
  /** Kết nối & setup hoàn tất, có thể bắt đầu nói. */
  onReady: () => void;
  /** Nhận được 1 chunk audio từ AI (base64 PCM16 24kHz mono). */
  onAudio: (base64: string) => void;
  /** AI đã bị ngắt (user nói đè) — cần ngừng phát audio đang chờ. */
  onInterrupted: () => void;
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
  token: string;
  systemInstruction: string;
  voiceName: string;
  /** Giới hạn thời gian phiên (ms epoch) — token sẽ tự hết hạn. */
  events: GeminiLiveEvents;
}

interface SetupMessage {
  setup: {
    model: string;
    generationConfig: {
      responseModalities: string[];
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: string } } };
    };
    systemInstruction: { parts: { text: string }[] };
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
    const url = `${LIVE_WS_URL}?access_token=${encodeURIComponent(this.opts.token)}`;
    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch (e) {
      this.opts.events.onError('Không thể mở kết nối: ' + String(e));
      return;
    }
    this.ws = ws;
    ws.onopen = () => {
      // Gửi setup ngay khi kết nối mở
      // Model phải khớp với liveConnectConstraints đã khóa trong token (kèm prefix models/)
      const modelId = this.currentModel.startsWith('models/')
        ? this.currentModel
        : `models/${this.currentModel}`;
      const setup: SetupMessage = {
        setup: {
          model: modelId,
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName: this.opts.voiceName } },
            },
          },
          systemInstruction: { parts: [{ text: this.opts.systemInstruction }] },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          contextWindowCompression: { slidingWindow: {} },
        },
      };
      ws.send(JSON.stringify(setup));
    };
    ws.onmessage = (ev: WebSocketMessageEvent) => {
      try {
        this.handleMessage(typeof ev.data === 'string' ? ev.data : '');
      } catch {
        // bỏ qua message lỗi parse
      }
    };
    ws.onerror = () => {
      this.opts.events.onError('Lỗi kết nối tới AI. Vui lòng thử lại.');
    };
    ws.onclose = (ev: CloseEvent) => {
      if (!this.closedByUs) {
        this.opts.events.onClose(ev.reason || 'Kết nối đã đóng');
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
  }

  /** Gửi một chunk mic PCM16 (ArrayBuffer, 16kHz mono). */
  sendAudioChunk(buffer: ArrayBuffer): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.setupDone) return;
    const payload = {
      realtimeInput: {
        audio: {
          data: pcm16BufferToBase64(buffer),
          mimeType: `audio/pcm;rate=${MIC_SAMPLE_RATE}`,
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
