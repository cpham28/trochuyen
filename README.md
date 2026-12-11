# 🎧 Trò Chuyện

App mobile tâm sự bằng **giọng nói realtime** — chọn chủ đề (Vui, Buồn, Tình yêu, Gia đình, Tư vấn tình cảm, Sự nghiệp...) rồi:

1. **Gọi AI** (Gemini Live): giọng nói + tính cách AI khác nhau theo chủ đề, có phụ đề (transcript) realtime.
2. **Gặp người hỗ trợ (care agent)** — người thật: hàng chờ chung, VIP chọn agent theo mã `AG-XXXX` hoặc chọn agent đang online, chat text song song trong cuộc gọi.

| Cấp | Khả năng |
| --- | --- |
| **Guest** (không đăng nhập) | Gọi AI tối đa **10 phút/call**, **3 call/ngày** (theo thiết bị, kiểm soát cả client & server). Không gặp agent, không lưu lịch sử. |
| **Member** | Gọi AI không giới hạn, hàng chờ chung gặp agent, lưu lịch sử. |
| **VIP** (admin gán tay) | Hàng chờ ưu tiên, chọn agent theo mã `AG-XXXX`, duyệt agent online, hàng chờ riêng của agent bị bận. |
| **Agent** (admin gán tay) | Dùng chính app: bật/tắt trực tuyến, thấy hàng chờ, nhận cuộc gọi, chat trong cuộc gọi. |

## Kiến trúc

```
┌─────────────────┐   WebSocket (PCM audio)    ┌──────────────────────┐
│  App (Expo RN)  │ ◄────────────────────────► │  Gemini Live API      │
│                 │   ephemeral token (Worker) │  (AI call)            │
│  expo-audio     │                            └──────────────────────┘
│  (mic PCM16)    │   Agora RTC SDK             ┌──────────────────────┐
│  rn-audio-api   │ ◄────────────────────────► │  Agora (human call)   │
│  (loa AI)       │   token (Worker)            └──────────────────────┘
└────────┬────────┘
         │  Auth / Firestore
         ▼
   Firebase (region: asia-southeast1)
   - users / topics / calls/{id}/messages
         │
         │  HTTPS (Firebase ID token)
         ▼
   Cloudflare Worker (worker/)
   - /ai-token · /agora-token · KV đếm lượt guest
```

- **Không có API key nào trong app.** Gemini key và Agora certificate nằm trong Worker secrets; client chỉ nhận ephemeral token.
- **Chưa cấu hình Firebase?** App vẫn chạy ở **chế độ demo** (UI đầy đủ, AI mô phỏng hội thoại) — xem bước 1.

## Yêu cầu

