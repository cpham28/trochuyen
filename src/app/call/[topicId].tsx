import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  Alert,
  Animated,
  Easing,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useAnimatedValue,
} from 'react-native';
import type { ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useAppData } from '@/hooks/useAppData';
import { useAiCall, type AiCallPhase } from '@/hooks/useAiCall';
import { useVoicePreference } from '@/hooks/useVoicePreference';
import { useEmotionVoicePreference } from '@/hooks/useEmotionVoicePreference';
import { Colors, Spacing, Radius, formatDuration } from '@/constants/theme';
import { GUEST_CALL_LIMIT_MINUTES } from '@/lib/config';
import { AUTO_VOICE, pickSessionVoice, resolveVoiceProfile } from '@/data/voices';
import { createCallReport } from '@/lib/reportsService';
import { QuickExitButton } from '@/components/QuickExitButton';
import { saveMoodLog } from '@/lib/moodService';
import { saveQuote } from '@/lib/savedQuotesService';
import { CRISIS_HOTLINES, SAFETY_DISCLAIMER, detectSafetyIssue, recentTranscriptSnapshot } from '@/lib/safety';
import type { Topic } from '@/types';

/** Vòng tròn sóng audio khi AI đang nói. */
function PulsingRing({ active, color }: { active: boolean; color: string }) {
  // useAnimatedValue giữ Animated.Value trong ref nội bộ — không truy cập ref khi render
  const scale = useAnimatedValue(1);
  const opacity = useAnimatedValue(0.6);
  useEffect(() => {
    if (!active) {
      scale.setValue(1);
      opacity.setValue(0.6);
      return;
    }
    const loop = Animated.loop(
      Animated.parallel([
        Animated.sequence([
          Animated.timing(scale, {
            toValue: 1.35,
            duration: 900,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(scale, {
            toValue: 1,
            duration: 900,
            easing: Easing.in(Easing.quad),
            useNativeDriver: true,
          }),
        ]),
        Animated.sequence([
          Animated.timing(opacity, {
            toValue: 0,
            duration: 1800,
            easing: Easing.linear,
            useNativeDriver: true,
          }),
        ]),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [active, scale, opacity]);
  return (
    <Animated.View
      style={{
        position: 'absolute',
        width: 150,
        height: 150,
        borderRadius: 999,
        borderWidth: 2,
        borderColor: color,
        transform: [{ scale }],
        opacity,
      }}
    />
  );
}

/** Màn hình cuộc gọi audio với AI theo chủ đề. */
export default function AiCallScreen() {
  const { topicId } = useLocalSearchParams<{ topicId: string }>();
  const { topics, user, deviceId } = useAppData();
  const router = useRouter();
  const topic = topics.find((t) => t.id === topicId);
  const voiceScope = user?.uid ?? (deviceId || undefined);
  const { preference: voicePreference, ready: voiceReady } = useVoicePreference(voiceScope);
  const { emotionVoiceEnabled, ready: emotionReady } = useEmotionVoicePreference(voiceScope);
  // Chọn giọng một lần cho cả phiên: chờ đọc xong preference rồi mới random.
  // Ở chế độ tự động, mỗi cuộc gọi có thể mở lời bằng nam hoặc nữ.
  const voiceProfile = useMemo(
    () =>
      voiceReady
        ? pickSessionVoice(topic, voicePreference)
        : resolveVoiceProfile(topic, voicePreference),
    // Chỉ đổi khi chủ đề / lựa chọn / trạng thái đọc thay đổi — không đổi khi
    // topics refresh hay reconnect trong cùng phiên.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [topic?.id, voicePreference, voiceReady],
  );
  const aiCall = useAiCall({ topic: topic as Topic, user, voiceProfile, emotionVoiceEnabled });
  const [showTranscript, setShowTranscript] = useState(false);
  const [showTimeWarning, setShowTimeWarning] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [showMood, setShowMood] = useState(false);
  const [moodSaved, setMoodSaved] = useState(false);
  const [crisis, setCrisis] = useState<{ reason: string } | null>(null);
  const crisisSeenRef = useRef<string | null>(null);
  const warnedRef = useRef(false);
  const scrollRef = useRef<ScrollViewInstance>(null);

  // Tự bắt đầu cuộc gọi khi vào màn hình (chờ đọc xong lựa chọn giọng/cảm xúc)
  useEffect(() => {
    if (topic && voiceReady && emotionReady && aiCall.phase === 'idle') {
      aiCall.start();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topic?.id, voiceReady, emotionReady]);

  // Hết giờ guest: trạng thái suy xuất từ elapsedSec (không setState trong effect)
  const guestLimitSec = GUEST_CALL_LIMIT_MINUTES * 60;
  const overLimit = !user && aiCall.elapsedSec >= guestLimitSec;
  const [limitDismissed, setLimitDismissed] = useState(false);
  const hungUpRef = useRef(false);
  useEffect(() => {
    if (overLimit && !hungUpRef.current) {
      hungUpRef.current = true;
      aiCall.hangUp().catch(() => {});
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [overLimit]);

  // Cảnh báo trước 60s khi guest sắp hết giờ
  useEffect(() => {
    if (user) return;
    if (aiCall.phase !== 'connected') return;
    const remaining = guestLimitSec - aiCall.elapsedSec;
    if (remaining <= 60 && remaining > 0 && !warnedRef.current) {
      warnedRef.current = true;
      setShowTimeWarning(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    }
  }, [aiCall.elapsedSec, aiCall.phase, user, guestLimitSec]);

  useEffect(() => {
    const last = aiCall.transcripts[aiCall.transcripts.length - 1];
    if (!last?.text) return;
    const finding = detectSafetyIssue(last.text);
    if (finding?.kind === 'crisis') {
      const key = `${finding.reason}:${finding.matchedText ?? ''}`;
      if (crisisSeenRef.current !== key) {
        crisisSeenRef.current = key;
        setCrisis({ reason: finding.reason });
      }
    }
  }, [aiCall.transcripts]);

  const submitReport = async (reason: string) => {
    setShowReport(false);
    if (!topic) return;
    try {
      await createCallReport({
        callId: aiCall.callId ?? `local-${topic?.id ?? 'unknown'}`,
        callType: 'ai',
        reporterUid: user?.uid ?? null,
        reporterDeviceId: deviceId || null,
        topicId: topic.id,
        reason,
        transcriptSnapshot: recentTranscriptSnapshot(aiCall.transcripts as any),
        elapsedSec: aiCall.elapsedSec,
      });
      Alert.alert('Đã gửi báo cáo', 'Cảm ơn bạn. Đội ngũ sẽ xem xét báo cáo này.');
    } catch {
      Alert.alert('Chưa gửi được', 'Không gửi được báo cáo lúc này. Vui lòng thử lại.');
    }
  };

  const finishCall = async () => {
    await aiCall.hangUp().catch(() => {});
    if (!moodSaved) setShowMood(true);
    else router.back();
  };

  const submitMood = async (mood: 'great' | 'okay' | 'sad' | 'anxious' | 'tired') => {
    setMoodSaved(true);
    setShowMood(false);
    try {
      await saveMoodLog({ uid: user?.uid ?? null, deviceId: deviceId || null, callId: aiCall.callId ?? null, topicId: topic?.id ?? null, mood });
    } catch {}
    router.back();
  };

  const onSaveQuote = async (t: { from: 'ai' | 'client'; text: string }) => {
    if (!user?.uid) {
      Alert.alert('Cần đăng nhập', 'Hãy đăng nhập để lưu câu nói hay.');
      return;
    }
    try {
      await saveQuote({ uid: user.uid, callId: aiCall.callId ?? null, topicId: topic?.id ?? null, from: t.from, text: t.text });
      Alert.alert('Đã lưu', 'Đã lưu câu nói vào danh sách của bạn.');
    } catch {
      Alert.alert('Chưa lưu được', 'Vui lòng thử lại.');
    }
  };

  // Cuộn transcript theo
  useEffect(() => {
    scrollRef.current?.scrollToEnd({ animated: true });
  }, [aiCall.transcripts.length]);

  if (!topic) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Text style={styles.errText}>Không tìm thấy chủ đề. Quay lại và thử lại.</Text>
          <Pressable style={styles.backBtn} onPress={() => router.back()}>
            <Text style={styles.backBtnText}>Quay lại</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const phase: AiCallPhase = aiCall.phase;

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <Pressable onPress={finishCall} hitSlop={12}>
            <Text style={styles.headerBack}>✕</Text>
          </Pressable>
          <View style={{ alignItems: 'center', flex: 1 }}>
            <Text style={styles.headerTitle}>
              {topic.emoji} {topic.name}
            </Text>
            <Text style={styles.headerStatus}>
              {phase === 'connecting' && 'Đang kết nối...'}
              {phase === 'connected' &&
                (aiCall.greeting
                  ? 'AI đang chào…'
                  : aiCall.aiSpeaking
                    ? 'AI đang nói'
                    : 'Đang lắng nghe bạn')}
              {phase === 'error' && 'Lỗi kết nối'}
              {phase === 'ended' && 'Cuộc gọi đã kết thúc'}
            </Text>
          </View>
          <View style={styles.headerRight}>
            {!user && phase === 'connected' ? (
              <Text style={[styles.timer, { color: aiRemainingColor(aiCall.elapsedSec, guestLimitSec) }]}>
                {formatDuration(Math.max(0, guestLimitSec - aiCall.elapsedSec))}
              </Text>
            ) : null}
            <Pressable onPress={() => setShowReport(true)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Báo cáo">
              <Text style={styles.reportFlag}>🚩</Text>
            </Pressable>
          </View>
        </View>

        {/* Thân: avatar + sóng */}
        <View style={styles.body}>
          <View style={styles.avatarWrap}>
            {phase === 'connected' && <PulsingRing active={aiCall.aiSpeaking} color={topic.color} />}
            <View style={[styles.avatar, { backgroundColor: topic.color + '26', borderColor: topic.color }]}>
              <Text style={styles.avatarEmoji}>{topic.emoji}</Text>
            </View>
          </View>
          <Text style={styles.callState}>
            {phase === 'connecting' ? '⏳ Đang kết nối với AI...' : formatDuration(aiCall.elapsedSec)}
          </Text>
          <Text style={styles.voiceLabel}>
            🎙️ {voiceProfile.gender === 'male' ? 'Nam' : 'Nữ'} · {voiceProfile.pitchLabel}
            {voicePreference === AUTO_VOICE ? ' · tự động theo chủ đề' : ''}
            {emotionVoiceEnabled ? ' · truyền cảm' : ' · trung tính'}
          </Text>
          {aiCall.error && <Text style={styles.errorText}>{aiCall.error}</Text>}
          {aiCall.demoMode && (
            <Text style={styles.demoBadge}>Chế độ demo — chưa cấu hình AI</Text>
          )}
          <Text style={styles.safetyNote}>{SAFETY_DISCLAIMER}</Text>
        </View>

        {/* Transcript thu gọn (3 dòng mới nhất) */}
        {aiCall.transcripts.length > 0 && phase === 'connected' && (
          <Pressable style={styles.transcriptPeek} onPress={() => setShowTranscript(true)}>
            {aiCall.transcripts.slice(-3).map((t: { from: 'ai' | 'client'; text: string }, i: number) => (
              <Text key={i} style={styles.transcriptPeekText} numberOfLines={2}>
                <Text style={styles.transcriptPeekLabel}>{t.from === 'ai' ? 'AI: ' : 'Bạn: '}</Text>
                {t.text}
              </Text>
            ))}
            <Text style={styles.transcriptMore}>Xem toàn bộ ›</Text>
          </Pressable>
        )}

        {/* Controls */}
        <View style={styles.controls}>
          {phase === 'connected' || phase === 'connecting' ? (
            <>
              <Pressable
                style={[styles.ctrlBtn, aiCall.muted && styles.ctrlBtnActive]}
                onPress={aiCall.toggleMute}
                accessibilityRole="button"
                accessibilityLabel={aiCall.muted ? 'Bật micro' : 'Tắt micro'}
              >
                <Text style={styles.ctrlEmoji}>{aiCall.muted ? '🔇' : '🎙️'}</Text>
                <Text style={styles.ctrlLabel}>{aiCall.muted ? 'Bật mic' : 'Tắt mic'}</Text>
              </Pressable>
              <Pressable
                style={[styles.ctrlBtn, showTranscript && styles.ctrlBtnActive]}
                onPress={() => setShowTranscript(!showTranscript)}
                accessibilityRole="button"
                accessibilityLabel="Phụ đề"
              >
                <Text style={styles.ctrlEmoji}>💬</Text>
                <Text style={styles.ctrlLabel}>Phụ đề</Text>
              </Pressable>
              <Pressable
                style={[styles.ctrlBtn, styles.hangupBtn]}
                onPress={finishCall}
                accessibilityRole="button"
                accessibilityLabel="Kết thúc cuộc gọi"
              >
                <Text style={styles.ctrlEmoji}>📵</Text>
                <Text style={[styles.ctrlLabel, { color: '#fff' }]}>Kết thúc</Text>
              </Pressable>
            </>
          ) : (
            <>
              {phase === 'error' || phase === 'ended' ? (
                <>
                  <Pressable style={styles.recallBtn} onPress={() => aiCall.start()}>
                    <Text style={styles.recallBtnText}>📞 Gọi lại</Text>
                  </Pressable>
                  {user && (
                    <Pressable style={[styles.recallBtn, { backgroundColor: Colors.surfaceLight }]}>
                      <Text style={[styles.recallBtnText, { color: Colors.textSecondary }]}>
                        🎧 Gặp người hỗ trợ
                      </Text>
                    </Pressable>
                  )}
                  <Pressable
                    style={[styles.recallBtn, { backgroundColor: Colors.surfaceLight }]}
                    onPress={() => router.back()}
                  >
                    <Text style={[styles.recallBtnText, { color: Colors.textSecondary }]}>
                      Chọn chủ đề khác
                    </Text>
                  </Pressable>
                </>
              ) : null}
            </>
          )}
        </View>
      </View>

      {/* Modal phụ đề đầy đủ */}
      <Modal visible={showTranscript} animationType="slide" transparent>
        <Pressable style={styles.modalOverlay} onPress={() => setShowTranscript(false)}>
          <Pressable style={styles.modalSheet} onPress={(e) => e.stopPropagation()}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalTitle}>Nội dung cuộc trò chuyện</Text>
            <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ padding: Spacing.lg }}>
              {aiCall.transcripts.map((t, i) => (
                <Pressable
                  key={i}
                  onLongPress={() => onSaveQuote(t)}
                  style={[
                    styles.transcriptRow,
                    t.from === 'ai' ? styles.transcriptRowAi : styles.transcriptRowClient,
                  ]}
                >
                  <Text style={styles.transcriptName}>{t.from === 'ai' ? 'AI' : 'Bạn'}</Text>
                  <Text
                    style={[
                      styles.transcriptText,
                      t.from === 'client' && styles.transcriptTextClient,
                    ]}
                  >
                    {t.text}
                  </Text>
                  <Text style={styles.saveHint}>Nhấn giữ để lưu</Text>
                </Pressable>
              ))}
            </ScrollView>
            <Pressable style={styles.modalClose} onPress={() => setShowTranscript(false)}>
              <Text style={styles.modalCloseText}>Đóng</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Modal cảnh báo sắp hết giờ (guest) */}
      <Modal visible={showTimeWarning} animationType="fade" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.limitModal}>
            <Text style={styles.limitEmoji}>⏰</Text>
            <Text style={styles.limitTitle}>Sắp hết thời gian dùng thử</Text>
            <Text style={styles.limitDesc}>
              Còn khoảng {Math.max(0, guestLimitSec - aiCall.elapsedSec)} giây. Tạo tài khoản để gọi không giới hạn.
            </Text>
            <Pressable style={styles.limitCta} onPress={() => setShowTimeWarning(false)}>
              <Text style={styles.limitCtaText}>Đã hiểu</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Modal hết giờ guest */}
      <Modal visible={overLimit && !limitDismissed} animationType="fade" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.limitModal}>
            <Text style={styles.limitEmoji}>⏰</Text>
            <Text style={styles.limitTitle}>Đã hết thời gian dùng thử</Text>
            <Text style={styles.limitDesc}>
              Tạo tài khoản miễn phí để gọi không giới hạn và gặp người hỗ trợ trực tuyến.
            </Text>
            <Pressable
              style={styles.limitCta}
              onPress={() => {
                setLimitDismissed(true);
                router.replace('/auth/register');
              }}
            >
              <Text style={styles.limitCtaText}>Đăng ký miễn phí</Text>
            </Pressable>
            <Pressable style={{ marginTop: Spacing.md }} onPress={() => setLimitDismissed(true)}>
              <Text style={styles.limitLater}>Để sau</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Modal nhật ký tâm trạng */}
      <Modal visible={showMood} animationType="fade" transparent onRequestClose={() => { setShowMood(false); router.back(); }}>
        <View style={styles.modalOverlay}>
          <View style={styles.limitModal}>
            <Text style={styles.limitEmoji}>💭</Text>
            <Text style={styles.limitTitle}>Sau cuộc trò chuyện, bạn thấy thế nào?</Text>
            <Text style={styles.limitDesc}>Chọn một cảm xúc để lưu lại hành trình của bạn.</Text>
            <View style={styles.moodRow}>
              {[{m:'great',e:'😊',l:'Nhẹ nhõm'},{m:'okay',e:'🙂',l:'Ổn'},{m:'sad',e:'😢',l:'Buồn'},{m:'anxious',e:'😰',l:'Lo lắng'},{m:'tired',e:'😴',l:'Mệt'}].map((x)=> (
                <Pressable key={x.m} style={styles.moodBtn} onPress={() => submitMood(x.m as any)}>
                  <Text style={styles.moodEmoji}>{x.e}</Text>
                  <Text style={styles.moodLabel}>{x.l}</Text>
                </Pressable>
              ))}
            </View>
            <Pressable style={{ marginTop: Spacing.md }} onPress={() => { setShowMood(false); router.back(); }}>
              <Text style={styles.limitLater}>Bỏ qua</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Modal báo cáo */}
      <Modal visible={showReport} animationType="fade" transparent onRequestClose={() => setShowReport(false)}>
        <Pressable style={styles.modalOverlay} onPress={() => setShowReport(false)}>
          <Pressable style={styles.limitModal} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.limitEmoji}>🚩</Text>
            <Text style={styles.limitTitle}>Báo cáo cuộc gọi</Text>
            <Text style={styles.limitDesc}>Chọn lý do để chúng tôi xem xét nhanh hơn.</Text>
            {['Nội dung không an toàn', 'Quấy rối / lừa đảo', 'AI phản hồi không phù hợp', 'Dấu hiệu nguy cấp cần hỗ trợ'].map((reason) => (
              <Pressable key={reason} style={styles.reportReason} onPress={() => submitReport(reason)}>
                <Text style={styles.reportReasonText}>{reason}</Text>
              </Pressable>
            ))}
            <Pressable style={{ marginTop: Spacing.md }} onPress={() => setShowReport(false)}>
              <Text style={styles.limitLater}>Đóng</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Banner nguy cấp */}
      <Modal visible={!!crisis} animationType="fade" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.limitModal}>
            <Text style={styles.limitEmoji}>💛</Text>
            <Text style={styles.limitTitle}>Bạn không đơn độc</Text>
            <Text style={styles.limitDesc}>Nếu bạn đang cảm thấy nguy hiểm hoặc có ý muốn làm hại bản thân, hãy liên hệ hỗ trợ ngay. Bạn có thể nói chuyện với người thật hoặc gọi đường dây hỗ trợ.</Text>
            {CRISIS_HOTLINES.map((h) => (
              <Pressable key={h.phone} style={styles.reportReason} onPress={() => Linking.openURL(`tel:${h.phone}`).catch(() => {})}>
                <Text style={styles.reportReasonText}>{h.label}: {h.phone}</Text>
                <Text style={styles.reportReasonSub}>{h.note}</Text>
              </Pressable>
            ))}
            <Pressable style={[styles.limitCta, { marginTop: Spacing.sm }]} onPress={() => { setCrisis(null); router.push('/choose-agent'); }}>
              <Text style={styles.limitCtaText}>Gặp người hỗ trợ</Text>
            </Pressable>
            <Pressable style={{ marginTop: Spacing.md }} onPress={() => setCrisis(null)}>
              <Text style={styles.limitLater}>Mình ổn, tiếp tục</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function aiRemainingColor(elapsed: number, limitSec: number): string {
  const remain = limitSec - elapsed;
  if (remain > 60) return Colors.textSecondary;
  if (remain > 0) return Colors.warning;
  return Colors.danger;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  container: { flex: 1, justifyContent: 'space-between' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.md,
  },
  headerBack: { color: Colors.textSecondary, fontSize: 20, width: 40 },
  headerTitle: { color: Colors.text, fontSize: 16, fontWeight: '800' },
  headerStatus: { color: Colors.textMuted, fontSize: 11, marginTop: 2 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 56, justifyContent: 'flex-end' },
  reportFlag: { fontSize: 18 },
  timer: { fontSize: 13, fontWeight: '700', textAlign: 'right' },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  avatarWrap: {
    width: 150,
    height: 150,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: {
    width: 120,
    height: 120,
    borderRadius: 999,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarEmoji: { fontSize: 52 },
  callState: { color: Colors.textSecondary, fontSize: 15, marginTop: Spacing.lg },
  voiceLabel: { color: Colors.textMuted, fontSize: 12, marginTop: 6 },
  errorText: { color: Colors.danger, marginTop: Spacing.sm, paddingHorizontal: Spacing.lg, textAlign: 'center' },
  transcriptPeek: {
    marginHorizontal: Spacing.md,
    backgroundColor: Colors.surface,
    borderRadius: Radius.md,
    padding: Spacing.md,
    gap: 2,
  },
  transcriptPeekText: { color: Colors.text, fontSize: 14, lineHeight: 19 },
  transcriptPeekLabel: { color: Colors.accent, fontWeight: '800' },
  transcriptMore: { color: Colors.primary, fontSize: 12, marginTop: 6, fontWeight: '700' },
  demoBadge: {
    color: Colors.warning,
    fontSize: 12,
    marginTop: Spacing.sm,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: Colors.warning + '55',
    borderRadius: Radius.sm,
    overflow: 'hidden',
  },
  controls: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing.lg,
    paddingVertical: Spacing.xl,
  },
  ctrlBtn: {
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: Radius.full,
    width: 84,
    height: 84,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  ctrlBtnActive: { borderColor: Colors.warning, backgroundColor: Colors.warning + '18' },
  hangupBtn: { backgroundColor: Colors.danger, borderColor: Colors.danger },
  ctrlEmoji: { fontSize: 26 },
  ctrlLabel: { color: Colors.textSecondary, fontSize: 11, marginTop: 4 },
  recallBtn: {
    backgroundColor: Colors.primary,
    borderRadius: Radius.full,
    paddingVertical: 14,
    paddingHorizontal: 32,
  },
  recallBtnText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  errText: { color: Colors.textSecondary, textAlign: 'center', padding: Spacing.lg },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  backBtn: {
    marginTop: Spacing.md,
    backgroundColor: Colors.surface,
    paddingVertical: 10,
    paddingHorizontal: 24,
    borderRadius: Radius.full,
  },
  backBtnText: { color: Colors.text, fontWeight: '700' },
  modalOverlay: {
    flex: 1,
    backgroundColor: '#000000AA',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
    maxHeight: '70%',
    paddingBottom: Spacing.lg,
  },
  modalHandle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 999,
    backgroundColor: Colors.border,
    marginTop: Spacing.sm,
  },
  modalTitle: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
    paddingTop: Spacing.md,
  },
  transcriptRow: { marginBottom: Spacing.md },
  transcriptRowAi: { alignItems: 'flex-start' },
  transcriptRowClient: { alignItems: 'flex-end' },
  transcriptName: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 4,
  },
  transcriptText: {
    color: Colors.text,
    fontSize: 15,
    lineHeight: 22,
    backgroundColor: Colors.surfaceLight,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: Radius.md,
    maxWidth: '88%',
  },
  transcriptTextClient: { backgroundColor: Colors.primary + '26' },
  modalClose: {
    marginHorizontal: Spacing.lg,
    backgroundColor: Colors.surfaceLight,
    borderRadius: Radius.full,
    paddingVertical: 12,
    alignItems: 'center',
  },
  modalCloseText: { color: Colors.text, fontWeight: '700' },
  limitModal: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    margin: Spacing.lg,
    padding: Spacing.xl,
    alignItems: 'center',
  },
  limitEmoji: { fontSize: 48 },
  limitTitle: { color: Colors.text, fontSize: 18, fontWeight: '800', marginTop: Spacing.md },
  limitDesc: {
    color: Colors.textSecondary,
    fontSize: 14,
    textAlign: 'center',
    marginTop: Spacing.sm,
    lineHeight: 20,
  },
  limitCta: {
    backgroundColor: Colors.primary,
    borderRadius: Radius.full,
    paddingVertical: 14,
    paddingHorizontal: 40,
    marginTop: Spacing.lg,
  },
  limitCtaText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  limitLater: { color: Colors.textMuted, fontSize: 14 },
  safetyNote: { color: Colors.textMuted, fontSize: 11, textAlign: 'center', paddingHorizontal: Spacing.xl, marginTop: Spacing.sm, lineHeight: 16 },
  reportReason: { alignSelf: 'stretch', backgroundColor: Colors.surfaceLight, borderRadius: Radius.md, paddingVertical: 12, paddingHorizontal: 14, marginTop: Spacing.sm },
  reportReasonText: { color: Colors.text, fontSize: 14, fontWeight: '700' },
  reportReasonSub: { color: Colors.textSecondary, fontSize: 11, marginTop: 2 },
  moodRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: Spacing.sm, marginTop: Spacing.sm },
  moodBtn: { alignItems: 'center', width: 64, paddingVertical: 8, borderRadius: Radius.md, backgroundColor: Colors.surfaceLight },
  moodEmoji: { fontSize: 24 },
  moodLabel: { color: Colors.textSecondary, fontSize: 10, marginTop: 4, textAlign: 'center' },
  saveHint: { color: Colors.textMuted, fontSize: 10, marginTop: 4 },
});
