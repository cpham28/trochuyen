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
    'Ê chào bạn! Nay có chuyện gì vui kể mình nghe với, mình đang hóng đây.',
    'Chào bạn nha! Hôm nay có gì làm bạn cười chưa, kể mình nghe với.',
    'Bạn tới rồi! Nay có chuyện gì thú vị không, mình đang rảnh nghe đây.',
    'Chào bạn! Mình vừa nghĩ ra một chuyện buồn cười, mà thôi bạn kể trước đi.',
    'Hế lô! Nay tâm trạng bạn thế nào, có gì vui chia sẻ mình với.',
    'Chào bạn! Ngồi xuống kể mình nghe chuyện hay ho nào.',
  ],
  buon: [
    'Chào bạn... mình ở đây với bạn. Hôm nay lòng bạn đang nặng chuyện gì vậy?',
    'Chào bạn, mình đang ở đây. Bạn không cần vội, cứ kể mình nghe khi nào bạn sẵn lòng.',
    'Chào bạn... nghe giọng bạn có vẻ mệt. Hôm nay có chuyện gì không?',
    'Chào bạn, mình ngồi đây với bạn nhé. Bạn muốn kể mình nghe chuyện gì không?',
    'Chào bạn. Nếu hôm nay khó nói, mình cứ im lặng cùng bạn cũng được.',
    'Chào bạn... mình ở đây. Điều gì đang làm bạn thấy nặng lòng vậy?',
  ],
  'tinh-yeu': [
    'Chào bạn nha. Dạo này chuyện trái tim sao rồi, kể mình nghe với.',
    'Chào bạn! Người ấy dạo này thế nào, có gì mới không?',
    'Chào bạn nha. Hôm nay có chuyện gì làm tim bạn xao xuyến không?',
    'Chào bạn! Mình tò mò quá, dạo này bạn với crush sao rồi?',
    'Chào bạn nha. Chuyện tình cảm dạo này có gì khiến bạn nghĩ nhiều không?',
    'Chào bạn! Ngồi đây kể mình nghe chuyện tình cảm gần đây đi.',
  ],
  'gia-dinh': [
    'Chào bạn, mình đây. Dạo này chuyện ở nhà có điều gì làm bạn để tâm không?',
    'Chào bạn. Gần đây ở nhà mọi người thế nào, có chuyện gì bạn muốn kể không?',
    'Chào bạn, mình nghe đây. Chuyện gia đình dạo này có gì làm bạn nghĩ nhiều?',
    'Chào bạn. Bạn với ba mẹ dạo này thế nào, có gì muốn tâm sự không?',
    'Chào bạn. Chuyện nhà cửa gần đây có gì khiến bạn thấy nặng lòng không?',
    'Chào bạn, mình đây. Hôm nay bạn muốn kể mình nghe chuyện gì ở nhà?',
  ],
  'tu-van-tinh-cam': [
    'Chào bạn, mình ở đây cùng bạn. Bạn đang vướng chuyện gì, cứ nói từ từ nhé.',
    'Chào bạn. Hôm nay bạn muốn mình cùng gỡ chuyện gì?',
    'Chào bạn, mình đang nghe đây. Có quyết định nào về tình cảm đang làm bạn khó nghĩ không?',
    'Chào bạn. Bạn cứ kể mình nghe chuyện đang băn khoăn, mình cùng bạn gỡ từng chút.',
    'Chào bạn, mình ở đây. Điều gì về mối quan hệ đang khiến bạn trăn trở?',
    'Chào bạn. Hôm nay bạn muốn nhìn lại chuyện gì, mình cùng bạn phân tích nhé.',
  ],
  'nghe-nghiep': [
    'Chào bạn. Chuyện công việc dạo này thế nào, có gì đang khiến bạn suy nghĩ không?',
    'Chào bạn, mình đây. Dạo này công việc có gì làm bạn thấy bí không?',
    'Chào bạn. Bạn đang cân nhắc chuyện gì ở chỗ làm, kể mình nghe với.',
    'Chào bạn. Công việc tuần này thế nào, có gì làm bạn áp lực không?',
    'Chào bạn. Bạn đang muốn thay đổi gì trong công việc, mình cùng bạn gỡ nhé.',
    'Chào bạn, mình nghe đây. Chuyện sếp, đồng nghiệp hay dự án dạo này sao rồi?',
  ],
  'hoc-tap': [
    'Chào bạn! Dạo này việc học thế nào, có gì làm bạn áp lực không?',
    'Chào bạn nha. Kỳ thi tới bạn thấy sao, có phần nào đang lo không?',
    'Chào bạn! Hôm nay bạn học được gì hay chưa, kể mình nghe với.',
    'Chào bạn. Việc học dạo này có gì làm bạn mất động lực không?',
    'Chào bạn! Bạn đang vướng môn nào hay dự án nào, mình cùng bạn gỡ nhé.',
    'Chào bạn nha. Dạo này bạn có cân bằng được việc học và nghỉ ngơi không?',
  ],
  'suc-khoe': [
    'Chào bạn. Dạo này cơ thể và tinh thần bạn thấy sao rồi?',
    'Chào bạn nha. Mấy hôm nay bạn ngủ có ngon không?',
    'Chào bạn. Dạo này bạn có vận động gì không, hay toàn ngồi nhiều?',
    'Chào bạn. Hôm nay bạn thấy trong người thế nào, có gì khác thường không?',
    'Chào bạn. Bạn đang muốn thay đổi thói quen nào, mình nghe đây.',
    'Chào bạn nha. Dạo này bạn ăn uống với nghỉ ngơi ổn không?',
  ],
};

