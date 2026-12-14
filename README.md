# TroChuyen (Trò Chuyện)

App mobile tâm sự bằng **giọng nói realtime** (Expo + React Native + Firebase), nơi người dùng có thể trò chuyện với AI theo chủ đề, gặp người hỗ trợ thật, và dùng các công cụ tự chăm sóc cảm xúc.

## Tính năng chính

### Trò chuyện AI (Gemini Live)
- Chọn chủ đề (Vui, Buồn, Tình yêu, Gia đình, Tư vấn tình cảm, Sự nghiệp, Học tập, Sức khỏe...) và gọi AI bằng giọng nói realtime.
- Persona/cách nói theo từng chủ đề (`src/data/topics.seed.json`).
- **Giọng nam/nữ có thể chọn**: tự động theo chủ đề hoặc chọn thủ công trong màn Home.
- Transcript realtime trong cuộc gọi.
- Bộ nhớ AI nhẹ (opt-in) + nút “Quên tôi”.

### An toàn & hỗ trợ
- Nút **báo cáo 🚩** trong cuộc gọi AI và cuộc gọi với người hỗ trợ.
- Phát hiện tín hiệu nguy cấp cục bộ từ transcript (realtime) và hiển thị banner hỗ trợ.
- Gợi ý hotline hỗ trợ khẩn cấp tại Việt Nam (**111**) và số khẩn cấp (**115**) khi có dấu hiệu nguy cấp.
- Disclaimer: AI không thay thế chuyên gia y tế/sức khỏe tâm thần.

### Người hỗ trợ thật (Agent)
- Hàng chờ kết nối người dùng với agent.
- Agent console (online/nhận cuộc gọi).
- Chat text song song trong cuộc gọi agent.
- Trạng thái agent `pending/approved/suspended` (chặn ở UI/service; cần enforce backend/rules đầy đủ khi deploy).

### Trải nghiệm người dùng
- Nhật ký tâm trạng sau cuộc gọi AI (😊 🙂 😢 😰 😴).
- Gợi ý chủ đề theo ngữ cảnh/khung giờ (rule-based).
- Lưu “câu nói hay” từ transcript (nhấn giữ) và màn xem/xoá câu đã lưu.
- Nhắc tự chăm sóc trong app khi dùng nhiều lần trong ngày (local, nhẹ).
- Chế độ **Đồng hành thầm** (không cần nói chuyện, câu an ủi + nhịp thở).

### Quyền riêng tư & dữ liệu
- Mục quyền riêng tư trong Hồ sơ.
- Nút “Xoá dữ liệu của tôi” (xoá local + dữ liệu Firestore mà user sở hữu theo rules; có giới hạn theo chính sách backend).
- Bộ nhớ AI chỉ lưu khi người dùng bật và có thể xoá bất cứ lúc nào.

### Admin (cơ bản)
- Màn Admin Dashboard cơ bản (`/admin-dashboard`) cho tài khoản role `admin`: tổng cuộc gọi, đang chờ, báo cáo mở.

## Cấu trúc chính

```text
src/
  app/                 # Expo Router screens
    (tabs)/            # Home, History, Profile, Agent console
    call/[topicId].tsx # Cuộc gọi AI
    agent-*            # Luồng agent
    saved-quotes.tsx
    silent-companion.tsx
    admin-dashboard.tsx
  components/          # UI components (VoicePicker, ...)
  data/                # topics seed, voices, greetings
  hooks/               # useAiCall, useVoicePreference, ...
  lib/                 # firebase, services, safety, config
functions/             # Firebase Cloud Functions
worker/                # Cloudflare Worker (AI/Agora token backend)
firestore.rules        # Firestore security rules
```

## Cài đặt & chạy

### Yêu cầu
- Node.js + npm
- Expo CLI (dùng qua `npx expo`)
- Firebase project (Auth + Firestore + Functions nếu dùng production flow)

### Cài dependency

```bash
npm install
```

### Chạy app

```bash
npx expo start
```

Chạy kiểm tra:

```bash
npx expo lint
npx tsc --noEmit
```

## Cấu hình môi trường

Tạo `.env` (không commit) từ nhu cầu thực tế của dự án. Các biến thường dùng:

```bash
EXPO_PUBLIC_GEMINI_API_KEY=...        # chỉ dùng dev/local (không dùng cho production)
EXPO_PUBLIC_AI_BACKEND_URL=...         # Cloudflare Worker cấp token
```

> Không nhúng secret production vào app. Production nên dùng backend cấp ephemeral token.

## Firebase

### Firestore rules
Rules nằm ở `firestore.rules`. Sau khi chỉnh rules cần deploy:

```bash
firebase deploy --only firestore:rules
```

### Cloud Functions
Functions nằm ở `functions/`.

```bash
cd functions
npm install
npm run build
firebase deploy --only functions
```

## Cloudflare Worker (token backend)

Worker nằm ở `worker/` (cấp Gemini ephemeral token / Agora token).

```bash
cd worker
npm install
npx wrangler dev
npx wrangler deploy
```

Xem thêm: `worker/README.md`.

## Voice AI (nam/nữ)

Danh sách giọng nằm ở `src/data/voices.ts` (mapping Gemini voice name + giới tính/pitch + mô tả).

- Mặc định theo chủ đề: `src/data/topics.seed.json` (`voiceProfileId`, `aiVoice`)
- Chọn giọng ở UI: `src/components/VoicePicker.tsx`
- Áp dụng vào Gemini Live: `src/hooks/useAiCall.ts` (`voiceName`)
- Mẫu nghe thử: `assets/voices/` + `src/data/voiceSamples.generated.ts`

Lệnh hữu ích:

```bash
node scripts/list-voices.mjs --json > scripts/voices.vi-VN.json
npm run gen:voice-samples
```

## Quyền riêng tư & an toàn (lưu ý vận hành)

- Cần có chính sách quyền riêng tư/chính sách lưu trữ dữ liệu chính thức trước khi phát hành rộng rãi.
- Transcript/nhật ký tâm trạng/câu đã lưu là dữ liệu nhạy cảm cảm xúc: cần cơ chế consent + retention + xoá dữ liệu rõ ràng.
- Tính năng phát hiện nguy cấp hiện là **hàng rào local** (keyword/intent). Nên bổ sung moderation backend để an toàn hơn.
- Agent thật cần quy trình xác minh/đào tạo/đánh giá vận hành.

## Hạng mục cần hoàn thiện thêm để production đầy đủ

- Enforce `agentStatus` ở backend/rules khi deploy (không chỉ client).
- Moderation server-side cho text/audio.
- Push notification nhắc chăm sóc (Expo Notifications + cấu hình đúng SDK).
- Giọng vùng miền (chỉ khi catalog Gemini hỗ trợ).
- VIP/billing/entitlement, dashboard admin/agent đầy đủ.
- App Check native đầy đủ, offline sâu hơn, tối ưu audio theo mạng yếu, retention/TTL transcript.

## Ghi chú Expo

Dự án dùng Expo SDK theo `package.json` (`expo ~54`). Khi thêm package native:

```bash
npx expo install <package>
```

Không chỉnh tay `ios/`/`android/` nếu dự án đang dùng CNG. Nếu thêm native module mới, cần development build/EAS build.
