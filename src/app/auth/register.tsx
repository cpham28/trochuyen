import { useState } from 'react';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, TextInput, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Spacing, Radius } from '@/constants/theme';
import { registerAccount } from '@/lib/authService';
import { firebaseReady } from '@/lib/firebase';
import { humanizeAuthError } from './login';

/** Màn hình đăng ký tài khoản. */
export default function RegisterScreen() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!firebaseReady) {
      setError('App chưa kết nối Firebase. Hỏi đội phát triển để cấu hình.');
      return;
    }
    if (!name.trim()) return setError('Nhập tên hiển thị của bạn.');
    if (!email.trim()) return setError('Nhập email.');
    if (password.length < 6) return setError('Mật khẩu cần tối thiểu 6 ký tự.');
    if (password !== confirm) return setError('Mật khẩu nhập lại không khớp.');
    setBusy(true);
    setError(null);
    try {
      await registerAccount(email.trim(), password, name.trim());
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
        <Text style={styles.logo}>Tạo tài khoản</Text>
        <Text style={styles.tagline}>Miễn phí · gọi không giới hạn · gặp người hỗ trợ</Text>

        <View style={styles.form}>
          <Text style={styles.label}>Tên hiển thị</Text>
          <TextInput
            style={styles.input}
            placeholder="Ví dụ: Minh Anh"
            placeholderTextColor={Colors.textMuted}
            value={name}
            onChangeText={setName}
          />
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
            placeholder="Tối thiểu 6 ký tự"
            placeholderTextColor={Colors.textMuted}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            textContentType="newPassword"
          />
          <Text style={styles.label}>Nhập lại mật khẩu</Text>
          <TextInput
            style={styles.input}
            placeholder="••••••••"
            placeholderTextColor={Colors.textMuted}
            value={confirm}
            onChangeText={setConfirm}
            secureTextEntry
          />
          {error && <Text style={styles.error}>{error}</Text>}
          <Pressable style={styles.cta} onPress={submit} disabled={busy}>
            <Text style={styles.ctaText}>{busy ? 'Đang tạo...' : 'Tạo tài khoản'}</Text>
          </Pressable>
          <Pressable style={styles.alt} onPress={() => router.push('/auth/login')}>
            <Text style={styles.altText}>
              Đã có tài khoản? <Text style={styles.altLink}>Đăng nhập</Text>
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  container: { flex: 1, paddingHorizontal: Spacing.lg },
  logo: { color: Colors.text, fontSize: 30, fontWeight: '800', textAlign: 'center' },
  tagline: { color: Colors.textSecondary, textAlign: 'center', marginTop: 6, fontSize: 13 },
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
});