/** Kiểu mở lời để prompt Gemini đa dạng giữa các phiên. */
const ANGLES_BY_TOPIC: Record<string, string[]> = {
  vui: ['hỏi xem hôm nay có chuyện gì vui', 'chia sẻ một cảm nhận hào hứng', 'rủ kể chuyện thú vị vừa gặp', 'hóm hỉnh nhẹ'],
  buon: ['hỏi han thật nhẹ nhàng', 'nói một câu như đang ở bên cạnh họ', 'chia sẻ cảm nhận ấm áp', 'mời họ kể từ từ, không thúc ép'],
  'tinh-yeu': ['hỏi chuyện trái tim', 'trêu nhẹ kiểu bạn thân', 'chia sẻ một cảm nhận tinh tế', 'mời kể chuyện crush gần đây'],
  'gia-dinh': ['hỏi chuyện ở nhà', 'chia sẻ cảm nhận điềm đạm', 'mời kể một chuyện gần đây', 'hỏi thăm ba mẹ hoặc người thân'],
  'tu-van-tinh-cam': ['hỏi đang vướng chuyện gì', 'trấn an rằng có thời gian', 'chia sẻ góc nhìn bình tĩnh', 'mời kể từ đầu câu chuyện'],
  'nghe-nghiep': ['hỏi chuyện công việc', 'chia sẻ cảm nhận thực tế', 'hỏi về một quyết định đang cân nhắc', 'khích lệ nhẹ'],
  'hoc-tap': ['hỏi chuyện học', 'chia sẻ cảm nhận đồng hành', 'hỏi về kỳ thi hoặc đồ án', 'động viên nhẹ'],
  'suc-khoe': ['hỏi thăm giấc ngủ và vận động', 'chia sẻ cảm nhận thư thái', 'hỏi thói quen gần đây', 'khuyến khích nhẹ, không thúc ép'],
};

const DEFAULT_ANGLES = ['hỏi thăm tự nhiên', 'chia sẻ một cảm nhận', 'mời người dùng kể chuyện'];

/**
 * Chuẩn hóa tên người dùng trước khi đưa vào lời chào / prompt.
 * - Trim, gộp khoảng trắng, bỏ ký tự điều khiển.
 * - Giới hạn 40 ký tự để prompt không bị đẩy dài bởi tên lạ.
 */
function resolveGreetingName(displayName?: string | null): string | null {
  if (!displayName) return null;
  const name = displayName
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
  return name || null;
}

/** Chèn tên người dùng vào lời chào một cách tự nhiên; không có tên thì giữ "bạn". */
function personalizeGreeting(text: string, name: string | null): string {
  if (!name) return text;
  if (/^Bạn\b/.test(text)) return text.replace(/^Bạn\b/, name);
  if (/\bChào bạn\b/i.test(text)) return text.replace(/\bChào bạn\b/i, `Chào ${name}`);
  if (/^Hế lô!/i.test(text)) return text.replace(/^Hế lô!/i, `Hế lô ${name}!`);
  return text.replace(/\bbạn\b/i, name);
}

/** Nhớ câu vừa dùng theo chủ đề để tránh lặp liền kề. */
const lastIndexByTopic: Record<string, number> = {};

function randomItem<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

/** Chọn ngẫu nhiên một câu chào, tránh lặp lại câu vừa dùng. Có tên thì chèn tên. */
export function pickGreeting(topicId: string, displayName?: string | null): string {
  const name = resolveGreetingName(displayName);
  const pool = GREETINGS_BY_TOPIC[topicId];
  if (!pool || pool.length === 0) {
    return personalizeGreeting('Chào bạn, mình đang ở đây. Bạn muốn chia sẻ chuyện gì không?', name);
  }

  const last = lastIndexByTopic[topicId];
  let index = Math.floor(Math.random() * pool.length);
  // Tránh lặp liền kề khi có từ 2 câu trở lên.
  if (pool.length > 1 && index === last) {
    index = (index + 1 + Math.floor(Math.random() * (pool.length - 1))) % pool.length;
  }
  lastIndexByTopic[topicId] = index;
  return personalizeGreeting(pool[index], name);
}

/**
 * Prompt nội bộ để AI chủ động mở lời (không hiển thị cho người dùng).
 * Mỗi phiên chọn ngẫu nhiên một kiểu mở lời + một câu tham khảo.
 */
export function buildGreetingPrompt(
  topic: Pick<Topic, 'id' | 'name'>,
  displayName?: string | null,
): string {
  const angles = ANGLES_BY_TOPIC[topic.id] ?? DEFAULT_ANGLES;
  const angle = randomItem(angles);
  const name = resolveGreetingName(displayName);
  const example = pickGreeting(topic.id, name);

  return [
    `Bạn đang bắt đầu một cuộc gọi thoại với chủ đề "${topic.name}".`,
    name
      ? `Tên người dùng là "${name}". Hãy gọi tên người dùng một cách tự nhiên trong lời chào (chỉ một lần), rồi xưng "mình/bạn" như bình thường.`
      : 'Không có tên người dùng, hãy xưng "bạn".',
    `Hãy mở lời trước như một người thật vừa gặp người dùng, đúng cảm xúc và tính cách của chủ đề, theo kiểu: ${angle}.`,
    `Tham khảo cách nói (tuyệt đối không đọc y nguyên): "${example}"`,
    'Chào tự nhiên, không dùng câu mẫu sáo rỗng, không giới thiệu dài. Chỉ 1-2 câu ngắn rồi để người dùng đáp lại.',
  ].join(' ');
}
