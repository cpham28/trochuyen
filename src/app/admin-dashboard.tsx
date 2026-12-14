import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { collection, getCountFromServer, query, where } from 'firebase/firestore';
import { Colors, Spacing, Radius } from '@/constants/theme';
import { useAppData } from '@/hooks/useAppData';
import { firestore } from '@/lib/firebase';

export default function AdminDashboardScreen() {
  const { user } = useAppData();
  const router = useRouter();
  const [stats, setStats] = useState<{ calls?: number; waiting?: number; reports?: number }>({});

  useEffect(() => {
    const db = firestore();
    if (!db || user?.role !== 'admin') return;
    (async () => {
      try {
        const [calls, waiting, reports] = await Promise.all([
          getCountFromServer(collection(db, 'calls')),
          getCountFromServer(query(collection(db, 'calls'), where('status', '==', 'waiting'))),
          getCountFromServer(query(collection(db, 'reports'), where('status', '==', 'open'))),
        ]);
        setStats({ calls: calls.data().count, waiting: waiting.data().count, reports: reports.data().count });
      } catch {}
    })();
  }, [user?.role]);

  if (!user || user.role !== 'admin') {
    return <SafeAreaView style={styles.safe}><View style={styles.center}><Text style={styles.muted}>Chỉ admin mới xem được dashboard.</Text></View></SafeAreaView>;
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={10}><Text style={styles.back}>←</Text></Pressable>
        <Text style={styles.title}>Admin Dashboard</Text>
        <View style={{ width: 24 }} />
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.card}><Text style={styles.k}>Tổng cuộc gọi</Text><Text style={styles.v}>{stats.calls ?? '—'}</Text></View>
        <View style={styles.card}><Text style={styles.k}>Đang chờ</Text><Text style={styles.v}>{stats.waiting ?? '—'}</Text></View>
        <View style={styles.card}><Text style={styles.k}>Báo cáo mở</Text><Text style={styles.v}>{stats.reports ?? '—'}</Text></View>
        <Text style={styles.note}>Dashboard cơ bản. Để đầy đủ: thêm biểu đồ theo chủ đề/giờ cao điểm, tỷ lệ AI→agent, quản lý agent (online/busy/rating), và moderation queue.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: Spacing.md, borderBottomWidth: 1, borderBottomColor: Colors.border },
  back: { color: Colors.text, fontSize: 22, width: 24 },
  title: { color: Colors.text, fontSize: 17, fontWeight: '800' },
  content: { padding: Spacing.md, gap: Spacing.md },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.xl },
  muted: { color: Colors.textSecondary, textAlign: 'center' },
  card: { backgroundColor: Colors.surface, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border, padding: Spacing.lg },
  k: { color: Colors.textSecondary, fontSize: 13 },
  v: { color: Colors.text, fontSize: 28, fontWeight: '800', marginTop: 6 },
  note: { color: Colors.textMuted, fontSize: 12, lineHeight: 18 },
});
