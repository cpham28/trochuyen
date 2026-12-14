import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Colors, Spacing, Radius } from '@/constants/theme';

const MESSAGES = [
  'Bạn không cần phải nói gì cả. Chỉ cần ở đây, hít thở chậm thôi.',
  'Mỗi cảm xúc đều đáng được lắng nghe, kể cả khi bạn chưa muốn chia sẻ.',
  'Bạn đã cố gắng rất nhiều rồi. Nghỉ một chút cũng là một cách chăm sóc bản thân.',
  'Nếu hôm nay nặng nề, hãy cho phép mình đi chậm hơn một nhịp.',
  'Bạn không một mình. Khi sẵn sàng, mình vẫn ở đây để lắng nghe.',
  'Hít vào 4 giây... giữ 4 giây... thở ra 6 giây. Mình làm cùng bạn.',
];

export default function SilentCompanionScreen() {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const [breathing, setBreathing] = useState(false);
  const [phase, setPhase] = useState<'Hít vào' | 'Giữ' | 'Thở ra'>('Hít vào');

  useEffect(() => {
    if (!breathing) return;
    const phases: Array<'Hít vào' | 'Giữ' | 'Thở ra'> = ['Hít vào', 'Giữ', 'Thở ra'];
    let i = 0;
    const t = setInterval(() => { i = (i + 1) % phases.length; setPhase(phases[i]); }, 4000);
    return () => clearInterval(t);
  }, [breathing]);

  const message = useMemo(() => MESSAGES[index % MESSAGES.length], [index]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={10}><Text style={styles.back}>←</Text></Pressable>
        <Text style={styles.title}>Đồng hành thầm</Text>
        <View style={{ width: 24 }} />
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.subtitle}>Không cần nói chuyện. Chỉ cần một khoảng lặng an toàn.</Text>
        <View style={styles.card}>
          <Text style={styles.message}>{message}</Text>
          <Pressable style={styles.nextBtn} onPress={() => setIndex((v) => v + 1)}>
            <Text style={styles.nextBtnText}>Câu khác</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Hít thở nhẹ</Text>
          <Text style={styles.breathPhase}>{breathing ? phase : 'Sẵn sàng?'}</Text>
          <Pressable style={[styles.nextBtn, breathing && styles.stopBtn]} onPress={() => { setBreathing((v) => { const next = !v; if (next) setPhase('Hít vào'); return next; }); }}>
            <Text style={styles.nextBtnText}>{breathing ? 'Dừng' : 'Bắt đầu'}</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Khi bạn sẵn sàng</Text>
          <Pressable style={styles.actionBtn} onPress={() => router.push('/(tabs)')}>
            <Text style={styles.actionText}>Chọn chủ đề để trò chuyện</Text>
          </Pressable>
          <Pressable style={styles.actionBtn} onPress={() => router.push('/choose-agent')}>
            <Text style={styles.actionText}>Gặp người hỗ trợ</Text>
          </Pressable>
        </View>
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
  subtitle: { color: Colors.textSecondary, fontSize: 14, lineHeight: 20 },
  card: { backgroundColor: Colors.surface, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border, padding: Spacing.lg, gap: Spacing.md },
  cardTitle: { color: Colors.text, fontSize: 15, fontWeight: '800' },
  message: { color: Colors.text, fontSize: 18, lineHeight: 28, fontWeight: '600' },
  breathPhase: { color: Colors.accent, fontSize: 28, fontWeight: '800', textAlign: 'center', paddingVertical: Spacing.md },
  nextBtn: { alignSelf: 'flex-start', backgroundColor: Colors.primary, borderRadius: Radius.full, paddingHorizontal: 16, paddingVertical: 10 },
  stopBtn: { backgroundColor: Colors.surfaceLight, borderWidth: 1, borderColor: Colors.border },
  nextBtnText: { color: '#fff', fontWeight: '800' },
  actionBtn: { backgroundColor: Colors.surfaceLight, borderRadius: Radius.md, padding: Spacing.md, borderWidth: 1, borderColor: Colors.border },
  actionText: { color: Colors.text, fontWeight: '700' },
});
