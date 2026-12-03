import { useEffect, useMemo, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Radius, Spacing, formatDuration } from '@/constants/theme';
import { useAppData } from '@/hooks/useAppData';
import {
  findGroupRoom,
  isGroupRoomKind,
  participantsForKind,
  presetForKind,
  type GroupRoomKind,
} from '@/data/groupCall';

/**
 * Màn hình xem trước phòng nhóm (UI-first).
 * Participant là mock; audio nhóm thật sẽ nối ở phase backend.
 */
export default function GroupRoomScreen() {
  const { roomId, kind: kindParam, name: nameParam } = useLocalSearchParams<{
    roomId: string;
    kind?: string;
    name?: string;
  }>();
  const router = useRouter();
  const { tier, loading } = useAppData();

  const room = findGroupRoom(roomId);
  const kind: GroupRoomKind = isGroupRoomKind(kindParam)
    ? kindParam
    : room
      ? room.kind
      : isGroupRoomKind(roomId)
        ? roomId
        : 'friends';

  const preset = presetForKind(kind);
  const participants = useMemo(() => participantsForKind(kind), [kind]);
  const title = (nameParam && nameParam.trim()) || room?.name || `Phòng ${preset.name}`;

  const [muted, setMuted] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setElapsedSec((sec) => sec + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Text style={styles.lockDesc}>Đang tải phòng...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (tier === 'guest') {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Text style={styles.lockEmoji}>🔒</Text>
          <Text style={styles.lockTitle}>Cần đăng nhập để vào phòng</Text>
          <Text style={styles.lockDesc}>
            Tạo tài khoản miễn phí để tham gia phòng nhóm cùng bạn bè, AI và người
            hỗ trợ.
          </Text>
          <Pressable
            style={styles.loginCta}
            onPress={() => router.replace('/auth/login')}
            accessibilityRole="button"
          >
            <Text style={styles.loginCtaText}>Đăng nhập</Text>
          </Pressable>
          <Pressable style={styles.backLink} onPress={() => router.back()}>
            <Text style={styles.backLinkText}>Quay lại</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const invite = () => {
    const code = (room?.id ?? roomId ?? 'phong').replace(/^phong-/, '').toUpperCase();
    Alert.alert('Mời vào phòng', `Chia sẻ mã ${code} để mời mọi người cùng tham gia.`);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Pressable
            onPress={() => router.back()}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="Rời phòng"
          >
            <Text style={styles.headerBack}>✕</Text>
          </Pressable>
          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {preset.emoji} {title}
            </Text>
            <Text style={styles.headerStatus}>
              {participants.length} người · {formatDuration(elapsedSec)}
            </Text>
          </View>
          <View style={styles.liveBadge}>
            <Text style={styles.liveText}>LIVE</Text>
          </View>
        </View>

        <View style={styles.grid}>
          {participants.map((participant) => (
            <View key={participant.id} style={styles.participant}>
              <View
                style={[
                  styles.avatar,
                  {
                    backgroundColor: participant.color + '26',
                    borderColor: participant.color,
                  },
                ]}
              >
                <Text style={styles.avatarEmoji}>{participant.emoji}</Text>
              </View>
              <Text style={styles.participantName} numberOfLines={1}>
                {participant.name}
              </Text>
              <Text
                style={[styles.participantNote, { color: participant.color }]}
                numberOfLines={1}
              >
                {participant.note}
              </Text>
            </View>
          ))}
        </View>

        <Text style={styles.previewNote}>
          Bản xem trước giao diện — audio nhóm sẽ có ở bản cập nhật sau.
        </Text>

        <View style={styles.controls}>
          <Pressable
            style={[styles.ctrlBtn, muted && styles.ctrlBtnActive]}
            onPress={() => setMuted((value) => !value)}
            accessibilityRole="button"
            accessibilityLabel={muted ? 'Bật micro' : 'Tắt micro'}
          >
            <Text style={styles.ctrlEmoji}>{muted ? '🔇' : '🎙️'}</Text>
            <Text style={styles.ctrlLabel}>{muted ? 'Bật mic' : 'Tắt mic'}</Text>
          </Pressable>
          <Pressable
            style={[styles.ctrlBtn, !speakerOn && styles.ctrlBtnActive]}
            onPress={() => setSpeakerOn((value) => !value)}
            accessibilityRole="button"
            accessibilityLabel="Loa"
          >
            <Text style={styles.ctrlEmoji}>{speakerOn ? '🔊' : '📱'}</Text>
            <Text style={styles.ctrlLabel}>Loa</Text>
          </Pressable>
          <Pressable style={styles.ctrlBtn} onPress={invite} accessibilityRole="button">
            <Text style={styles.ctrlEmoji}>➕</Text>
            <Text style={styles.ctrlLabel}>Mời</Text>
          </Pressable>
          <Pressable
            style={[styles.ctrlBtn, styles.hangupBtn]}
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Rời phòng"
          >
            <Text style={styles.ctrlEmoji}>📵</Text>
            <Text style={[styles.ctrlLabel, { color: '#fff' }]}>Rời</Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  container: { flex: 1, justifyContent: 'space-between' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.md,
  },
  headerBack: { color: Colors.textSecondary, fontSize: 20, width: 40 },
  headerCenter: { flex: 1, alignItems: 'center' },
  headerTitle: { color: Colors.text, fontSize: 16, fontWeight: '800' },
  headerStatus: { color: Colors.textMuted, fontSize: 11, marginTop: 2 },
  liveBadge: {
    width: 40,
    alignItems: 'flex-end',
  },
  liveText: { color: Colors.danger, fontSize: 11, fontWeight: '800' },
  grid: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    alignContent: 'center',
    gap: Spacing.lg,
    paddingHorizontal: Spacing.lg,
  },
  participant: { width: '38%', alignItems: 'center' },
  avatar: {
    width: 84,
    height: 84,
    borderRadius: Radius.full,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarEmoji: { fontSize: 36 },
  participantName: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: '700',
    marginTop: Spacing.sm,
    maxWidth: '100%',
  },
  participantNote: { fontSize: 11, marginTop: 2, maxWidth: '100%' },
  previewNote: {
    color: Colors.textMuted,
    fontSize: 11,
    textAlign: 'center',
    paddingHorizontal: Spacing.xl,
    lineHeight: 16,
  },
  controls: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.xl,
    paddingHorizontal: Spacing.md,
  },
  ctrlBtn: {
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: Radius.full,
    width: 68,
    height: 68,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  ctrlBtnActive: { borderColor: Colors.warning, backgroundColor: Colors.warning + '18' },
  hangupBtn: { backgroundColor: Colors.danger, borderColor: Colors.danger },
  ctrlEmoji: { fontSize: 22 },
  ctrlLabel: { color: Colors.textSecondary, fontSize: 10, marginTop: 4 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.xl },
  lockEmoji: { fontSize: 48 },
  lockTitle: { color: Colors.text, fontSize: 18, fontWeight: '800', marginTop: Spacing.md },
  lockDesc: {
    color: Colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: Spacing.sm,
  },
  loginCta: {
    backgroundColor: Colors.group,
    borderRadius: Radius.full,
    paddingVertical: 13,
    paddingHorizontal: 36,
    marginTop: Spacing.lg,
  },
  loginCtaText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  backLink: { marginTop: Spacing.lg },
  backLinkText: { color: Colors.textMuted, fontSize: 13, fontWeight: '700' },
});
