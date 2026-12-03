import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Colors, Radius, Spacing } from '@/constants/theme';
import {
  GROUP_PRESETS,
  GROUP_ROOMS,
  presetForKind,
  type GroupRoomKind,
} from '@/data/groupCall';

interface GroupCallPanelProps {
  isGuest: boolean;
  onLogin: () => void;
  onOpenRoom: (roomId: string) => void;
  onJoinByCode: (code: string) => void;
}

/**
 * Nội dung chế độ Call Nhóm: tạo phòng theo 3 kiểu, tham gia bằng mã,
 * và danh sách phòng đang mở (mock — backend sẽ nối sau).
 */
export function GroupCallPanel({
  isGuest,
  onLogin,
  onOpenRoom,
  onJoinByCode,
}: GroupCallPanelProps) {
  const [selectedKind, setSelectedKind] = useState<GroupRoomKind>('friends');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const preset = presetForKind(selectedKind);

  if (isGuest) {
    return (
      <View style={styles.lockCard}>
        <Text style={styles.lockEmoji}>🔒</Text>
        <Text style={styles.lockTitle}>Call Nhóm cần tài khoản</Text>
        <Text style={styles.lockDesc}>
          Đăng nhập miễn phí để tạo phòng, mời bạn bè và trò chuyện cùng AI trong
          cùng một cuộc gọi.
        </Text>
        <Pressable style={styles.lockCta} onPress={onLogin} accessibilityRole="button">
          <Text style={styles.lockCtaText}>Đăng nhập miễn phí</Text>
        </Pressable>
      </View>
    );
  }

  const join = () => {
    const normalized = code.trim();
    if (!normalized) {
      setError('Nhập mã phòng để tham gia.');
      return;
    }
    setError(null);
    onJoinByCode(normalized);
  };

  return (
    <View>
      {/* Tạo phòng */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Tạo phòng nhóm</Text>
        <Text style={styles.cardSub}>Chọn kiểu phòng rồi mời mọi người cùng tham gia</Text>

        <View style={styles.presetList}>
          {GROUP_PRESETS.map((item) => {
            const active = item.kind === selectedKind;
            return (
              <Pressable
                key={item.kind}
                onPress={() => setSelectedKind(item.kind)}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`${item.name}. ${item.description}`}
                style={[
                  styles.presetRow,
                  active && { borderColor: item.color, backgroundColor: item.color + '12' },
                ]}
              >
                <View style={[styles.presetIcon, { backgroundColor: item.color + '22' }]}>
                  <Text style={styles.presetEmoji}>{item.emoji}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.presetName}>{item.name}</Text>
                  <Text style={styles.presetDesc}>{item.description}</Text>
                </View>
                <View style={[styles.radio, active && { borderColor: item.color }]}>
                  {active && <View style={[styles.radioDot, { backgroundColor: item.color }]} />}
                </View>
              </Pressable>
            );
          })}
        </View>

        <Pressable
          style={({ pressed }) => [styles.createBtn, pressed && { opacity: 0.85 }]}
          onPress={() => onOpenRoom(selectedKind)}
          accessibilityRole="button"
          accessibilityLabel={`Tạo phòng ${preset.name}`}
        >
          <Text style={styles.createBtnText}>＋ Tạo phòng {preset.name}</Text>
        </Pressable>
      </View>

      {/* Tham gia bằng mã */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Tham gia bằng mã</Text>
        <Text style={styles.cardSub}>Nhập mã phòng bạn được mời</Text>
        <View style={styles.codeRow}>
          <TextInput
            style={styles.codeInput}
            placeholder="VD: TAMSU"
            placeholderTextColor={Colors.textMuted}
            value={code}
            onChangeText={(value) => {
              setCode(value);
              if (error) setError(null);
            }}
            autoCapitalize="characters"
            autoCorrect={false}
            onSubmitEditing={join}
            returnKeyType="go"
          />
          <Pressable style={styles.joinBtn} onPress={join} accessibilityRole="button">
            <Text style={styles.joinBtnText}>Vào</Text>
          </Pressable>
        </View>
        {error && <Text style={styles.error}>{error}</Text>}
      </View>

      {/* Phòng đang mở */}
      <View style={{ marginTop: Spacing.lg }}>
        <Text style={styles.sectionTitle}>Phòng đang mở</Text>
        {GROUP_ROOMS.map((room) => {
          const roomPreset = presetForKind(room.kind);
          return (
            <Pressable
              key={room.id}
              style={({ pressed }) => [styles.roomRow, pressed && { opacity: 0.85 }]}
              onPress={() => onOpenRoom(room.id)}
              accessibilityRole="button"
              accessibilityLabel={`${room.name}, ${room.memberCount} trên ${room.maxMembers} người`}
            >
              <View style={[styles.roomIcon, { backgroundColor: roomPreset.color + '22' }]}>
                <Text style={styles.roomEmoji}>{roomPreset.emoji}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.roomName} numberOfLines={1}>
                  {room.name}
                </Text>
                <Text style={styles.roomMeta}>
                  {roomPreset.name} · {room.memberCount}/{room.maxMembers} người
                </Text>
              </View>
              {room.live && (
                <View style={styles.livePill}>
                  <Text style={styles.livePillText}>LIVE</Text>
                </View>
              )}
              <Text style={styles.roomEnter}>Vào ›</Text>
            </Pressable>
          );
        })}
        {GROUP_ROOMS.length === 0 && (
          <Text style={styles.empty}>Chưa có phòng nào — tạo phòng đầu tiên.</Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.lg,
    marginTop: Spacing.lg,
  },
  cardTitle: { color: Colors.text, fontSize: 15, fontWeight: '800' },
  cardSub: { color: Colors.textMuted, fontSize: 12, marginTop: 2 },
  presetList: { marginTop: Spacing.md, gap: Spacing.sm },
  presetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    backgroundColor: Colors.surfaceLight,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
  },
  presetIcon: {
    width: 38,
    height: 38,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetEmoji: { fontSize: 19 },
  presetName: { color: Colors.text, fontSize: 14, fontWeight: '700' },
  presetDesc: { color: Colors.textMuted, fontSize: 12, marginTop: 2 },
  radio: {
    width: 20,
    height: 20,
    borderRadius: Radius.full,
    borderWidth: 2,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: 10, height: 10, borderRadius: Radius.full },
  createBtn: {
    backgroundColor: Colors.group,
    borderRadius: Radius.full,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: Spacing.md,
  },
  createBtnText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  codeRow: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.md },
  codeInput: {
    flex: 1,
    backgroundColor: Colors.surfaceLight,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    color: Colors.text,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    letterSpacing: 1,
  },
  joinBtn: {
    backgroundColor: Colors.group,
    borderRadius: Radius.md,
    paddingHorizontal: 22,
    justifyContent: 'center',
  },
  joinBtnText: { color: '#fff', fontWeight: '800' },
  error: { color: Colors.danger, fontSize: 12, marginTop: Spacing.sm },
  sectionTitle: {
    color: Colors.textSecondary,
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: Spacing.sm,
  },
  roomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    backgroundColor: Colors.surface,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
  },
  roomIcon: {
    width: 42,
    height: 42,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roomEmoji: { fontSize: 20 },
  roomName: { color: Colors.text, fontSize: 14, fontWeight: '700' },
  roomMeta: { color: Colors.textMuted, fontSize: 12, marginTop: 2 },
  livePill: {
    backgroundColor: Colors.danger + '22',
    borderRadius: Radius.full,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  livePillText: { color: Colors.danger, fontSize: 10, fontWeight: '800' },
  roomEnter: { color: Colors.group, fontSize: 13, fontWeight: '700' },
  empty: { color: Colors.textMuted, fontSize: 13, lineHeight: 18 },
  lockCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.group + '55',
    padding: Spacing.xl,
    marginTop: Spacing.lg,
    alignItems: 'center',
  },
  lockEmoji: { fontSize: 44 },
  lockTitle: { color: Colors.text, fontSize: 18, fontWeight: '800', marginTop: Spacing.md },
  lockDesc: {
    color: Colors.textSecondary,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: Spacing.sm,
  },
  lockCta: {
    backgroundColor: Colors.group,
    borderRadius: Radius.full,
    paddingVertical: 13,
    paddingHorizontal: 32,
    marginTop: Spacing.lg,
  },
  lockCtaText: { color: '#fff', fontWeight: '800', fontSize: 14 },
});
