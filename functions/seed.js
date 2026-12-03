/**
 * Seed script — tạo các chủ đề ban đầu vào Firestore collection `topics`.
 *
 * Chạy (yêu cầu serviceAccount key của project):
 *   1. Firebase Console → Project Settings → Service accounts →
 *      "Generate new private key" → lưu thành `functions/serviceAccountKey.json`
 *      (file này không được commit — đã có trong .gitignore ý định,
 *      hãy kiểm tra trước khi commit).
 *   2. cd functions && npm install
 *   3. node seed.js
 *
 * Dữ liệu chủ đề nằm ở `src/data/topics.seed.json` — dùng chung với app
 * để app cũng có fallback khi Firestore rỗng.
 */
const { initializeApp, cert } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const path = require('path');
const fs = require('fs');

const serviceAccountPath = path.join(__dirname, 'serviceAccountKey.json');
if (!fs.existsSync(serviceAccountPath)) {
  console.error('❌ Không tìm thấy functions/serviceAccountKey.json');
  console.error('   Tạo file từ Firebase Console → Project Settings →');
  console.error('   Service accounts → Generate new private key');
  process.exit(1);
}

const serviceAccount = require('./serviceAccountKey.json');
const TOPIC_SEED = require('../src/data/topics.seed.json');

initializeApp({ credential: cert(serviceAccount) });
const db = getFirestore();

async function main() {
  console.log('Seeding topics...');
  const batch = db.batch();
  for (const topic of TOPIC_SEED) {
    const { id, ...data } = topic;
    batch.set(db.doc(`topics/${id}`), { ...data, seededAt: Date.now() }, { merge: true });
  }
  await batch.commit();
  console.log(`✅ Đã tạo/cập nhật ${TOPIC_SEED.length} chủ đề`);

  console.log('\n📌 Để tạo tài khoản AGENT:');
  console.log('  1. Đăng ký tài khoản bình thường trong app');
  console.log('  2. Vào Firebase Console → Firestore → users/{uid}');
  console.log('  3. Sửa: role = "agent", agentCode = "AG-XXXX" (VD AG-2048)');
  console.log('  4. (VIP) Sửa: vip = true cho user cần nâng cấp');
  process.exit(0);
}

main().catch((e) => {
  console.error('❌ Lỗi seed:', e);
  process.exit(1);
});
