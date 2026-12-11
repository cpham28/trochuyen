import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import { Colors, Spacing, Radius } from '@/constants/theme';
import { useAppUpdate } from '@/hooks/useAppUpdate';
import { QrScanner } from '@/components/QrScanner';
import { parseUpdateQr, type UpdateQrPayload } from '@/lib/updateQr';

type Notice = { tone: 'info' | 'success' | 'warning' | 'error'; text: string };

const NOTICE_COLOR: Record<Notice['tone'], string> = {
  info: Colors.accent,
  success: Colors.success,
  warning: Colors.warning,
  error: Colors.danger,
};

/** Màn "Cập nhật ứng dụng": thông tin bản đang chạy, kiểm tra OTA và quét QR. */
export default function UpdateScreen() {
  const router = useRouter();
  const update = useAppUpdate();
  const [scannerOpen, setScannerOpen] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  const busy = update.isChecking || update.isDownloading;

  const promptRestart = (title: string, message: string) => {
    Alert.alert(title, message, [
      { text: 'Để sau', style: 'cancel' },
      {
        text: 'Khởi động lại',
        onPress: () => {
          update.apply().catch(() => {
            Alert.alert(
              'Không thể khởi động lại',
              'Hãy đóng và mở lại ứng dụng thủ công để áp dụng bản cập nhật.',
            );
          });
        },
      },
    ]);
  };

  const runCheck = async (qr?: UpdateQrPayload) => {
    if (!update.enabled) {
      Alert.alert(
        'Không hỗ trợ trong bản này',
        'Cập nhật qua mạng chỉ chạy trên bản cài chính thức (preview/production). Bản đang chạy là dev client hoặc Expo Go.',
      );
      return;
    }

    if (update.isUpdatePending) {
      setNotice({ tone: 'success', text: 'Đã tải xong bản mới. Khởi động lại để áp dụng.' });
      promptRestart(
        'Đã có bản mới sẵn sàng',
        'Ứng dụng đã tải bản cập nhật trước đó. Khởi động lại để dùng bản mới.',
      );
      return;
    }

    if (qr?.rt && update.runtimeVersion && qr.rt !== update.runtimeVersion) {
      Alert.alert(
        'Cần cài bản mới',
        `Mã QR dành cho phiên bản ${qr.rt}, máy bạn đang chạy ${update.runtimeVersion}. Hãy tải và cài APK mới trước khi quét lại.`,
      );
      return;
    }

    if (qr?.ch && update.channel && qr.ch !== update.channel) {
      Alert.alert(
        'Sai kênh cập nhật',
        `Mã QR thuộc kênh "${qr.ch}", máy bạn đang ở kênh "${update.channel}". Bản cài này không nhận được bản cập nhật đó.`,
      );
      return;
    }

    setNotice({ tone: 'info', text: 'Đang kiểm tra bản cập nhật…' });
    const outcome = await update.check();

    switch (outcome.status) {
      case 'ready':
        setNotice({ tone: 'success', text: 'Đã tải xong bản mới. Khởi động lại để áp dụng.' });
        promptRestart(
          'Đã tải bản cập nhật',
          'Ứng dụng cần khởi động lại để dùng bản mới. Thao tác này sẽ kết thúc cuộc trò chuyện đang diễn ra.',
        );
        break;
      case 'rollback':
        setNotice({ tone: 'warning', text: 'Máy chủ yêu cầu quay về bản cài sẵn ban đầu.' });
        promptRestart(
          'Khôi phục bản cài sẵn',
          'Ứng dụng cần khởi động lại để quay về bản gốc trong APK.',
        );
        break;
      case 'up-to-date':
        setNotice({ tone: 'success', text: 'Bạn đang dùng bản mới nhất.' });
        break;
      case 'disabled':
        setNotice({
          tone: 'warning',
          text: 'Bản này không hỗ trợ cập nhật qua mạng (dev client / Expo Go).',
        });
        break;
      case 'busy':
        setNotice({ tone: 'info', text: 'Đang có một lượt kiểm tra khác, thử lại sau giây lát.' });
        break;
      case 'error':
        setNotice({ tone: 'error', text: outcome.message });
        break;
    }
  };

  const onScanned = (raw: string) => {
    setScannerOpen(false);
    const result = parseUpdateQr(raw);
    if (!result.ok) {
      setNotice({ tone: 'error', text: result.reason });
      Alert.alert('Mã QR không hợp lệ', result.reason);
      return;
    }
    if (result.payload.note) {
      setNotice({ tone: 'info', text: `Mã QR: ${result.payload.note}` });
    }
    void runCheck(result.payload);
  };

  const onCheckPress = () => {
    void runCheck();
  };

  const onRestartPress = () => {
    promptRestart(
      'Khởi động lại ứng dụng',
      'Ứng dụng sẽ đóng và mở lại để áp dụng bản đã tải. Bạn chắc chắn?',
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: Spacing.xl }}>
        <View style={styles.header}>
          <Pressable style={styles.backBtn} onPress={() => router.back()} hitSlop={12}>
            <Text style={styles.backText}>‹</Text>
          </Pressable>
          <Text style={styles.title}>📲 Cập nhật ứng dụng</Text>
          <View style={styles.backBtn} />
        </View>

        <View style={styles.card}>
          <InfoRow label="Phiên bản app" value={Constants.expoConfig?.version ?? '—'} />
          <InfoRow label="Runtime" value={update.runtimeVersion ?? '—'} />
          <InfoRow label="Kênh cập nhật" value={update.channel ?? '—'} />
          <InfoRow
            label="Nguồn đang chạy"
            value={update.isEmbeddedLaunch ? 'Bản cài sẵn (APK)' : 'Cập nhật OTA'}
          />
          <InfoRow
            label="Mã bản cập nhật"
            value={update.updateId ? update.updateId.slice(0, 8) : '—'}
          />
          <InfoRow
            label="Áp dụng lúc"
            value={update.createdAt ? formatTime(update.createdAt) : '—'}
          />
        </View>

        {!update.enabled && (
          <View style={[styles.notice, { borderColor: Colors.warning }]}>
            <Text style={[styles.noticeText, { color: Colors.warning }]}>
              Bản đang chạy không hỗ trợ cập nhật qua mạng. Hãy cài APK preview/production để dùng tính
              năng này.
            </Text>
          </View>
        )}

        {update.isUpdatePending && (
          <Pressable style={styles.pendingCard} onPress={onRestartPress}>
            <Text style={styles.pendingTitle}>✅ Đã có bản mới sẵn sàng</Text>
            <Text style={styles.pendingHint}>Bấm để khởi động lại và áp dụng.</Text>
          </Pressable>
        )}

        {notice && (
          <View style={[styles.notice, { borderColor: NOTICE_COLOR[notice.tone] }]}>
            <Text style={[styles.noticeText, { color: NOTICE_COLOR[notice.tone] }]}>{notice.text}</Text>
          </View>
        )}

        {update.isDownloading && (
          <View style={styles.progressCard}>
            <ActivityIndicator color={Colors.accent} />
            <Text style={styles.progressText}>
              Đang tải bản cập nhật… {Math.round(update.downloadProgress * 100)}%
            </Text>
          </View>
        )}

        <Pressable
          style={[styles.primaryBtn, (busy || !update.enabled) && styles.btnDisabled]}
          onPress={onCheckPress}
          disabled={busy || !update.enabled}
        >
          {update.isChecking ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.primaryBtnText}>🔄 Kiểm tra cập nhật</Text>
          )}
        </Pressable>

        <Pressable
          style={[styles.secondaryBtn, busy && styles.btnDisabled]}
          onPress={() => setScannerOpen(true)}
          disabled={busy}
        >
          <Text style={styles.secondaryBtnText}>📷 Quét mã QR để cập nhật</Text>
        </Pressable>

        <Text style={styles.hint}>
          Khi có bản mới, ứng dụng cũng tự kiểm tra mỗi lần mở. Quét QR chỉ để chủ động kiểm tra ngay.
          Bản cập nhật qua mạng chỉ đổi phần giao diện và nội dung; nếu cần thay đổi tính năng hệ
          thống, bạn sẽ phải cài APK mới.
        </Text>
      </ScrollView>

      {scannerOpen && (
        <QrScanner onScanned={onScanned} onClose={() => setScannerOpen(false)} />
      )}
    </SafeAreaView>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

