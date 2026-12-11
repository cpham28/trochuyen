import { Pressable, StyleSheet, Text, View, ScrollView, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Colors, Spacing, Radius } from '@/constants/theme';
import { useAppData } from '@/hooks/useAppData';
import { logout } from '@/lib/authService';
import { firebaseReady } from '@/lib/firebase';

/** Trang cá nhân. */
export default function ProfileScreen() {
  const { user, tier, refreshUser } = useAppData();
  const router = useRouter();

  if (!user) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <View style={styles.center}>
          <Text style={styles.emoji}>👤</Text>
          <Text style={styles.title}>Bạn đang dùng thử</Text>
          <View style={styles.limitList}>
            <Text style={styles.limitItem}>⛔ Giới hạn 10 phút mỗi lượt gọi AI</Text>
            <Text style={styles.limitItem}>⛔ Không gặp được người hỗ trợ</Text>
            <Text style={styles.limitItem}>⛔ Không lưu lịch sử trò chuyện</Text>
          </View>
          <Pressable style={styles.cta} onPress={() => router.push('/auth/register')}>
            <Text style={styles.ctaText}>Đăng ký miễn phí</Text>
          </Pressable>
          <Pressable style={styles.alt} onPress={() => router.push('/auth/login')}>
            <Text style={styles.altText}>Đã có tài khoản? Đăng nhập</Text>
          </Pressable>
          <Pressable style={styles.updateLink} onPress={() => router.push('/update')}>
            <Text style={styles.updateLinkText}>📲 Cập nhật ứng dụng</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const onLogout = () => {
    Alert.alert('Đăng xuất', 'Bạn chắc chắn muốn đăng xuất?', [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Đăng xuất',
        style: 'destructive',
        onPress: async () => {
          await logout();
          router.replace('/(tabs)');
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: Spacing.xl }}>
        <View style={styles.header}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{user.displayName?.[0]?.toUpperCase() ?? '?'}</Text>
          </View>
          <Text style={styles.name}>{user.displayName}</Text>
          <Text style={styles.email}>{user.email}</Text>
          {tier === 'vip' ? (
            <View style={styles.vipBadge}>
              <Text style={styles.vipText}>⭐ Thành viên VIP</Text>
            </View>
          ) : (
            <View style={styles.memberBadge}>
              <Text style={styles.memberText}>Thành viên</Text>
            </View>
          )}
        </View>

        {user.role === 'agent' && (
          <View style={styles.agentCard}>
            <Text style={styles.agentTitle}>🎧 Chế độ Agent</Text>
            <Text style={styles.agentCodeLabel}>Mã agent của bạn</Text>
            <Text style={styles.agentCode}>{user.agentCode ?? '—'}</Text>
            <Text style={styles.agentHint}>
              Chia sẻ mã này cho khách quen để họ gọi thẳng cho bạn (VIP).
            </Text>
          </View>
        )}

        <View style={styles.menu}>
          <Pressable style={styles.menuItem} onPress={refreshUser}>
            <Text style={styles.menuText}>🔄 Làm mới thông tin</Text>
          </Pressable>
          <Pressable style={styles.menuItem} onPress={() => router.push('/history')}>
            <Text style={styles.menuText}>🕐 Lịch sử trò chuyện</Text>
          </Pressable>
          <Pressable style={styles.menuItem} onPress={() => router.push('/update')}>
            <Text style={styles.menuText}>📲 Cập nhật ứng dụng</Text>
          </Pressable>
          <Pressable style={[styles.menuItem, styles.logoutItem]} onPress={onLogout}>
            <Text style={[styles.menuText, { color: Colors.danger }]}>🚪 Đăng xuất</Text>
          </Pressable>
        </View>

        {!firebaseReady && (
          <Text style={styles.warn}>
            ⚠️ App chưa cấu hình Firebase — đang chạy chế độ demo.
          </Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  container: { flex: 1, paddingHorizontal: Spacing.md },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: Spacing.xl },
  emoji: { fontSize: 48 },
  title: { color: Colors.text, fontSize: 20, fontWeight: '800', marginTop: Spacing.md },
  limitList: { marginTop: Spacing.md, gap: 6, alignSelf: 'flex-start' },
  limitItem: { color: Colors.textSecondary, fontSize: 14 },
  cta: {
    backgroundColor: Colors.primary,
    borderRadius: Radius.full,
    paddingVertical: 13,
    paddingHorizontal: 40,
    marginTop: Spacing.lg,
  },
  ctaText: { color: '#fff', fontWeight: '800' },
  alt: { marginTop: Spacing.md },
  altText: { color: Colors.textSecondary, fontSize: 13 },
  updateLink: { marginTop: Spacing.lg, paddingVertical: Spacing.sm },
  updateLinkText: { color: Colors.accent, fontSize: 14, fontWeight: '700' },
  header: { alignItems: 'center', paddingTop: Spacing.xl, paddingBottom: Spacing.lg },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 999,
    backgroundColor: Colors.primary + '33',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.primary,
  },
  avatarText: { color: Colors.text, fontSize: 30, fontWeight: '800' },
  name: { color: Colors.text, fontSize: 22, fontWeight: '800', marginTop: Spacing.md },
  email: { color: Colors.textMuted, fontSize: 13, marginTop: 2 },
  vipBadge: {
    backgroundColor: Colors.vip + '22',
    borderWidth: 1,
    borderColor: Colors.vip,
    borderRadius: Radius.full,
    paddingHorizontal: 16,
    paddingVertical: 6,
    marginTop: Spacing.md,
  },
  vipText: { color: Colors.vip, fontWeight: '800', fontSize: 13 },
  memberBadge: {
    backgroundColor: Colors.surfaceLight,
    borderRadius: Radius.full,
    paddingHorizontal: 16,
    paddingVertical: 6,
    marginTop: Spacing.md,
  },
  memberText: { color: Colors.textSecondary, fontWeight: '700', fontSize: 13 },
  agentCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.accent + '55',
    padding: Spacing.lg,
    alignItems: 'center',
  },
  agentTitle: { color: Colors.text, fontSize: 15, fontWeight: '800' },
  agentCodeLabel: { color: Colors.textMuted, fontSize: 11, marginTop: Spacing.md },
  agentCode: { color: Colors.accent, fontSize: 26, fontWeight: '800', letterSpacing: 2, marginTop: 2 },
  agentHint: { color: Colors.textSecondary, fontSize: 12, marginTop: Spacing.sm, textAlign: 'center', lineHeight: 17 },
  menu: { marginTop: Spacing.lg, gap: Spacing.sm },
  menuItem: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
  },
  logoutItem: { borderColor: Colors.danger + '44' },
  menuText: { color: Colors.text, fontSize: 15 },
  warn: { color: Colors.warning, fontSize: 12, textAlign: 'center', marginTop: Spacing.lg },
});
