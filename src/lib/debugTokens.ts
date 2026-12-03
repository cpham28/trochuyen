import { GEMINI_LIVE_MODEL, DEFAULT_AI_VOICE } from './config';

/**
 * Sinh mã lệnh cURL để tạo ephemeral token Gemini Live.
 * (Dùng khi phát triển/thử nghiệm backend không cần Cloud Function.)
 */
export function buildTokenCurl(apiKey: string, minutes: number): string {
  return `curl -X POST "https://generativelanguage.googleapis.com/v1beta/auth_tokens" \\
  -H "x-goog-api-key: ${apiKey}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "uses": 1,
    "expireTime": "${new Date(Date.now() + minutes * 60000).toISOString()}",
    "newSessionExpireTime": "${new Date(Date.now() + 60000).toISOString()}",
    "liveConnectConstraints": {
      "model": "models/${GEMINI_LIVE_MODEL}",
      "config": {
        "sessionResumption": {},
        "responseModalities": ["AUDIO"],
        "speechConfig": { "voiceConfig": { "prebuiltVoiceConfig": { "voiceName": "${DEFAULT_AI_VOICE}" } } }
      }
    }
  }'`;
}
