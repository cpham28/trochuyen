import { Colors } from '@/constants/theme';

/**
 * Dữ liệu mock cho chế độ Call Nhóm (UI-first).
 * Khi nối backend, thay bằng rooms/participants từ Firestore.
 */

export type GroupRoomKind = 'friends' | 'multi-ai' | 'hybrid';
export type GroupParticipantKind = 'human' | 'ai' | 'agent';

export interface GroupPreset {
  kind: GroupRoomKind;
  name: string;
  emoji: string;
  description: string;
  color: string;
}

export interface GroupParticipant {
  id: string;
  name: string;
  emoji: string;
  kind: GroupParticipantKind;
  note: string;
  color: string;
}

export interface GroupRoomSummary {
  id: string;
  name: string;
  kind: GroupRoomKind;
  hostName: string;
  memberCount: number;
  maxMembers: number;
  live: boolean;
}

export const GROUP_PRESETS: GroupPreset[] = [
  {
    kind: 'friends',
    name: 'Bạn bè',
    emoji: '👥',
    description: 'Rủ bạn bè vào cùng trò chuyện',
    color: Colors.group,
  },
  {
    kind: 'multi-ai',
    name: 'Nhiều AI',
    emoji: '🤖',
    description: 'Nhiều AI tính cách cùng lắng nghe',
    color: Colors.accent,
  },
  {
    kind: 'hybrid',
    name: 'AI + Người hỗ trợ',
    emoji: '🤝',
    description: 'AI đồng hành cùng care agent',
    color: Colors.primary,
  },
];

export const GROUP_ROOMS: GroupRoomSummary[] = [
  {
    id: 'phong-tam-su',
    name: 'Tâm sự tối nay',
    kind: 'friends',
    hostName: 'Lan',
    memberCount: 4,
    maxMembers: 8,
    live: true,
  },
  {
    id: 'phong-an-nhien',
    name: 'Góc an nhiên',
    kind: 'multi-ai',
    hostName: 'Bạn',
    memberCount: 3,
    maxMembers: 6,
    live: true,
  },
  {
    id: 'phong-lang-nghe',
    name: 'Cần người lắng nghe',
    kind: 'hybrid',
    hostName: 'Mai',
    memberCount: 2,
    maxMembers: 4,
    live: true,
  },
];

const PARTICIPANTS: Record<GroupRoomKind, GroupParticipant[]> = {
  friends: [
    { id: 'me', name: 'Bạn', emoji: '🙂', kind: 'human', note: 'Trưởng phòng', color: Colors.group },
    { id: 'lan', name: 'Lan', emoji: '🌷', kind: 'human', note: 'Đang nghe', color: '#F472B6' },
    { id: 'hung', name: 'Hùng', emoji: '🎸', kind: 'human', note: 'Đang nghe', color: '#F59E0B' },
    { id: 'trang', name: 'Trang', emoji: '🌸', kind: 'human', note: 'Đang nghe', color: '#34D399' },
  ],
  'multi-ai': [
    { id: 'me', name: 'Bạn', emoji: '🙂', kind: 'human', note: 'Trưởng phòng', color: Colors.group },
    { id: 'an-nhien', name: 'An Nhiên', emoji: '🍃', kind: 'ai', note: 'AI · dịu dàng', color: Colors.accent },
    { id: 'lac-quan', name: 'Lạc Quan', emoji: '☀️', kind: 'ai', note: 'AI · vui vẻ', color: '#FBBF24' },
    { id: 'co-van', name: 'Cố Vấn', emoji: '🧭', kind: 'ai', note: 'AI · tư vấn', color: '#60A5FA' },
  ],
  hybrid: [
    { id: 'me', name: 'Bạn', emoji: '🙂', kind: 'human', note: 'Trưởng phòng', color: Colors.group },
    { id: 'an-nhien', name: 'An Nhiên', emoji: '🍃', kind: 'ai', note: 'AI · dịu dàng', color: Colors.accent },
    { id: 'mai', name: 'Mai', emoji: '🎧', kind: 'agent', note: 'Hỗ trợ viên', color: Colors.primary },
  ],
};

export function isGroupRoomKind(value: unknown): value is GroupRoomKind {
  return value === 'friends' || value === 'multi-ai' || value === 'hybrid';
}

export function presetForKind(kind: GroupRoomKind): GroupPreset {
  return GROUP_PRESETS.find((preset) => preset.kind === kind) ?? GROUP_PRESETS[0];
}

export function participantsForKind(kind: GroupRoomKind): GroupParticipant[] {
  return PARTICIPANTS[kind];
}

export function findGroupRoom(id: string | undefined): GroupRoomSummary | undefined {
  if (!id) return undefined;
  return GROUP_ROOMS.find((room) => room.id === id);
}
