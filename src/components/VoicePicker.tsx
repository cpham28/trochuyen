import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Colors, Spacing, Radius } from '@/constants/theme';
import {
  AUTO_VOICE,
  voicesByGender,
  type VoiceGender,
  type VoiceProfile,
} from '@/data/voices';

interface VoicePickerProps {
  visible: boolean;
  /** `auto` hoặc profile ID. */
  selected: string;
  /** Tên chủ đề đang xem (để mô tả chế độ tự động). */
  topicName?: string;
  onSelect: (value: string) => void;
  onClose: () => void;
}

function VoiceRow({
  profile,
  active,
  onPress,
}: {
  profile: VoiceProfile;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={({ pressed }) => [styles.row, active && styles.rowActive, pressed && { opacity: 0.8 }]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      accessibilityLabel={`${profile.name}. ${profile.description}`}
    >
      <View style={styles.rowIcon}>
        <Text style={styles.rowEmoji}>{profile.gender === 'male' ? '👨' : '👩'}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <View style={styles.rowTitleLine}>
          <Text style={styles.rowTitle}>{profile.name}</Text>
          <View style={styles.pitchBadge}>
            <Text style={styles.pitchBadgeText}>{profile.pitchLabel}</Text>
          </View>
        </View>
        <Text style={styles.rowDesc}>{profile.description}</Text>
      </View>
      <Text style={[styles.check, active && styles.checkActive]}>{active ? '✓' : ''}</Text>
    </Pressable>
  );
}

function GenderSection({
  label,
  gender,
  selected,
  onSelect,
}: {
  label: string;
  gender: VoiceGender;
  selected: string;
  onSelect: (value: string) => void;
}) {
  const voices = voicesByGender(gender);
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{label}</Text>
      {voices.map((voice) => (
        <VoiceRow
          key={voice.id}
          profile={voice}
          active={selected === voice.id}
          onPress={() => onSelect(voice.id)}
        />
      ))}
    </View>
  );
}

/** Bottom sheet chọn giọng AI: tự động theo chủ đề, nam, nữ. */
export function VoicePicker({ visible, selected, topicName, onSelect, onClose }: VoicePickerProps) {
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Giọng AI</Text>
              <Text style={styles.subtitle}>Chọn giọng nam/nữ, trầm/cao, truyền cảm</Text>
            </View>
            <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="Đóng chọn giọng">
              <Text style={styles.close}>✕</Text>
            </Pressable>
          </View>

          <ScrollView style={styles.list} contentContainerStyle={{ paddingBottom: Spacing.lg }}>
            <Pressable
              style={({ pressed }) => [
                styles.autoRow,
                selected === AUTO_VOICE && styles.rowActive,
                pressed && { opacity: 0.8 },
              ]}
              onPress={() => onSelect(AUTO_VOICE)}
              accessibilityRole="button"
              accessibilityState={{ selected: selected === AUTO_VOICE }}
            >
              <View style={styles.rowIcon}>
                <Text style={styles.rowEmoji}>✨</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>Tự động theo chủ đề</Text>
                <Text style={styles.rowDesc}>
                  {topicName
                    ? `Đang xem "${topicName}" — mỗi phiên chọn ngẫu nhiên nam/nữ phù hợp chủ đề.`
                    : 'Mỗi phiên chọn ngẫu nhiên nam/nữ phù hợp chủ đề.'}
                </Text>
              </View>
              <Text style={[styles.check, selected === AUTO_VOICE && styles.checkActive]}>
                {selected === AUTO_VOICE ? '✓' : ''}
              </Text>
            </Pressable>

            <GenderSection label="Giọng nam" gender="male" selected={selected} onSelect={onSelect} />
            <GenderSection label="Giọng nữ" gender="female" selected={selected} onSelect={onSelect} />
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: '#000000AA',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
    paddingHorizontal: Spacing.md,
    maxHeight: '86%',
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: Radius.full,
    backgroundColor: Colors.border,
    marginTop: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  title: { color: Colors.text, fontSize: 18, fontWeight: '800' },
  subtitle: { color: Colors.textSecondary, fontSize: 12, marginTop: 2 },
  close: { color: Colors.textSecondary, fontSize: 18, fontWeight: '700' },
  list: { flexGrow: 0, flexShrink: 1 },
  autoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.accent + '55',
    backgroundColor: Colors.surfaceLight,
    marginBottom: Spacing.md,
  },
  section: { marginBottom: Spacing.sm },
  sectionTitle: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    marginTop: Spacing.sm,
    marginBottom: Spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.sm,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: 'transparent',
    marginBottom: 2,
  },
  rowActive: {
    borderColor: Colors.accent,
    backgroundColor: Colors.accent + '14',
  },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowEmoji: { fontSize: 18 },
  rowTitleLine: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  rowTitle: { color: Colors.text, fontSize: 14, fontWeight: '700' },
  rowDesc: { color: Colors.textSecondary, fontSize: 12, marginTop: 2 },
  pitchBadge: {
    backgroundColor: Colors.surfaceLight,
    borderRadius: Radius.full,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  pitchBadgeText: { color: Colors.textSecondary, fontSize: 10, fontWeight: '700' },
  check: { color: 'transparent', fontSize: 16, fontWeight: '900', width: 20, textAlign: 'center' },
  checkActive: { color: Colors.accent },
});
