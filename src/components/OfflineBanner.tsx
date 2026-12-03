import { StyleSheet, Text, View } from 'react-native';
import { useNetInfo } from '@react-native-community/netinfo';
import { Colors, Spacing } from '@/constants/theme';

/** Banner hiển thị khi thiết bị mất kết nối mạng. */
export function OfflineBanner() {
  const netInfo = useNetInfo();
  if (netInfo.isConnected !== false) return null;
  return (
    <View style={styles.banner}>
      <Text style={styles.text}>⚠️ Mất kết nối mạng. Một số tính năng không hoạt động.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: Colors.danger,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    alignItems: 'center',
  },
  text: { color: '#fff', fontSize: 13, fontWeight: '700' },
});