import type { Topic } from '../types';

/**
 * Lời chào mở đầu cuộc gọi AI.
 *
 * Mỗi chủ đề có nhiều câu chào để mỗi cuộc gọi nghe tự nhiên, không lặp lại
 * y hệt lần trước. Giọng đọc vẫn do `voiceProfile` quyết định — phần này chỉ
 * đổi nội dung lời chào.
 */

/** Câu chào cho từng chủ đề (1-2 câu ngắn, văn nói). */
export const GREETINGS_BY_TOPIC: Record<string, string[]> = {
  vui: [
    'Chào bạn! Mình rất vui được trò chuyện cùng bạn hôm nay 😊 Bạn có điều gì vui muốn chia sẻ không?',
    'Chào bạn nha! Hôm nay có gì làm bạn cười chưa, kể mình nghe với.',
    'Chào bạn! Mình đang ở đây với một tâm trạng thật nhẹ nhàng. Bạn có chuyện gì vui muốn kể không?',
  ],
  buon: [
    'Chào bạn… Mình ở đây để lắng nghe bạn 💛 Bạn có thể chia sẻ bất cứ điều gì đang nặng lòng, mình sẽ không phán xét.',
    'Chào bạn, mình đang ở đây. Bạn không cần vội, cứ kể mình nghe khi nào bạn sẵn lòng.',
    'Chào bạn… mình ở đây với bạn. Hôm nay lòng bạn đang nặng chuyện gì vậy?',
  ],
  'tinh-yeu': [
    'Chào bạn… Chuyện tình cảm thật nhiều cung bậc phải không? Mình ở đây để lắng nghe những điều bạn muốn chia sẻ ❤️',
    'Chào bạn nha. Dạo này chuyện trái tim sao rồi, kể mình nghe với.',
    'Chào bạn… mình ở đây, sẵn sàng lắng nghe chuyện tình cảm của bạn một cách nhẹ nhàng.',
  ],
  'gia-dinh': [
    'Chào bạn… Quan hệ gia đình đôi khi không hề dễ dàng chút nào. Mình sẵn sàng lắng nghe bạn 🤍',
    'Chào bạn, mình đây. Dạo này chuyện ở nhà có điều gì làm bạn để tâm không?',
    'Chào bạn… chuyện gia đình có thể rất nặng lòng. Mình ở đây để lắng nghe bạn.',
  ],
  'tu-van-tinh-cam': [
    'Chào bạn… Có những lúc chúng ta thật sự cần một người để chia sẻ về tình cảm. Mình ở đây để lắng nghe một cách nhẹ nhàng 💛',
    'Chào bạn, mình ở đây cùng bạn. Bạn đang vướng chuyện gì, cứ nói từ từ nhé.',
    'Chào bạn… mình sẽ lắng nghe thật chậm và không phán xét. Bạn muốn chia sẻ điều gì trước?',
  ],
  'nghe-nghiep': [
    'Chào bạn! Áp lực công việc thật sự có thể rất nặng nề. Bạn có thể nói với mình về những gì đang diễn ra nhé 💼',
    'Chào bạn. Chuyện công việc dạo này thế nào, có gì đang khiến bạn suy nghĩ không?',
    'Chào bạn, mình ở đây để lắng nghe. Điều gì ở công việc đang làm bạn mệt nhất dạo này?',
  ],
  'hoc-tap': [
    'Chào bạn! Học tập đôi khi thật sự vất vả. Mình ở đây để lắng nghe bạn 📚',
    'Chào bạn nha. Dạo này việc học thế nào, có gì làm bạn áp lực không?',
    'Chào bạn, mình hiểu học tập có lúc rất nặng. Bạn muốn chia sẻ điều gì trước?',
  ],
  'suc-khoe': [
    'Chào bạn… Chăm sóc sức khỏe tinh thần cũng rất quan trọng. Bạn có thể chia sẻ với mình nhé 💚',
    'Chào bạn. Dạo này cơ thể và tinh thần bạn thấy sao rồi?',
    'Chào bạn… mình ở đây để lắng nghe bạn một cách nhẹ nhàng. Bạn đang thấy thế nào dạo này?',
  ],
};

