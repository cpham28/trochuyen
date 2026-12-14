import { useEffect, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Colors, Spacing, Radius } from '@/constants/theme';
import { useAppData } from '@/hooks/useAppData';
import { deleteSavedQuote, loadSavedQuotes } from '@/lib/savedQuotesService';
import type { SavedQuote } from '@/types';

export default function SavedQuotesScreen() {
  const { user } = useAppData();
  const router = useRouter();
  const [items, setItems] = useState<SavedQuote[]>([]);
  const [loadedUid, setLoadedUid] = useState<string | null>(null);
  const loading = !!user?.uid && loadedUid !== user.uid;

  useEffect(() => {
    const uid = user?.uid;
    if (!uid) return;
    let alive = true;
    loadSavedQuotes(uid)
      .then((data) => {
        if (alive) {
          setItems(data);
          setLoadedUid(uid);
        }
      })
      .catch(() => { if (alive) setLoadedUid(uid); });
    return () => { alive = false; };
  }, [user?.uid]);

  const remove = (id?: string) => {
    if (!id) return;
    Alert.alert('Xoá câu đã lưu', 'Bạn muốn xoá câu này?', [
      { text: 'Huỷ', style: 'cancel' },
      { text: 'Xoá', style: 'destructive', onPress: async () => { await deleteSavedQuote(id).catch(() => {}); setItems((prev) => prev.filter((x) => x.id !== id)); } },
    ]);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={10}><Text style={styles.back}>←</Text></Pressable>
        <Text style={styles.title}>Câu nói đã lưu</Text>
        <View style={{ width: 24 }} />
      </View>
      {!user ? (
        <View style={styles.center}><Text style={styles.muted}>Đăng nhập để lưu và xem lại câu nói hay.</Text></View>
      ) : loading ? (
        <View style={styles.center}><Text style={styles.muted}>Đang tải...</Text></View>
      ) : items.length === 0 ? (
        <View style={styles.center}><Text style={styles.muted}>Chưa có câu nào. Trong cuộc gọi AI, nhấn giữ một dòng transcript để lưu.</Text></View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item, i) => item.id ?? String(i)}
          contentContainerStyle={{ padding: Spacing.md, gap: Spacing.sm }}
          renderItem={({ item }) => (
            <Pressable style={styles.card} onLongPress={() => remove(item.id)}>
              <Text style={styles.from}>{item.from === 'ai' ? 'AI' : item.from === 'client' ? 'Bạn' : item.from}</Text>
              <Text style={styles.text}>{item.text}</Text>
              <Text style={styles.hint}>Nhấn giữ để xoá</Text>
            </Pressable>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: Spacing.md, borderBottomWidth: 1, borderBottomColor: Colors.border },
  back: { color: Colors.text, fontSize: 22, width: 24 },
  title: { color: Colors.text, fontSize: 17, fontWeight: '800' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.xl },
  muted: { color: Colors.textSecondary, textAlign: 'center', lineHeight: 20 },
  card: { backgroundColor: Colors.surface, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border, padding: Spacing.md },
  from: { color: Colors.accent, fontSize: 12, fontWeight: '700', marginBottom: 4 },
  text: { color: Colors.text, fontSize: 14, lineHeight: 20 },
  hint: { color: Colors.textMuted, fontSize: 10, marginTop: 8 },
});