function formatTime(date: Date): string {
  const d = new Date(date);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${String(
    d.getHours(),
  ).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  container: { flex: 1, paddingHorizontal: Spacing.md },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.md,
  },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  backText: { color: Colors.text, fontSize: 28, fontWeight: '700', lineHeight: 30 },
  title: { color: Colors.text, fontSize: 20, fontWeight: '800' },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  infoLabel: { color: Colors.textSecondary, fontSize: 13 },
  infoValue: { color: Colors.text, fontSize: 13, fontWeight: '700', maxWidth: '60%', textAlign: 'right' },
  notice: {
    marginTop: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 1,
    padding: Spacing.md,
  },
  noticeText: { fontSize: 13, lineHeight: 19, fontWeight: '600' },
  pendingCard: {
    marginTop: Spacing.md,
    backgroundColor: Colors.success + '1A',
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.success,
    padding: Spacing.md,
  },
  pendingTitle: { color: Colors.success, fontSize: 15, fontWeight: '800' },
  pendingHint: { color: Colors.textSecondary, fontSize: 13, marginTop: 4 },
  progressCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    marginTop: Spacing.md,
    backgroundColor: Colors.surface,
    borderRadius: Radius.md,
    padding: Spacing.md,
  },
  progressText: { color: Colors.textSecondary, fontSize: 13, flex: 1 },
  primaryBtn: {
    backgroundColor: Colors.primary,
    borderRadius: Radius.full,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: Spacing.lg,
  },
  primaryBtnText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  secondaryBtn: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: Spacing.sm,
  },
  secondaryBtnText: { color: Colors.text, fontWeight: '700', fontSize: 15 },
  btnDisabled: { opacity: 0.5 },
  hint: {
    color: Colors.textMuted,
    fontSize: 12,
    lineHeight: 18,
    marginTop: Spacing.lg,
  },
});