- Node 20+
- Tài khoản [Firebase](https://console.firebase.google.com) (miễn phí)
- (Để gọi thật) API key Gemini (Google AI Studio) + tài khoản Agora (miễn phí 10k phút/tháng)

## 1. Chạy thử ngay (chế độ demo, không cần Firebase)

```bash
npm install
npx expo start
```

Quét QR bằng **Expo Go** → app chạy với chủ đề mặc định, AI mô phỏng hội thoại.
⚠️ Lưu ý: mic thật + Agora cần dev build (bước 7) — Expo Go chỉ đủ thử UI demo.

## 2. Cấu hình Firebase

1. Tạo project tại [console.firebase.google.com](https://console.firebase.google.com) (chọn region Singapore khi hỏi, không bắt buộc).
2. **Authentication** → Sign-in method → bật **Email/Password**.
3. **Firestore Database** → Create database → sản xuất (production mode).
4. Project settings → Your apps → **Web app** (`</>`) → copy object `firebaseConfig`.
5. Dán vào `src/lib/firebaseConfig.ts`:

```ts
export const firebaseConfig = {
  apiKey: '...',
  authDomain: '...',
  projectId: '...',
  storageBucket: '...',
  messagingSenderId: '...',
  appId: '...',
};
```

Chạy lại `npx expo start` — app chuyển sang dùng Firestore (chủ đề load từ `topics`, tự fallback về seed local nếu rỗng).

## 3. Deploy backend token (Cloudflare Worker)

Backend cấp ephemeral token Gemini + Agora token chạy trên **Cloudflare Workers**
(free, không cần thẻ thanh toán). Chi tiết: `worker/README.md`.

```bash
cd worker
npm install
npx wrangler login
npx wrangler kv namespace create GUEST_USAGE   # dán id vào wrangler.toml
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put AGORA_APP_ID
npx wrangler secret put AGORA_APP_CERTIFICATE
npx wrangler deploy
```

Sau khi có URL worker, thêm vào `.env`:

```
EXPO_PUBLIC_AI_BACKEND_URL=https://trochuyen-api.<account>.workers.dev
```

> `functions/` là bản Cloud Functions cũ, chỉ dùng được khi project bật Blaze.
> App tự ưu tiên Worker khi có `EXPO_PUBLIC_AI_BACKEND_URL` (có fallback URL
> công khai trong `src/lib/config.ts` cho bản OTA thiếu biến).

Deploy rules + index (chạy từ thư mục gốc, cần service account key):

```bash
npx firebase-tools deploy --only firestore:rules,firestore:indexes --project talk-4b4b0
```

## 4. Seed chủ đề vào Firestore

```bash
cd functions
# Tạo serviceAccountKey.json: Firebase Console → Project Settings →
# Service accounts → Generate new private key → lưu vào functions/
node seed.js
```

(Script ghi đè các chủ đề bằng `merge: true` — chạy lại bất cứ lúc nào để cập nhật.)

## 4b. Giọng AI theo chủ đề

Mỗi chủ đề có một **nhóm voice profile** (nam/nữ · trầm/ấm/cao) lấy từ
[Gemini Extended Voice Library](https://ai.google.dev/gemini-api/docs/live-api/capabilities#change-voice-and-language),
lọc riêng `vi-VN`:

| Chủ đề | Giọng mặc định | Voice ID |
| --- | --- | --- |
| Vui vẻ | Nữ cao, tươi | `vi-vn-assistant-8` |
| Buồn | Nữ trầm, dịu | `vi-vn-csagent-6` |
| Tình yêu | Nữ ấm, thân mật | `vi-vn-assistant-2` |
| Gia đình | Nam trầm, ấm | `vi-vn-assistant-5` |
| Tư vấn tình cảm | Nữ ấm, điềm tĩnh | `vi-vn-advisor-3` |
| Sự nghiệp | Nam trầm, chắc | `vi-vn-advisor-2` |
| Học tập | Nam trẻ, thân thiện | `vi-vn-tutor-4` |
| Sức khỏe | Nữ ấm, nhẹ nhàng | `vi-vn-assistant-2` |

- Danh sách profile + mapping: `src/data/voices.ts`; seed: `src/data/topics.seed.json` (`voiceProfileId`).
- Ở chế độ **tự động**, mỗi phiên gọi chọn ngẫu nhiên một giọng trong
  `VOICE_POOL_BY_TOPIC` (có cả nam lẫn nữ, tránh lặp lại giọng vừa dùng);
  giọng mặc định trong bảng trên là fallback.
- Người dùng có thể chọn tay ở thẻ **Giọng AI** ngoài trang chủ; lựa chọn lưu AsyncStorage
  theo `uid`/`deviceId` (`src/lib/voicePreference.ts`). Chọn tay thì giữ cố định, không random.
- Lời chào mở đầu được chọn ngẫu nhiên trong bộ câu của từng chủ đề
  (`src/data/greetings.ts`), tránh lặp liền kề; giọng đọc là giọng đã chọn cho phiên đó.
- Làm mới catalog giọng khi Gemini đổi tên:

```bash
node scripts/list-voices.mjs                    # xem nhanh
node scripts/list-voices.mjs --json > scripts/voices.vi-VN.json
```

Sau khi sửa `src/data/voices.ts` hoặc seed, chạy lại `functions/seed.js` để đồng bộ Firestore.

### Nghe thử giọng trước khi chọn

Thẻ **Giọng AI** có nút ▶ cho từng giọng để nghe câu mẫu tiếng Việt trước khi chọn.
File mẫu bundle sẵn trong `assets/voices/` nên phát offline, không tốn token và
được sinh bằng **đúng Gemini Live** (`voiceName` + `languageCode vi-VN`) để khớp
chất giọng của cuộc gọi thật:

```bash
npm run gen:voice-samples                          # sinh các giọng còn thiếu (MP3)
npm run gen:voice-samples -- --force               # sinh lại tất cả
npm run gen:voice-samples -- --format wav          # xuất WAV thay vì MP3
```

Script tự ghi `src/data/voiceSamples.generated.ts` (map giọng → asset). Khi thêm
hoặc đổi giọng trong `src/data/voices.ts`, chạy lại script để có mẫu mới.


## 5. Tạo Agent / VIP / Admin (bằng tay, phase 1)

1. Trong app: đăng ký tài khoản email/password bình thường.
2. **Firebase Console → Firestore → `users/{uid}`**:
   - Agent: `role = "agent"`, `agentCode = "AG-2048"` (mã tự chọn, duy nhất)
   - VIP: `vip = true`
   - Admin: `role = "admin"` (được sửa topics qua Console; thường không cần)

Agent login bằng chính app — tab **Console** xuất hiện thay vì tab Lịch sử.

## 7. Build app thật (mic + Agora cần native module)

`react-native-agora` và `react-native-audio-api` chứa native code → **không chạy được trong Expo Go**:

```bash
# Dev build local (cần Xcode / Android Studio)
npx expo run:ios
npx expo run:android

# Hoặc EAS build (không cần máy Mac/PC build)
npx eas-cli@latest build --profile development --platform android
```

## 8. Cập nhật app qua OTA + mã QR

Bản cài **preview/production** nhúng `expo-updates` + `channel` + `runtimeVersion`
(ví dụ `"1.0.1"`) sẽ tự kiểm tra bản mới mỗi lần mở. Thay đổi **JS/asset** được
đẩy lên bằng một lệnh, không cần build lại APK:

```bash
npx eas-cli@latest update --channel preview --environment preview --platform android
```

> ⚠️ `eas update` **không** đọc `env` trong `eas.json` (chỉ `eas build` đọc) và
> không tự nạp `.env`. Phải khai báo biến trên EAS Environment:
>
> ```bash
> npx eas-cli@latest env:create --environment preview \
>   --name EXPO_PUBLIC_AI_BACKEND_URL \
>   --value "https://trochuyen-api.trochuyen-api.workers.dev" \
>   --visibility plaintext --type string
> ```
>
> Thiếu biến này thì bản OTA mất backend, app rơi về Cloud Functions (chưa
> deploy) và báo *"Không lấy được token AI"*. `src/lib/config.ts` có fallback
> URL Worker công khai để chống lỗi này, nhưng vẫn nên khai báo biến cho rõ.
> Tuyệt đối **không** đưa `EXPO_PUBLIC_GEMINI_API_KEY` vào EAS/bundle phát hành.

Trong app, **Trang cá nhân → 📲 Cập nhật ứng dụng** (`src/app/update.tsx`) hiển
thị phiên bản/runtime/kênh/nguồn đang chạy và cho phép:

- **Kiểm tra cập nhật** — gọi `checkForUpdateAsync()` → `fetchUpdateAsync()`.
- **Quét mã QR để cập nhật** — quét mã do script sinh ra để kích hoạt kiểm tra ngay.
  Mã chỉ chứa `{ v, app, pid, ch, rt, note }`, không có link tải và không có bí mật.

Sinh mã QR cho kênh `preview` (in ra terminal + lưu ảnh `update-qr-preview.png`):

```bash
npm run gen:update-qr
npm run gen:update-qr -- --note "Bản 11/12" --channel preview --runtime 1.0.1
```

App từ chối mã của project/kênh khác. Nếu mã có `rt` lệch `runtimeVersion` đang
cài, app báo **cần cài APK mới** thay vì tải OTA sai phiên bản.

**Giới hạn:** OTA chỉ đổi JS/asset. Khi thêm/sửa native (module, quyền, plugin,
config plugin), phải build APK mới và cài lại; sau đó tăng `runtimeVersion`
(vd. `1.0.2`) để các bản cũ không nhận nhầm update. Dev client/Expo Go không dùng
được Updates API.

## Cấu trúc chính

```
src/
  app/                    # Expo Router — mỗi file là 1 màn hình
    (tabs)/               # index (chủ đề) · history · profile · agent-console
    call/[topicId].tsx     # cuộc gọi AI (transcript, mute, giới hạn guest)
    choose-agent.tsx       # chọn agent (VIP: mã AG-XXXX / danh sách online)
    update.tsx             # cập nhật OTA + quét mã QR
    agent-wait/[callId].tsx# hàng chờ
    agent-call/[callId].tsx# cuộc gọi người thật + chat text song song
    auth/                 # login / register
  hooks/
    useAiCall.ts          # vòng đời cuộc gọi AI: token → WS → mic/loa → transcript
    useAgoraCall.ts        # Agora RTC join/leave/mute/speaker
    useMicStream.ts        # mic PCM16 16kHz mono (expo-audio useAudioStream)
    useAgentHeartbeat.tsx  # giữ lastSeen agent online (mount ở root layout)
    useAppData.tsx         # context: user (tier), topics, deviceId
  lib/
    geminiLive.ts          # WebSocket Gemini Live (bidi generate content)
    aiBackend.ts           # gọi Worker: /ai-token, /agora-token (kèm Firebase ID token)
    aiAudioPlayer.ts       # phát PCM AI bằng react-native-audio-api (Web Audio API)
    callsService.ts        # vòng đời call: hàng chờ, nhận call, chat messages
    agentsService.ts       # agent online/busy/offline, setAgentOnline, mã AG-XXXX
    guestSession.ts        # deviceId + đếm lượt guest phía client
    config.ts              # hằng số: giới hạn guest, timeout hàng chờ...
  data/topics.seed.json    # seed chủ đề — dùng chung cho app fallback + seed.js
worker/                    # Cloudflare Worker: /ai-token, /agora-token, KV guest quota
functions/                 # (legacy) Cloud Functions — chỉ dùng khi project có Blaze
firestore.rules            # security rules 4 cấp
```

## Luồng an toàn quan trọng

- **Token Gemini/Agora** chỉ do Worker cấp; Worker xác thực Firebase ID token và kiểm tra tham gia cuộc gọi (qua Firestore rules) trước khi cấp token Agora.
- **Giới hạn guest** được đếm **phía server** trong Cloudflare KV (3 lượt/ngày/thiết bị) — client chỉ đếm thêm để hiện thị sớm. Guest xoá app data sẽ được deviceId mới (giới hạn best-effort phase 1).
- **VIP/role** chỉ admin đổi được (firestore.rules chặn `hasOnly([...])` key an toàn).
- Worker đọc Firestore bằng chính ID token của user — không dùng quyền admin, nên rules vẫn là hàng rào cuối.

## Kiểm tra chất lượng

```bash
npx tsc --noEmit   # typecheck
npx eslint .       # lint
npx expo-doctor    # kiểm tra dependency/config
```

## Lộ trình (phase sau)

- IAP nâng VIP (RevenueCat)
- Đổi Agora → LiveKit/Twilio qua lớp trừu tượng
- Admin UI (duyệt agent, gán VIP) thay Firebase Console
- App Check chống lạm dụng guest
