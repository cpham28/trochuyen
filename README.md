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
│                 │   ephemeral token (CF)      │  (AI call)            │
│  expo-audio     │                            └──────────────────────┘
│  (mic PCM16)    │   Agora RTC SDK             ┌──────────────────────┐
│  rn-audio-api   │ ◄────────────────────────► │  Agora (human call)   │
│  (loa AI)       │   token (CF)                └──────────────────────┘
└────────┬────────┘
         │  Auth / Firestore / Callable Functions
         ▼
   Firebase (region: asia-southeast1)
   - users / topics / calls/{id}/messages / guestUsage
   - issueAiToken, issueAgoraToken, agentHeartbeat, cleanupStaleCalls
```

- **Không có API key nào trong app.** Gemini key và Agora certificate nằm trong Cloud Functions secrets; client chỉ nhận ephemeral token.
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

## 3. Deploy Cloud Functions

```bash
cd functions
npm install
```

Cần [Firebase CLI](https://firebase.google.com/docs/cli) đã login: `npx firebase-tools login`.

Thiết lập secrets lần đầu (chỉ cần cái bạn dùng; không dùng Agora thì bỏ qua 2 secret sau):

```bash
npx firebase-tools functions:secrets:set GEMINI_API_KEY        # AIza... (Google AI Studio)
npx firebase-tools functions:secrets:set AGORA_APP_ID          # từ Agora Console
npx firebase-tools functions:secrets:set AGORA_APP_CERTIFICATE # từ Agora Console → Project Info
```

Deploy functions (region `asia-southeast1` đã set trong code):

```bash
npx firebase-tools deploy --only functions
```

Deploy rules + index (chạy từ thư mục gốc):

```bash
cd ..
npx firebase-tools deploy --only firestore:rules,firestore:indexes
```

## 4. Seed chủ đề vào Firestore

```bash
cd functions
# Tạo serviceAccountKey.json: Firebase Console → Project Settings →
# Service accounts → Generate new private key → lưu vào functions/
node seed.js
```

(Script ghi đè các chủ đề bằng `merge: true` — chạy lại bất cứ lúc nào để cập nhật.)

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

## Cấu trúc chính

```
src/
  app/                    # Expo Router — mỗi file là 1 màn hình
    (tabs)/               # index (chủ đề) · history · profile · agent-console
    call/[topicId].tsx     # cuộc gọi AI (transcript, mute, giới hạn guest)
    choose-agent.tsx       # chọn agent (VIP: mã AG-XXXX / danh sách online)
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
    aiAudioPlayer.ts       # phát PCM AI bằng react-native-audio-api (Web Audio API)
    callsService.ts        # vòng đời call: hàng chờ, nhận call, chat messages
    agentsService.ts       # agent online/busy/offline, setAgentOnline, mã AG-XXXX
    guestSession.ts        # deviceId + đếm lượt guest phía client
    config.ts              # hằng số: giới hạn guest, timeout hàng chờ...
  data/topics.seed.json    # seed chủ đề — dùng chung cho app fallback + seed.js
functions/                 # Cloud Functions (region asia-southeast1)
firestore.rules            # security rules 4 cấp
```

## Luồng an toàn quan trọng

- **Token Gemini/Agora** chỉ do Cloud Function cấp; kiểm tra tham gia cuộc gọi trước khi cấp token Agora.
- **Giới hạn guest** được đếm **phía server** trong `guestUsage` (transaction) — client chỉ đếm thêm để hiện thị sớm. Guest xoá app data sẽ được deviceId mới (giới hạn best-effort phase 1).
- **VIP/role** chỉ admin đổi được (firestore.rules chặn `hasOnly([...])` key an toàn).
- `guestUsage` chặn đọc/ghi hoàn toàn từ client — chỉ Admin SDK (Cloud Functions) đụng vào.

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
