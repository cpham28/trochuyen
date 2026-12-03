import { StyleSheet } from 'react-native';

/** Bảng màu chính của app (dark-first). */
export const Colors = {
  primary: '#FF6B6B',
  primaryDark: '#E85555',
  accent: '#4ECDC4',
  background: '#0F1114',
  surface: '#1A1D23',
  surfaceLight: '#252932',
  border: '#2E3340',
  text: '#FFFFFF',
  textSecondary: '#9BA1AD',
  textMuted: '#6B7280',
  success: '#30D158',
  warning: '#FFD60A',
  danger: '#FF453A',
  vip: '#FFD700',
  /** Màu nhận diện cho chế độ gọi nhóm. */
  group: '#8B5CF6',
  online: '#30D158',
  busy: '#FFD60A',
  offline: '#6B7280',
  guestBadge: '#8E8E93',
};

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
};

export const Radius = {
  sm: 8,
  md: 12,
  lg: 20,
  full: 999,
};

/** Định dạng giây thành mm:ss. */
export function formatDuration(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
});
