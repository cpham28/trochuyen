import { useState } from 'react';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, TextInput, View, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Spacing, Radius } from '@/constants/theme';
import { loginAccount } from '@/lib/authService';
import { firebaseReady } from '@/lib/firebase';

/** Màn hình đăng nhập. */
export default function LoginScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!firebaseReady) {
      setError('App chưa kết nối Firebase. Hỏi đội phát triển để cấu hình.');
      return;
    }
    if (!email || !password) {
      setError('Nhập email và mật khẩu.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await loginAccount(email.trim(), password);
      router.replace('/(tabs)');
    } catch (e) {
      setError(humanizeAuthError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.logo}>Trò Chuyện</Text>
        <Text style={styles.tagline}>Đăng nhập để tiếp tục</Text>

        <View style={styles.form}>
          <Text style={styles.label}>Email</Text>
          <TextInput
            style={styles.input}
            placeholder="ban@email.com"
            placeholderTextColor={Colors.textMuted}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            textContentType="emailAddress"
          />
          <Text style={styles.label}>Mật khẩu</Text>
          <TextInput
            style={styles.input}
            placeholder="••••••••"
            placeholderTextColor={Colors.textMuted}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            textContentType="password"
          />
          {error && <Text style={styles.error}>{error}</Text>}
          <Pressable style={styles.cta} onPress={submit} disabled={busy}>
            <Text style={styles.ctaText}>{busy ? 'Đang xử lý...' : 'Đăng nhập'}</Text>
          </Pressable>
          <Pressable style={styles.alt} onPress={() => router.push('/auth/register')}>
            <Text style={styles.altText}>
              Chưa có tài khoản? <Text style={styles.altLink}>Đăng ký</Text>
            </Text>
          </Pressable>
          <Pressable style={styles.back} onPress={() => router.back()}>
            <Text style={styles.backText}>← Dùng thử không đăng nhập</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

/** Chuyển lỗi Firebase Auth sang thông điệp tiếng Việt thân thiện. */
export function humanizeAuthError(e: unknown): string {
  const code = (e as { code?: string })?.code ?? '';
  if (code.includes('invalid-credential') || code.includes('wrong-password'))
    return 'Email hoặc mật khẩu không đúng.';
  if (code.includes('user-not-found')) return 'Không tìm thấy tài khoản này.';
  if (code.includes('too-many-requests')) return 'Bạn thử quá nhiều lần. Thử lại sau.';
  if (code.includes('network')) return 'Lỗi mạng. Kiểm tra kết nối Internet.';
  return 'Không đăng nhập được. Thử lại sau.';
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  container: { flex: 1, paddingHorizontal: Spacing.lg },
  logo: { color: Colors.text, fontSize: 34, fontWeight: '800', textAlign: 'center' },
  tagline: { color: Colors.textSecondary, textAlign: 'center', marginTop: 6 },
  form: { marginTop: Spacing.xl, gap: 4 },
  label: { color: Colors.textSecondary, fontSize: 13, fontWeight: '600', marginTop: Spacing.md },
  input: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    color: Colors.text,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
    marginTop: 6,
  },
  error: { color: Colors.danger, fontSize: 13, marginTop: Spacing.sm },
  cta: {
    backgroundColor: Colors.primary,
    borderRadius: Radius.full,
    alignItems: 'center',
    paddingVertical: 15,
    marginTop: Spacing.lg,
  },
  ctaText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  alt: { alignItems: 'center', marginTop: Spacing.lg },
  altText: { color: Colors.textSecondary, fontSize: 14 },
  altLink: { color: Colors.primary, fontWeight: '700' },
  back: { alignItems: 'center', marginTop: Spacing.xl },
  backText: { color: Colors.textMuted, fontSize: 13 },
});
