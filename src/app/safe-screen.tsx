import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Spacing } from '@/constants/theme';

export default function SafeScreen() {
  const now = new Date();
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        <Text style={styles.title}>Máy tính</Text>
        <Text style={styles.result}>{(1234 * 56).toLocaleString('vi-VN')}</Text>
        <Text style={styles.note}>12:34 × 56 = 69.104</Text>
        <Text style={styles.time}>{now.toLocaleTimeString('vi-VN')}</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F5F5F5' },
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.xl },
  title: { fontSize: 24, fontWeight: '700', color: '#222' },
  result: { fontSize: 44, fontWeight: '800', color: '#111', marginTop: Spacing.lg },
  note: { fontSize: 16, color: '#555', marginTop: Spacing.sm },
  time: { fontSize: 12, color: '#888', marginTop: Spacing.xl },
});
