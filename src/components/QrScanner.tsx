import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, BackHandler, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Colors, Spacing, Radius } from '@/constants/theme';

interface QrScannerProps {
  /** Gọi khi quét được một mã QR (chỉ một lần cho mỗi lần mở máy quét). */
  onScanned: (data: string) => void;
  /** Gọi khi người dùng bấm đóng. */
  onClose: () => void;
}

/**
 * Máy quét QR toàn màn hình. Chỉ quét đúng một mã rồi trả dữ liệu cho màn cha;
 * xử lý đầy đủ các trạng thái quyền camera (chưa hỏi / bị từ chối / từ chối
 * vĩnh viễn) và có đèn pin cho môi trường thiếu sáng.
 */
export function QrScanner({ onScanned, onClose }: QrScannerProps) {
  const [permission, requestPermission] = useCameraPermissions();
  const [torchOn, setTorchOn] = useState(false);
  const handled = useRef(false);

  // Nút back Android đóng máy quét thay vì rời màn "Cập nhật".
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);

  const handleBarcode = useCallback(
    (data: string) => {
      if (handled.current) return;
      handled.current = true;
      onScanned(data);
    },
    [onScanned],
  );

  const renderPermissionGate = () => {
    const deniedForever = permission?.granted === false && permission.canAskAgain === false;
    return (
      <View style={styles.gate}>
        <Text style={styles.gateEmoji}>📷</Text>
        <Text style={styles.gateTitle}>Cần quyền camera</Text>
        <Text style={styles.gateDesc}>
          {deniedForever
            ? 'Bạn đã từ chối quyền camera. Mở Cài đặt để bật lại rồi thử quét mã.'
            : 'Cho phép ứng dụng dùng camera để quét mã QR cập nhật.'}
        </Text>
        <Pressable
          style={styles.gateBtn}
          onPress={() => {
            if (deniedForever) {
              Linking.openSettings().catch(() => {
                Alert.alert('Không mở được Cài đặt', 'Hãy bật quyền camera thủ công trong Cài đặt.');
              });
            } else {
              requestPermission();
            }
          }}
        >
          <Text style={styles.gateBtnText}>
            {deniedForever ? 'Mở Cài đặt' : 'Cho phép camera'}
          </Text>
        </Pressable>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable style={styles.closeBtn} onPress={onClose} hitSlop={12}>
          <Text style={styles.closeText}>✕</Text>
        </Pressable>
        <Text style={styles.title}>Quét mã cập nhật</Text>
        <Pressable
          style={styles.closeBtn}
          onPress={() => setTorchOn((v) => !v)}
          hitSlop={12}
          disabled={!permission?.granted}
        >
          <Text style={[styles.closeText, torchOn && { color: Colors.warning }]}>💡</Text>
        </Pressable>
      </View>

      <View style={styles.body}>
        {!permission ? (
          <View style={styles.gate}>
            <Text style={styles.gateDesc}>Đang kiểm tra quyền camera…</Text>
          </View>
        ) : permission.granted ? (
          <>
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              enableTorch={torchOn}
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={({ data }) => handleBarcode(data)}
            />
            <View style={styles.overlay} pointerEvents="none">
              <View style={styles.frame} />
              <Text style={styles.hint}>Đưa mã QR vào trong khung</Text>
            </View>
          </>
        ) : (
          renderPermissionGate()
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#000' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  closeBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  closeText: { color: '#fff', fontSize: 20, fontWeight: '700' },
  title: { color: '#fff', fontSize: 16, fontWeight: '800' },
  body: { flex: 1, overflow: 'hidden' },
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  frame: {
    width: 240,
    height: 240,
    borderRadius: Radius.lg,
    borderWidth: 3,
    borderColor: Colors.accent,
  },
  hint: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
    marginTop: Spacing.lg,
    backgroundColor: '#00000088',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.full,
  },
  gate: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.xl },
  gateEmoji: { fontSize: 48 },
  gateTitle: { color: '#fff', fontSize: 18, fontWeight: '800', marginTop: Spacing.md },
  gateDesc: {
    color: Colors.textSecondary,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: Spacing.sm,
  },
  gateBtn: {
    backgroundColor: Colors.primary,
    borderRadius: Radius.full,
    paddingVertical: 12,
    paddingHorizontal: 32,
    marginTop: Spacing.lg,
  },
  gateBtnText: { color: '#fff', fontWeight: '800' },
});