/** Kiểu mở lời để prompt Gemini đa dạng giữa các phiên. */
const ANGLES_BY_TOPIC: Record<string, string[]> = {
  vui: ['hỏi xem hôm nay có chuyện gì vui', 'chia sẻ một cảm nhận hào hứng nhẹ nhàng', 'rủ kể chuyện thú vị vừa gặp'],
  buon: ['hỏi han thật nhẹ nhàng', 'nói như đang ở bên cạnh họ', 'mời họ kể từ từ, không thúc ép'],
  'tinh-yeu': ['hỏi chuyện trái tim một cách dịu dàng', 'lắng nghe như bạn thân', 'mời kể chuyện gần đây'],
  'gia-dinh': ['hỏi chuyện ở nhà nhẹ nhàng', 'thể hiện sự thấu hiểu', 'mời kể một chuyện gần đây'],
  'tu-van-tinh-cam': ['hỏi đang vướng chuyện gì', 'trấn an rằng có thời gian', 'mời kể từ từ, không vội'],
  'nghe-nghiep': ['hỏi chuyện công việc', 'thể hiện sự thấu hiểu áp lực', 'hỏi điều đang làm họ mệt nhất'],
  'hoc-tap': ['hỏi chuyện học', 'đồng hành nhẹ nhàng', 'hỏi điều đang gây áp lực'],
  'suc-khoe': ['hỏi thăm cơ thể và tinh thần', 'chia sẻ cảm nhận thư thái', 'khuyến khích nhẹ, không thúc ép'],
};

const DEFAULT_ANGLES = ['hỏi thăm tự nhiên', 'chia sẻ một cảm nhận nhẹ nhàng', 'mời người dùng kể chuyện'];

function resolveGreetingName(displayName?: string | null): string | null {
  if (!displayName) return null;
  const name = displayName
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
  return name || null;
}

function personalizeGreeting(text: string, name: string | null): string {
  if (!name) return text;
  if (/^Bạn\b/.test(text)) return text.replace(/^Bạn\b/, name);
  if (/\bChào bạn\b/i.test(text)) return text.replace(/\bChào bạn\b/i, `Chào ${name}`);
  return text.replace(/\bbạn\b/i, name);
}

const lastIndexByTopic: Record<string, number> = {};

function randomItem<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

export function pickGreeting(topicId: string, displayName?: string | null): string {
  const name = resolveGreetingName(displayName);
  const pool = GREETINGS_BY_TOPIC[topicId];
  if (!pool || pool.length === 0) {
    return personalizeGreeting('Chào bạn, mình đang ở đây. Bạn muốn chia sẻ chuyện gì không?', name);
  }

  const last = lastIndexByTopic[topicId];
  let index = Math.floor(Math.random() * pool.length);
  if (pool.length > 1 && index === last) {
    index = (index + 1 + Math.floor(Math.random() * (pool.length - 1))) % pool.length;
  }
  lastIndexByTopic[topicId] = index;
  return personalizeGreeting(pool[index], name);
}

export function buildGreetingPrompt(
  topic: Pick<Topic, 'id' | 'name'>,
  displayName?: string | null,
  options?: { emotional?: boolean },
): string {
  const angles = ANGLES_BY_TOPIC[topic.id] ?? DEFAULT_ANGLES;
  const angle = randomItem(angles);
  const name = resolveGreetingName(displayName);
  const example = pickGreeting(topic.id, name);
  const emotional = options?.emotional !== false;

  return [
    `Bạn đang bắt đầu một cuộc gọi thoại với chủ đề "${topic.name}".`,
    name
      ? `Tên người dùng là "${name}". Hãy gọi tên người dùng một cách tự nhiên trong lời chào (chỉ một lần), rồi xưng "mình/bạn" như bình thường.`
      : 'Không có tên người dùng, hãy xưng "bạn".',
    emotional
      ? `Hãy mở lời trước như một người thật vừa gặp người dùng, đúng cảm xúc và tính cách của chủ đề, theo kiểu: ${angle}.`
      : `Hãy mở lời trước như một người thật vừa gặp người dùng, giọng bình tĩnh tự nhiên, đúng tính cách của chủ đề, theo kiểu: ${angle}.`,
    `Tham khảo cách nói (tuyệt đối không đọc y nguyên): "${example}"`,
    emotional
      ? 'Chào tự nhiên, ấm áp, không sáo rỗng, không giới thiệu dài. Chỉ 1-2 câu ngắn rồi để người dùng đáp lại.'
      : 'Chào tự nhiên, rõ ràng, không sáo rỗng, không giới thiệu dài. Chỉ 1-2 câu ngắn rồi để người dùng đáp lại.',
    'Nguyên tắc: lắng nghe trước, không phán xét, không vội cho lời khuyên, không nói "bạn nên...", không nói "đừng nghĩ như vậy".',
  ].join(' ');
}
