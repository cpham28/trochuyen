import { useEffect, useState } from 'react';
import { Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Colors, Spacing, Radius } from '@/constants/theme';
import { useAppData } from '@/hooks/useAppData';
import { loadCallHistoryPage } from '@/lib/callsService';
import type { QueryDocumentSnapshot, DocumentData } from 'firebase/firestore';
import { firebaseReady } from '@/lib/firebase';
import type { CallDoc } from '@/types';

/** Lịch sử cuộc gọi (guest: thông báo hạn chế). */
export default function HistoryScreen() {
  const { user } = useAppData();
  const router = useRouter();
  const [calls, setCalls] = useState<(CallDoc & { id: string })[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [cursor, setCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [selected, setSelected] = useState<(CallDoc & { id: string }) | null>(null);

  // Tải lịch sử khi user đổi — setState chỉ trong callback async (an toàn lint)
  useEffect(() => {
    const uid = user?.uid;
    if (!firebaseReady || !uid) return;
    let alive = true;
    loadCallHistoryPage(uid, null, 20)
      .then(({ items, cursor: c }) => {
        if (alive) {
          setCalls(items);
          setCursor(c);
          setHasMore(!!c && items.length === 20);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [user?.uid]);

  const refresh = async () => {
    if (!firebaseReady || !user) return;
    setLoading(true);
    try {
      const { items, cursor: c } = await loadCallHistoryPage(user.uid, null, 20);
      setCalls(items);
      setCursor(c);
      setHasMore(!!c && items.length === 20);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  const loadMore = async () => {
    if (!firebaseReady || !user || loadingMore || !hasMore || !cursor) return;
    setLoadingMore(true);
    try {
      const { items, cursor: c } = await loadCallHistoryPage(user.uid, cursor, 20);
      setCalls((prev) => [...prev, ...items]);
      setCursor(c);
      setHasMore(!!c && items.length === 20);
    } catch {
      // ignore
    } finally {
      setLoadingMore(false);
    }
  };

  if (!user) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <View style={styles.center}>
          <Text style={styles.lockEmoji}>🔒</Text>
          <Text style={styles.lockTitle}>Lịch sử chỉ dành cho thành viên</Text>
          <Text style={styles.lockDesc}>
            Đăng ký tài khoản để lưu lại các cuộc trò chuyện của bạn
          </Text>
          <Pressable style={styles.cta} onPress={() => router.push('/auth/register')}>
            <Text style={styles.ctaText}>Đăng ký miễn phí</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={{ paddingBottom: Spacing.xl }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} tintColor={Colors.primary} />}
      >
        <Text style={styles.title}>🕐 Lịch sử trò chuyện</Text>
        {calls.length === 0 && !loading && (
          <Text style={styles.empty}>Chưa có cuộc gọi nào. Chọn chủ đề và bắt đầu nhé!</Text>
        )}
        {hasMore && (
          <Pressable style={styles.loadMoreBtn} onPress={loadMore} disabled={loadingMore}>
            <Text style={styles.loadMoreText}>{loadingMore ? 'Đang tải...' : 'Tải thêm'}</Text>
          </Pressable>
        )}
        {calls.map((call) => (
          <Pressable key={call.id} style={styles.row} onPress={() => setSelected(call)}>
            <View style={styles.rowIcon}>
              <Text style={styles.rowEmoji}>{call.type === 'ai' ? '🤖' : '🎧'}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>
                {call.type === 'ai' ? 'Gọi AI' : (call.agentName ?? 'Người hỗ trợ')}
                {call.clientVip && call.type === 'human' ? ' ⭐' : ''}
              </Text>
              <Text style={styles.rowMeta}>
                {call.status === 'waiting'
                  ? 'Đang chờ...'
                  : call.status === 'active'
                    ? 'Đang diễn ra'
                    : call.status === 'missed'
                      ? 'Không ai nhận'
                      : formatCallTime(call.createdAt)}
                {call.durationSec ? ` · ${Math.round(call.durationSec / 60)} phút` : ''}
              </Text>
            </View>
          </Pressable>
        ))}
      </ScrollView>

      <Modal visible={!!selected} animationType="slide" transparent>
        <Pressable style={styles.modalOverlay} onPress={() => setSelected(null)}>
          <Pressable style={styles.modalSheet} onPress={(e) => e.stopPropagation()}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalTitle}>Nội dung cuộc trò chuyện</Text>
            <ScrollView contentContainerStyle={{ padding: Spacing.lg }}>
              {(selected?.transcript ?? []).length === 0 ? (
                <Text style={styles.empty}>Chưa có transcript.</Text>
              ) : (
                (selected?.transcript ?? []).map((t, i) => (
                  <View key={i} style={styles.transcriptRow}>
                    <Text style={styles.transcriptName}>{t.from}</Text>
                    <Text style={styles.transcriptText}>{t.text}</Text>
                  </View>
                ))
              )}
            </ScrollView>
            <Pressable style={styles.modalClose} onPress={() => setSelected(null)}>
              <Text style={styles.modalCloseText}>Đóng</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

function formatCallTime(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${String(
    d.getHours(),
  ).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  container: { flex: 1, paddingHorizontal: Spacing.md },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: Spacing.xl },
  lockEmoji: { fontSize: 48 },
  lockTitle: { color: Colors.text, fontSize: 18, fontWeight: '800', marginTop: Spacing.md },
  lockDesc: { color: Colors.textSecondary, textAlign: 'center', marginTop: Spacing.sm, lineHeight: 20 },
  cta: {
    backgroundColor: Colors.primary,
    borderRadius: Radius.full,
    paddingVertical: 13,
    paddingHorizontal: 36,
    marginTop: Spacing.lg,
  },
  ctaText: { color: '#fff', fontWeight: '800' },
  title: { color: Colors.text, fontSize: 22, fontWeight: '800', marginTop: Spacing.md, marginBottom: Spacing.md },
  empty: { color: Colors.textMuted, textAlign: 'center', marginTop: Spacing.xl, lineHeight: 20 },
  row: {
    flexDirection: 'row',
    gap: Spacing.md,
    backgroundColor: Colors.surface,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    alignItems: 'center',
  },
  rowIcon: {
    width: 40,
    height: 40,
    borderRadius: 999,
    backgroundColor: Colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowEmoji: { fontSize: 20 },
  rowTitle: { color: Colors.text, fontSize: 14, fontWeight: '700' },
  rowMeta: { color: Colors.textMuted, fontSize: 12, marginTop: 2 },
  modalOverlay: { flex: 1, backgroundColor: '#000000AA', justifyContent: 'flex-end' },
  modalSheet: { backgroundColor: Colors.surface, borderTopLeftRadius: Radius.lg, borderTopRightRadius: Radius.lg, maxHeight: '75%', paddingBottom: Spacing.lg },
  modalHandle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 999, backgroundColor: Colors.border, marginTop: Spacing.sm },
  modalTitle: { color: Colors.text, fontSize: 16, fontWeight: '800', textAlign: 'center', paddingTop: Spacing.md },
  transcriptRow: { marginBottom: Spacing.md },
  transcriptName: { color: Colors.textMuted, fontSize: 11, marginBottom: 2, textTransform: 'capitalize' },
  transcriptText: { color: Colors.text, fontSize: 14, lineHeight: 20, backgroundColor: Colors.surfaceLight, paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.md },
  modalClose: { marginHorizontal: Spacing.lg, backgroundColor: Colors.surfaceLight, borderRadius: Radius.full, paddingVertical: 12, alignItems: 'center' },
  modalCloseText: { color: Colors.text, fontWeight: '700' },
  loadMoreBtn: { backgroundColor: Colors.surface, borderRadius: Radius.full, paddingVertical: 12, alignItems: 'center', marginTop: Spacing.md },
  loadMoreText: { color: Colors.text, fontWeight: '700' },
});
