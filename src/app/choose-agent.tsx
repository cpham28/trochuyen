import { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Spacing, Radius } from '@/constants/theme';
import { useAppData } from '@/hooks/useAppData';
import { listOnlineAgents, findAgentByCode, agentDisplayStatus } from '@/lib/agentsService';
import { createAgentCall } from '@/lib/callsService';
import { firebaseReady } from '@/lib/firebase';
import type { UserProfile } from '@/types';

/**
 * Màn hình "Gặp người hỗ trợ":
 * - VIP: duyệt agent online / nhập mã agent / hàng chờ ưu tiên
 * - Member: hàng chờ chung
 */
export default function ChooseAgentScreen() {
  const { user, tier } = useAppData();
  const router = useRouter();
  const [agents, setAgents] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(firebaseReady);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isVip = tier === 'vip';

  // Guest không được gặp agent — chuyển sang đăng nhập (chống deep-link trực tiếp)
  useEffect(() => {
    if (tier === 'guest') router.replace('/auth/login');
  }, [tier, router]);

  // Tải danh sách agent online — setState chỉ trong callback async (an toàn lint)
  useEffect(() => {
    if (!firebaseReady) return;
    let alive = true;
    listOnlineAgents()
      .then((list) => {
        if (alive) setAgents(list);
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const refresh = async () => {
    if (!firebaseReady) return;
    setLoading(true);
    try {
      setAgents(await listOnlineAgents());
    } catch {
      // bỏ qua
    } finally {
      setLoading(false);
    }
  };

  const enterQueue = async (opts?: { agentId?: string; agentCode?: string; queueType: 'common' | 'vip-private' }) => {
    if (!firebaseReady) {
      setError('Chưa cấu hình Firebase — không thể kết nối người hỗ trợ.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const callId = await createAgentCall({
        clientId: user!.uid,
        clientName: user!.displayName,
        clientVip: isVip,
        guest: false,
        queueType: opts?.queueType ?? 'common',
        requestedAgentId: opts?.agentId ?? null,
        requestedAgentCode: opts?.agentCode ?? null,
      });
      router.replace(`/agent-wait/${callId}`);
    } catch {
      setError('Không vào được hàng chờ. Thử lại.');
    } finally {
      setBusy(false);
    }
  };

  const connectByCode = async () => {
    const normalized = code.trim().toUpperCase();
    if (!normalized) return setError('Nhập mã agent (VD: AG-2048).');
    setBusy(true);
    setError(null);
    try {
      const agent = await findAgentByCode(normalized);
      if (!agent) {
        setError('Không tìm thấy agent với mã này.');
        return;
      }
      await enterQueue({ agentId: agent.uid, agentCode: normalized, queueType: 'vip-private' });
    } catch {
      setError('Không tìm được agent. Thử lại.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={{ paddingBottom: Spacing.xl }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} tintColor={Colors.primary} />}
        keyboardShouldPersistTaps="handled"
      >
        <Pressable style={styles.back} onPress={() => router.back()}>
          <Text style={styles.backText}>← Quay lại</Text>
        </Pressable>

        <Text style={styles.title}>🎧 Gặp người hỗ trợ</Text>
        <Text style={styles.sub}>
          {isVip
            ? 'Bạn là VIP — chọn agent bạn thích hoặc vào hàng chờ ưu tiên'
            : 'Bạn sẽ vào hàng chờ và được kết nối với agent rảnh sớm nhất'}
        </Text>

        {error && <Text style={styles.error}>{error}</Text>}

        {/* Nhập mã agent — chỉ VIP */}
        {isVip && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Tôi có mã agent</Text>
            <Text style={styles.cardSub}>Nhập mã agent (VD: AG-2048) bạn từng trò chuyện</Text>
            <View style={styles.codeRow}>
              <TextInput
                style={styles.codeInput}
                placeholder="AG-2048"
                placeholderTextColor={Colors.textMuted}
                value={code}
                onChangeText={setCode}
                autoCapitalize="characters"
              />
              <Pressable style={styles.codeBtn} onPress={connectByCode} disabled={busy}>
                <Text style={styles.codeBtnText}>Kết nối</Text>
              </Pressable>
            </View>
          </View>
        )}

        {/* Danh sách agent online — chỉ VIP */}
        {isVip && (
          <View style={{ marginTop: Spacing.lg }}>
            <Text style={styles.sectionTitle}>Agent đang trực ({agents.length})</Text>
            {agents.map((agent) => {
              const status = agentDisplayStatus(agent);
              return (
                <Pressable
                  key={agent.uid}
                  style={styles.agentRow}
                  disabled={busy || status === 'offline'}
                  onPress={() =>
                    enterQueue({ agentId: agent.uid, agentCode: agent.agentCode, queueType: 'vip-private' })
                  }
                >
                  <View style={[styles.avatarDot, { backgroundColor: statusColor(status) }]} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.agentName}>{agent.displayName}</Text>
                    <Text style={styles.agentMeta}>
                      {agent.agentCode} · {statusLabel(status)}
                    </Text>
                  </View>
                  <Text style={[styles.connectLabel, { color: Colors.accent }]}>Chọn ›</Text>
                </Pressable>
              );
            })}
            {agents.length === 0 && !loading && (
              <Text style={styles.emptyAgent}>Chưa có agent nào trực tuyến. Vào hàng chờ để được xếp sớm nhất.</Text>
            )}
          </View>
        )}

        {/* Hàng chờ */}
        <View style={[styles.card, { marginTop: Spacing.lg, alignItems: 'center' }]}>
          <Text style={styles.cardTitle}>
            {isVip ? 'Hoặc vào hàng chờ ưu tiên' : 'Vào hàng chờ'}
          </Text>
          <Text style={styles.cardSub}>
            {isVip ? 'Bạn sẽ được ưu tiên trước khách thường' : 'Agent rảnh sẽ nhận cuộc gọi của bạn'}
          </Text>
          <Pressable style={styles.queueCta} onPress={() => enterQueue({ queueType: 'common' })} disabled={busy}>
            <Text style={styles.queueCtaText}>{busy ? 'Đang xử lý...' : '🔊 Vào hàng chờ'}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function statusColor(status: 'online' | 'busy' | 'offline'): string {
  if (status === 'online') return Colors.online;
  if (status === 'busy') return Colors.busy;
  return Colors.offline;
}

function statusLabel(status: 'online' | 'busy' | 'offline'): string {
  if (status === 'online') return 'Rảnh';
  if (status === 'busy') return 'Đang bận — sẽ nối tiếp bạn';
  return 'Offline';
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  container: { flex: 1, paddingHorizontal: Spacing.md },
  back: { paddingVertical: Spacing.sm },
  backText: { color: Colors.textSecondary, fontSize: 14 },
  title: { color: Colors.text, fontSize: 24, fontWeight: '800', marginTop: Spacing.sm },
  sub: { color: Colors.textSecondary, fontSize: 13, marginTop: 4, marginBottom: Spacing.md },
  error: { color: Colors.danger, fontSize: 13, marginBottom: Spacing.sm },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.lg,
    marginTop: Spacing.md,
  },
  cardTitle: { color: Colors.text, fontSize: 15, fontWeight: '800' },
  cardSub: { color: Colors.textMuted, fontSize: 12, marginTop: 2 },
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
  codeBtn: {
    backgroundColor: Colors.primary,
    borderRadius: Radius.md,
    paddingHorizontal: 20,
    justifyContent: 'center',
  },
  codeBtnText: { color: '#fff', fontWeight: '800' },
  sectionTitle: {
    color: Colors.textSecondary,
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: Spacing.sm,
  },
  agentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    gap: Spacing.md,
  },
  avatarDot: { width: 10, height: 10, borderRadius: 999 },
  agentName: { color: Colors.text, fontSize: 14, fontWeight: '700' },
  agentMeta: { color: Colors.textMuted, fontSize: 12, marginTop: 2 },
  connectLabel: { fontSize: 13, fontWeight: '700' },
  emptyAgent: { color: Colors.textMuted, fontSize: 13, lineHeight: 18 },
  queueCta: {
    backgroundColor: Colors.accent,
    borderRadius: Radius.full,
    paddingVertical: 13,
    paddingHorizontal: 36,
    marginTop: Spacing.md,
  },
  queueCtaText: { color: '#062B29', fontWeight: '800' },
});
