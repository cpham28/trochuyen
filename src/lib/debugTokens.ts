import { GEMINI_LIVE_MODEL, DEFAULT_AI_VOICE, AI_LANGUAGE_CODE } from './config';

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
    "bidiGenerateContentSetup": {
      "model": "models/${GEMINI_LIVE_MODEL}",
      "sessionResumption": {},
      "generationConfig": {
        "responseModalities": ["AUDIO"],
        "speechConfig": { "languageCode": "${AI_LANGUAGE_CODE}", "voiceConfig": { "prebuiltVoiceConfig": { "voiceName": "${DEFAULT_AI_VOICE}" } } }
      }
    }
  }'`;
}
