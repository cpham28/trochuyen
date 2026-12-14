import { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Spacing, Radius } from '@/constants/theme';
import { useAppData } from '@/hooks/useAppData';
import { watchAgentQueue, acceptCall } from '@/lib/callsService';
import { setAgentOnline } from '@/lib/agentsService';
import { firebaseReady } from '@/lib/firebase';
import type { CallDoc } from '@/types';

/** Chế độ Agent: danh sách khách đang chờ + trạng thái online của mình. */
export default function AgentConsoleScreen() {
  const { user } = useAppData();
  const router = useRouter();
  const [calls, setCalls] = useState<(CallDoc & { id: string })[]>([]);
  const [toggleBusy, setToggleBusy] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const uid = user?.uid;
    const role = user?.role;
    if (!firebaseReady || role !== 'agent' || !uid) return;
    const unsub = watchAgentQueue({ uid }, setCalls, () => setCalls([]));
    return unsub;
  }, [user?.uid, user?.role]);

  // Trạng thái trực tuyến lấy từ profile (profile listener đồng bộ realtime)
  const online = user?.isOnline === true;

  const toggleOnline = async () => {
    if (!user || toggleBusy) return;
    if (!firebaseReady) return; // chế độ demo — chưa có Firestore
    setToggleBusy(true);
    try {
      await setAgentOnline(user.uid, !online);
      // Heartbeat + profile listener sẽ cập nhật lại trạng thái hiển thị
    } catch {
      // nếu lỗi, trạng thái giữ nguyên — user bấm lại
    } finally {
      setToggleBusy(false);
    }
  };

  const accept = async (callId: string) => {
    if (!user || busy) return;
    setBusy(true);
    try {
      const ok = await acceptCall(callId, user);
      if (ok) router.push(`/agent-call/${callId}`);
    } finally {
      setBusy(false);
    }
  };

  if (!user || user.role !== 'agent') {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Text style={styles.noAccess}>Tài khoản của bạn không có quyền agent.</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (user.agentStatus === 'pending' || user.agentStatus === 'suspended') {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Text style={styles.noAccess}>
            {user.agentStatus === 'pending'
              ? 'T?i kho?n agent ?ang ch? duy?t/x?c minh. Vui l?ng ho?n t?t ??o t?o tr??c khi nh?n cu?c g?i.'
              : 'T?i kho?n agent ?ang b? t?m kho?. Vui l?ng li?n h? qu?n tr? vi?n.'}
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>🎧 Agent Console</Text>
        <Text style={styles.code}>Mã của bạn: {user.agentCode ?? '—'}</Text>
      </View>

      {/* Online toggle — ghi vào Firestore, heartbeat giữ lastSeen */}
      <View style={styles.onlineRow}>
        <View style={[styles.dot, { backgroundColor: online ? Colors.online : Colors.offline }]} />
        <Text style={styles.onlineText}>{online ? 'Bạn đang trực tuyến' : 'Bạn đang offline'}</Text>
        <Pressable
          style={[styles.onlineBtn, { backgroundColor: online ? Colors.surfaceLight : Colors.accent }]}
          onPress={toggleOnline}
          disabled={toggleBusy}
        >
          <Text style={[styles.onlineBtnText, { color: online ? Colors.textSecondary : '#062B29' }]}>
            {online ? 'Nghỉ trực' : 'Bật trực tuyến'}
          </Text>
        </Pressable>
      </View>

      <Text style={styles.sectionTitle}>Khách đang chờ ({calls.length})</Text>

      {calls.length === 0 ? (
        <View style={styles.center}>
          <Text style={styles.empty}>Không có khách nào đang chờ.</Text>
        </View>
      ) : (
        <View style={{ paddingHorizontal: Spacing.md, gap: Spacing.sm }}>
          {calls.map((call) => (
            <Pressable
              key={call.id}
              style={[styles.callRow, call.clientVip && styles.vipRow]}
              onPress={() => accept(call.id)}
              disabled={busy}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.callName}>
                  {call.clientVip ? '⭐ ' : ''}
                  {call.clientName}
                  {call.guest ? ' (khách)' : ''}
                </Text>
                <Text style={styles.callMeta}>
                  {call.requestedAgentCode
                    ? `Chỉ định bạn (${call.requestedAgentCode})`
                    : call.queueType === 'vip-private'
                      ? 'VIP · hàng chờ riêng'
                      : 'Hàng chờ chung'}
                  {' · ' + waitLabel(call.createdAt)}
                </Text>
              </View>
              <Text style={styles.acceptLabel}>Nhận ›</Text>
            </Pressable>
          ))}
        </View>
      )}
    </SafeAreaView>
  );
}

function waitLabel(createdAt: number): string {
  const sec = Math.max(0, Math.round((Date.now() - createdAt) / 1000));
  if (sec < 60) return `${sec}s trước`;
  return `${Math.floor(sec / 60)} phút trước`;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  header: { padding: Spacing.md, borderBottomWidth: 1, borderBottomColor: Colors.border },
  title: { color: Colors.text, fontSize: 20, fontWeight: '800' },
  code: { color: Colors.textSecondary, fontSize: 12, marginTop: 2 },
  onlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.md,
  },
  dot: { width: 10, height: 10, borderRadius: 999 },
  onlineText: { flex: 1, color: Colors.textSecondary, fontSize: 14 },
  onlineBtn: { borderRadius: Radius.full, paddingVertical: 8, paddingHorizontal: 16 },
  onlineBtnText: { fontWeight: '800', fontSize: 13 },
  sectionTitle: {
    color: Colors.textSecondary,
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  callRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
  },
  vipRow: { borderColor: Colors.vip + '66' },
  callName: { color: Colors.text, fontSize: 15, fontWeight: '700' },
  callMeta: { color: Colors.textMuted, fontSize: 12, marginTop: 2 },
  acceptLabel: { color: Colors.accent, fontWeight: '800' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  empty: { color: Colors.textMuted },
  noAccess: { color: Colors.textSecondary, paddingHorizontal: Spacing.xl, textAlign: 'center' },
});
