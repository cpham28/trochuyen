import { useEffect, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
  useAnimatedValue,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Spacing, Radius } from '@/constants/theme';
import { watchCall, cancelWaitingCall, getQueuePosition } from '@/lib/callsService';
import { firebaseReady } from '@/lib/firebase';
import { QUEUE_TIMEOUT_MINUTES } from '@/lib/config';
import type { CallDoc } from '@/types';

/** Vòng tròn "đang chờ" pulse. */
function WaitingPulse() {
  const scale = useAnimatedValue(1);
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(scale, {
          toValue: 1.4,
          duration: 1200,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: 1,
          duration: 1200,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [scale]);
  return (
    <Animated.View
      style={{
        width: 130,
        height: 130,
        borderRadius: 999,
        borderWidth: 2,
        borderColor: Colors.accent,
        transform: [{ scale }],
        opacity: 0.5,
      }}
    />
  );
}

/** Màn hình hàng chờ gặp agent. */
export default function AgentWaitScreen() {
  const { callId } = useLocalSearchParams<{ callId: string }>();
  const router = useRouter();
  const [call, setCall] = useState<CallDoc | null>(null);
  const [queuePos, setQueuePos] = useState(1);
  const [waitSec, setWaitSec] = useState(0);

  // Lắng nghe cuộc gọi realtime
  useEffect(() => {
    if (!firebaseReady || !callId) return;
    const unsub = watchCall(callId, (c) => {
      setCall(c);
      if (c?.status === 'active') {
        // Agent đã nhận → chuyển sang màn hình gọi
        router.replace(`/agent-call/${callId}`);
      }
      if (c?.status === 'missed' || c?.status === 'ended') {
        router.replace('/(tabs)');
      }
    });
    return unsub;
  }, [callId, router]);

  // Vị trí hàng chờ + đồng hồ chờ
  useEffect(() => {
    const load = () => getQueuePosition(callId).then(setQueuePos).catch(() => {});
    load();
    const timer = setInterval(() => {
      setWaitSec((s) => s + 1);
      load();
    }, 1000);
    return () => clearInterval(timer);
  }, [callId]);

  // Fallback client-side: nếu chờ quá lâu thì tự hủy (phòng khi scheduled cleanup chưa chạy)
  useEffect(() => {
    if (!firebaseReady || !callId) return;
    const t = setTimeout(() => {
      cancelWaitingCall(callId).catch(() => {});
      router.replace('/(tabs)');
    }, QUEUE_TIMEOUT_MINUTES * 60 * 1000);
    return () => clearTimeout(t);
  }, [callId, router]);

  const cancel = async () => {
    if (callId) await cancelWaitingCall(callId).catch(() => {});
    router.replace('/(tabs)');
  };

  const requestedAgent = call?.requestedAgentCode || call?.requestedAgentId;

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        <Text style={styles.title}>🎧 Đang chờ người hỗ trợ</Text>

        <View style={styles.pulseWrap}>
          <WaitingPulse />
          <View style={styles.emojiCircle}>
            <Text style={styles.emoji}>🤝</Text>
          </View>
        </View>

        {requestedAgent ? (
          <Text style={styles.detail}>
            Đang chờ agent {call?.requestedAgentCode ?? ''} nhận cuộc gọi
          </Text>
        ) : (
          <Text style={styles.detail}>
            Bạn đang ở vị trí <Text style={{ color: Colors.text, fontWeight: '800' }}>#{queuePos}</Text> trong hàng chờ
          </Text>
        )}
        <Text style={styles.sub}>
          {call?.clientVip ? '⭐ Hàng chờ ưu tiên VIP' : 'Agent rảnh sẽ nhận ngay khi có thể'}
        </Text>
        <Text style={styles.timer}>{formatWait(waitSec)}</Text>

        <Pressable style={styles.cancelBtn} onPress={cancel}>
          <Text style={styles.cancelText}>Hủy và quay lại</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

function formatWait(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.xl },
  title: { color: Colors.text, fontSize: 20, fontWeight: '800' },
  pulseWrap: { width: 150, height: 150, alignItems: 'center', justifyContent: 'center', marginVertical: Spacing.xl },
  emojiCircle: {
    position: 'absolute',
    width: 100,
    height: 100,
    borderRadius: 999,
    backgroundColor: Colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emoji: { fontSize: 40 },
  detail: { color: Colors.textSecondary, fontSize: 15, textAlign: 'center', lineHeight: 22 },
  sub: { color: Colors.textMuted, fontSize: 13, marginTop: Spacing.sm, textAlign: 'center' },
  timer: { color: Colors.textMuted, fontSize: 13, marginTop: Spacing.md },
  cancelBtn: {
    marginTop: Spacing.xl,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.full,
    paddingVertical: 12,
    paddingHorizontal: 32,
  },
  cancelText: { color: Colors.danger, fontWeight: '700' },
});
