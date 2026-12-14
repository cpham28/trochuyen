import { useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Colors, Spacing, Radius } from '@/constants/theme';
import { useAppData } from '@/hooks/useAppData';
import { logout } from '@/lib/authService';
import { firebaseReady, firestore } from '@/lib/firebase';
import { VIETNAM_HOTLINES, HOTLINES_DISCLAIMER } from '@/data/hotlines';
import { getNoSaveTranscript, setNoSaveTranscript } from '@/lib/privacySettings';
import { clearUserMemory, loadUserMemory, saveUserMemory } from '@/lib/memoryService';
import { deleteField, doc, getDocs, query, collection, where, writeBatch, updateDoc } from 'firebase/firestore';

/** Trang cá nhân. */
export default function ProfileScreen() {
  const { user, tier, refreshUser } = useAppData();
  const router = useRouter();
  const [memoryEnabled, setMemoryEnabled] = useState<boolean | null>(null);
  const [nickname, setNickname] = useState('');
  const [concerns, setConcerns] = useState('');
  const [memoryLoaded, setMemoryLoaded] = useState(false);
  const [noSaveTranscript, setNoSaveTranscriptState] = useState(false);
  const [privacyLoaded, setPrivacyLoaded] = useState(false);

  const loadMemory = async () => {
    if (!user?.uid) return;
    const mem = await loadUserMemory(user.uid);
    setMemoryEnabled(!!mem?.enabled);
    setNickname(mem?.nickname ?? '');
    setConcerns(mem?.concerns ?? '');
    setMemoryLoaded(true);
  };

  if (user?.uid && !memoryLoaded) {
    // fire-and-forget load once
    loadMemory().catch(() => setMemoryLoaded(true));
  }
  if (!privacyLoaded) {
    setPrivacyLoaded(true);
    getNoSaveTranscript().then(setNoSaveTranscriptState).catch(() => {});
  }

  const onSaveMemory = async () => {
    if (!user?.uid) return;
    await saveUserMemory(user.uid, { enabled: !!memoryEnabled, nickname: nickname.trim(), concerns: concerns.trim() });
    Alert.alert('Đã lưu', 'AI sẽ dùng thông tin này để trò chuyện phù hợp hơn (khi bạn bật ghi nhớ).');
  };

  const onForgetMe = async () => {
    if (!user?.uid) return;
    Alert.alert('Quên tôi', 'Xoá bộ nhớ AI về bạn?', [
      { text: 'Huỷ', style: 'cancel' },
      {
        text: 'Xoá',
        style: 'destructive',
        onPress: async () => {
          await clearUserMemory(user.uid);
          setMemoryEnabled(false);
          setNickname('');
          setConcerns('');
          Alert.alert('Đã xoá', 'AI sẽ không còn dùng bộ nhớ cũ.');
        },
      },
    ]);
  };

  const onDeleteMyData = async () => {
    Alert.alert(
      'Xoá dữ liệu của tôi',
      'Sẽ xoá bộ nhớ AI, nhật ký tâm trạng/câu đã lưu (trên máy và Firestore nếu có). Tài khoản đăng nhập sẽ được đăng xuất. Bạn chắc chắn?',
      [
        { text: 'Huỷ', style: 'cancel' },
        {
          text: 'Xoá dữ liệu',
          style: 'destructive',
          onPress: async () => {
            try {
              const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith('trochuyen.'));
              if (keys.length) await AsyncStorage.multiRemove(keys);
              const db = firestore();
              if (db && user?.uid) {
                await clearUserMemory(user.uid).catch(() => {});
                // delete mood logs / saved quotes owned by user (rules allow)
                for (const colName of ['moodLogs', 'savedQuotes']) {
                  const snap = await getDocs(query(collection(db, colName), where('uid', '==', user.uid)));
                  const batch = writeBatch(db);
                  snap.docs.forEach((d) => batch.delete(d.ref));
                  if (!snap.empty) await batch.commit();
                }
                // anonymize profile basics (keep auth account)
                await updateDoc(doc(db, 'users', user.uid), { displayName: 'Người dùng đã xoá', specialties: [], isOnline: false, isBusy: false, activeCallId: null, agentCode: deleteField() }).catch(() => {});
              }
              await logout().catch(() => {});
              router.replace('/(tabs)');
              Alert.alert('Đã xoá', 'Dữ liệu trên thiết bị đã được xoá. Một số bản ghi máy chủ có thể cần xử lý thêm theo chính sách lưu trữ.');
            } catch {
              Alert.alert('Lỗi', 'Không xoá được hết dữ liệu. Vui lòng thử lại.');
            }
          },
        },
      ],
    );
  };

  if (!user) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <View style={styles.center}>
          <Text style={styles.emoji}>👤</Text>
          <Text style={styles.title}>Bạn đang dùng thử</Text>
          <View style={styles.limitList}>
            <Text style={styles.limitItem}>• Giới hạn 10 phút mỗi lượt gọi AI</Text>
            <Text style={styles.limitItem}>• Không gặp được người hỗ trợ</Text>
            <Text style={styles.limitItem}>• Không lưu lịch sử trò chuyện</Text>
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
      { text: 'Huỷ', style: 'cancel' },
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
              <Text style={styles.vipText}>★ Thành viên VIP</Text>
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

        <View style={styles.card}>
          <Text style={styles.cardTitle}>?? ???ng d?y h? tr? (Vi?t Nam)</Text>
          <Text style={styles.cardDesc}>{HOTLINES_DISCLAIMER}</Text>
          {VIETNAM_HOTLINES.map((h) => (
            <Pressable key={h.phone + h.name} style={styles.hotlineRow} onPress={() => Linking.openURL(`tel:${h.phone}`).catch(() => {})}>
              <Text style={styles.hotlineName}>{h.name}</Text>
              <Text style={styles.hotlinePhone}>{h.phone} ? {h.hours}</Text>
              <Text style={styles.hotlineNote}>{h.note}</Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>🧠 Bộ nhớ AI (tuỳ chọn)</Text>
          <Text style={styles.cardDesc}>AI chỉ nhớ những gì bạn cho phép. Bạn có thể xoá bất cứ lúc nào.</Text>
          <Pressable style={styles.toggleRow} onPress={() => setMemoryEnabled((v) => !v)}>
            <Text style={styles.menuText}>{memoryEnabled ? '✅ Đang bật ghi nhớ' : '⬜ Tắt ghi nhớ'}</Text>
          </Pressable>
          <TextInput style={styles.input} placeholder="Tên bạn muốn AI gọi" placeholderTextColor={Colors.textMuted} value={nickname} onChangeText={setNickname} />
          <TextInput style={[styles.input, { minHeight: 70 }]} placeholder="Bạn đang lo lắng điều gì? (tuỳ chọn)" placeholderTextColor={Colors.textMuted} value={concerns} onChangeText={setConcerns} multiline />
          <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
            <Pressable style={[styles.smallBtn, { flex: 1 }]} onPress={onSaveMemory}><Text style={styles.smallBtnText}>Lưu</Text></Pressable>
            <Pressable style={[styles.smallBtn, { flex: 1, borderColor: Colors.danger + '55' }]} onPress={onForgetMe}><Text style={[styles.smallBtnText, { color: Colors.danger }]}>Quên tôi</Text></Pressable>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>🔒 Quyền riêng tư</Text>
          <Text style={styles.cardDesc}>• Transcript có thể được lưu để bạn xem lại (khi có tài khoản).{'\n'}• Bạn có thể xoá dữ liệu của mình.{'\n'}• Cuộc gọi AI không thay thế chuyên gia sức khỏe tâm thần.{'\n'}• Báo cáo vi phạm được lưu để xử lý an toàn.</Text>
          <Pressable style={[styles.menuItem, styles.logoutItem]} onPress={onDeleteMyData}>
            <Text style={[styles.menuText, { color: Colors.danger }]}>Xoá dữ liệu của tôi</Text>
          </Pressable>
        </View>

        <View style={styles.menu}>
          <Pressable style={styles.menuItem} onPress={refreshUser}>
            <Text style={styles.menuText}>🔄 Làm mới thông tin</Text>
          </Pressable>
          <Pressable style={styles.menuItem} onPress={() => router.push('/history')}>
            <Text style={styles.menuText}>🕐 Lịch sử trò chuyện</Text>
          </Pressable>
          <Pressable style={styles.menuItem} onPress={() => router.push('/saved-quotes' as never)}>
            <Text style={styles.menuText}>💬 Câu nói đã lưu</Text>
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
  cta: { backgroundColor: Colors.primary, borderRadius: Radius.full, paddingVertical: 13, paddingHorizontal: 40, marginTop: Spacing.lg },
  ctaText: { color: '#fff', fontWeight: '800' },
  alt: { marginTop: Spacing.md },
  altText: { color: Colors.textSecondary, fontSize: 13 },
  updateLink: { marginTop: Spacing.lg, paddingVertical: Spacing.sm },
  updateLinkText: { color: Colors.accent, fontSize: 14, fontWeight: '700' },
  header: { alignItems: 'center', paddingTop: Spacing.xl, paddingBottom: Spacing.lg },
  avatar: { width: 80, height: 80, borderRadius: 999, backgroundColor: Colors.primary + '33', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: Colors.primary },
  avatarText: { color: Colors.text, fontSize: 30, fontWeight: '800' },
  name: { color: Colors.text, fontSize: 22, fontWeight: '800', marginTop: Spacing.md },
  email: { color: Colors.textMuted, fontSize: 13, marginTop: 2 },
  vipBadge: { backgroundColor: Colors.vip + '22', borderWidth: 1, borderColor: Colors.vip, borderRadius: Radius.full, paddingHorizontal: 16, paddingVertical: 6, marginTop: Spacing.md },
  vipText: { color: Colors.vip, fontWeight: '800', fontSize: 13 },
  memberBadge: { backgroundColor: Colors.surfaceLight, borderRadius: Radius.full, paddingHorizontal: 16, paddingVertical: 6, marginTop: Spacing.md },
  memberText: { color: Colors.textSecondary, fontWeight: '700', fontSize: 13 },
  agentCard: { backgroundColor: Colors.surface, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.accent + '55', padding: Spacing.lg, alignItems: 'center' },
  agentTitle: { color: Colors.text, fontSize: 15, fontWeight: '800' },
  agentCodeLabel: { color: Colors.textMuted, fontSize: 11, marginTop: Spacing.md },
  agentCode: { color: Colors.accent, fontSize: 26, fontWeight: '800', letterSpacing: 2, marginTop: 2 },
  agentHint: { color: Colors.textSecondary, fontSize: 12, marginTop: Spacing.sm, textAlign: 'center', lineHeight: 17 },
  menu: { marginTop: Spacing.lg, gap: Spacing.sm },
  menuItem: { backgroundColor: Colors.surface, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border, padding: Spacing.md },
  logoutItem: { borderColor: Colors.danger + '44' },
  menuText: { color: Colors.text, fontSize: 15 },
  warn: { color: Colors.warning, fontSize: 12, textAlign: 'center', marginTop: Spacing.lg },
  card: { backgroundColor: Colors.surface, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border, padding: Spacing.md, marginTop: Spacing.md, gap: Spacing.sm },
  cardTitle: { color: Colors.text, fontSize: 15, fontWeight: '800' },
  cardDesc: { color: Colors.textSecondary, fontSize: 12, lineHeight: 18 },
  toggleRow: { paddingVertical: 4 },
  input: { backgroundColor: Colors.surfaceLight, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border, color: Colors.text, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  smallBtn: { borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, paddingVertical: 10, alignItems: 'center', backgroundColor: Colors.surfaceLight },
  smallBtnText: { color: Colors.text, fontWeight: '700' },
  hotlineRow: { backgroundColor: Colors.surfaceLight, borderRadius: Radius.md, padding: Spacing.sm, borderWidth: 1, borderColor: Colors.border },
  hotlineName: { color: Colors.text, fontWeight: '700', fontSize: 13 },
  hotlinePhone: { color: Colors.accent, fontWeight: '700', marginTop: 2, fontSize: 13 },
  hotlineNote: { color: Colors.textSecondary, fontSize: 11, marginTop: 2 },
});
