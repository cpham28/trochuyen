import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Colors, Radius, Spacing } from '@/constants/theme';

export type CallMode = 'personal' | 'group';

interface CallModeCardsProps {
  mode: CallMode;
  onChange: (mode: CallMode) => void;
}

const MODES: {
  key: CallMode;
  emoji: string;
  title: string;
  subtitle: string;
  tint: string;
}[] = [
  {
    key: 'personal',
    emoji: '👤',
    title: 'Call Cá nhân',
    subtitle: 'Gọi riêng với AI hoặc người hỗ trợ',
    tint: Colors.primary,
  },
  {
    key: 'group',
    emoji: '👥',
    title: 'Call Nhóm',
    subtitle: 'Bạn bè · Nhiều AI · Người hỗ trợ',
    tint: Colors.group,
  },
];

/** Hai thẻ lớn chọn chế độ gọi ở đầu trang chủ. */
export function CallModeCards({ mode, onChange }: CallModeCardsProps) {
  return (
    <View style={styles.row}>
      {MODES.map((item) => {
        const active = item.key === mode;
        return (
          <Pressable
            key={item.key}
            onPress={() => onChange(item.key)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={`${item.title}. ${item.subtitle}`}
            style={({ pressed }) => [
              styles.card,
              {
                borderColor: active ? item.tint : Colors.border,
                backgroundColor: active ? item.tint + '14' : Colors.surface,
              },
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.topRow}>
              <View style={[styles.iconWrap, { backgroundColor: item.tint + '22' }]}>
                <Text style={styles.icon}>{item.emoji}</Text>
              </View>
              {active && (
                <View style={[styles.check, { backgroundColor: item.tint }]}>
                  <Text style={styles.checkText}>✓</Text>
                </View>
              )}
            </View>
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.subtitle} numberOfLines={2}>
              {item.subtitle}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Spacing.sm },
  card: {
    flex: 1,
    minHeight: 128,
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    justifyContent: 'space-between',
  },
  pressed: { opacity: 0.85 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: { fontSize: 21 },
  check: {
    width: 22,
    height: 22,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  title: { color: Colors.text, fontSize: 15, fontWeight: '800', marginTop: Spacing.sm },
  subtitle: { color: Colors.textMuted, fontSize: 11, lineHeight: 15, marginTop: 2 },
});
