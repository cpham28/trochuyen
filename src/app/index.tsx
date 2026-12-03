import { useEffect } from 'react';
import { useRouter } from 'expo-router';
import { ActivityIndicator, View, Text, StyleSheet } from 'react-native';
import { useAppData } from '@/hooks/useAppData';
import { Colors } from '@/constants/theme';

/** Màn hình khởi động: điều hướng theo trạng thái đăng nhập. */
export default function BootScreen() {
  const { user, loading } = useAppData();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    // Luôn vào app chính; guest cũng dùng được AI call
    router.replace('/(tabs)');
  }, [loading, user, router]);

  return (
    <View style={styles.container}>
      <Text style={styles.logo}>Trò Chuyện</Text>
      <Text style={styles.tagline}>Lắng nghe mỗi tâm trạng</Text>
      <ActivityIndicator size="large" color={Colors.primary} style={{ marginTop: 24 }} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.background,
    gap: 8,
  },
  logo: {
    fontSize: 40,
    fontWeight: '800',
    color: Colors.text,
  },
  tagline: {
    fontSize: 15,
    color: Colors.textSecondary,
  },
});
