# Worker backend — Trò Chuyện

Backend cấp token chạy trên **Cloudflare Workers** (free tier, không cần thẻ).
Thay cho Cloud Functions khi project Firebase chưa bật Blaze.

## Endpoint

| Method | Path | Mô tả |
| --- | --- | --- |
| `GET` | `/health` | Kiểm tra worker sống |
| `POST` | `/ai-token` | Cấp ephemeral token Gemini Live |
| `POST` | `/agora-token` | Cấp Agora RTC token cho cuộc gọi với agent |

`/ai-token`:

```http
POST /ai-token
Content-Type: application/json
Authorization: Bearer <Firebase ID token>   # bỏ trống nếu là khách

{ "topicId": "vui", "deviceId": "guest-abc123" }
```

- Có ID token → kiểm tra hồ sơ `users/{uid}` trong Firestore, token 30 phút.
- Không có ID token → bắt buộc `deviceId`, đếm 3 lượt/ngày trong KV, token 10 phút.

`/agora-token`:

```http
POST /agora-token
Authorization: Bearer <Firebase ID token>

{ "channel": "tc-<callId>" }
```

Worker đọc `calls/{callId}` **bằng chính ID token của user** → Firestore rules
quyết định ai được cấp token (client của cuộc gọi hoặc agent đang nhận).

## Bảo mật

- `GEMINI_API_KEY`, `AGORA_APP_ID`, `AGORA_APP_CERTIFICATE` chỉ nằm ở Worker secrets.
- ID token được Google xác thực qua Identity Toolkit (chữ ký, hạn, audience).
- Không dùng quyền admin: mọi truy cập Firestore đều đi qua rules.

## Deploy lần đầu

Cần tài khoản Cloudflare (miễn phí, **không cần thẻ**): https://dash.cloudflare.com/sign-up

```bash
cd worker
npm install
npx wrangler login          # mở trình duyệt, bấm Allow
```

Tạo KV namespace để đếm lượt khách:

```bash
npx wrangler kv namespace create GUEST_USAGE
```

Lệnh in ra một `id` — dán vào `wrangler.toml`:

```toml
[[kv_namespaces]]
binding = "GUEST_USAGE"
id = "<id vừa tạo>"
```

Nạp secrets:

```bash
npx wrangler secret put GEMINI_API_KEY          # key AI Studio (AQ.Ab8...)
npx wrangler secret put AGORA_APP_ID            # Agora Console → Project Info
npx wrangler secret put AGORA_APP_CERTIFICATE   # Agora Console → Project Info
```

Deploy:

```bash
npx wrangler deploy
```

Kết quả có dạng `https://trochuyen-api.<account>.workers.dev`. Kiểm tra:

```bash
curl https://trochuyen-api.<account>.workers.dev/health
# {"ok":true,"model":"gemini-4-live"}
```

Cuối cùng thêm URL vào `.env` ở thư mục gốc:

```
EXPO_PUBLIC_AI_BACKEND_URL=https://trochuyen-api.<account>.workers.dev
```

## Chạy local

```bash
cd worker
npm install
# tạo .dev.vars (đã gitignore) với nội dung:
#   GEMINI_API_KEY=...
#   AGORA_APP_ID=...
#   AGORA_APP_CERTIFICATE=...
npx wrangler dev --port 8787
```

`wrangler dev` chạy KV giả lập ở máy, không đụng dữ liệu thật.
Lưu ý: điện thoại thật không gọi được `127.0.0.1` — muốn test trên máy thật
thì deploy rồi dùng URL `workers.dev`.

## Hạn mức free tier (2026)

- 100.000 request/ngày
- KV: 100.000 đọc + 1.000 ghi/ngày
- Không giới hạn băng thông đáng kể với JSON nhỏ

Với ~3 lượt gọi AI/khách/ngày, hạn mức này dư sức cho giai đoạn closed test.

## Cập nhật code

```bash
npx wrangler deploy      # deploy lại
npx wrangler tail        # xem log realtime
```
