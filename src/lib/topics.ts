import type { Topic } from '../types';
import TOPIC_SEED_JSON from '../data/topics.seed.json';

/**
 * Dữ liệu chủ đề ban đầu (seed) — được đồng bộ lên Firestore collection
 * `topics` qua `functions/seed.js` (JSON dùng chung với script Node).
 * Sau đó có thể thêm/sửa trực tiếp trên Firebase Console mà không cần
 * update app. Khi Firestore rỗng/chưa cấu hình, app dùng dữ liệu này.
 */
export const TOPIC_SEED: Topic[] = TOPIC_SEED_JSON;

/** Tìm chủ đề mặc định nếu không load được Firestore. */
export const DEFAULT_TOPICS = TOPIC_SEED;
