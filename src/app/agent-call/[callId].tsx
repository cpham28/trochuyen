import { useEffect, useState, useRef } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Spacing, Radius, formatDuration } from '@/constants/theme';
import { useAppData } from '@/hooks/useAppData';
import { useAgoraCall } from '@/hooks/useAgoraCall';
import { watchCall, endCall, watchChatMessages, sendChatMessage } from '@/lib/callsService';
import { firebaseReady } from '@/lib/firebase';
import { QuickExitButton } from '@/components/QuickExitButton';
import { createCallReport } from '@/lib/reportsService';
import { recentTranscriptSnapshot } from '@/lib/safety';
import type { CallDoc, ChatMessage } from '@/types';

/**
 * Màn hình cuộc gọi audio với care agent + chat text song song.
 * Dùng chung cho client và agent (agent thấy thêm nút kết thúc).
 */
export default function AgentCallScreen() {
  const { callId } = useLocalSearchParams<{ callId: string }>();
  const router = useRouter();
  const { user } = useAppData();
  const [call, setCall] = useState<CallDoc | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const isAgent = user?.role === 'agent';

  // Lấy thông tin cuộc gọi (để biết channelId và trạng thái)
  useEffect(() => {
    if (!firebaseReady || !callId) return;
    const unsub = watchCall(callId, (c) => {
      setCall(c);
      if (c?.status === 'ended' || c?.status === 'missed') {
        router.replace('/(tabs)');
      }
    });
    return unsub;
  }, [callId, router]);

  const agora = useAgoraCall({
    callId,
    channelId: `tc-${callId}`,
    isAgent,
    onEnded: () => {},
  });

  // Chat text song song — lắng nghe realtime từ Firestore
  useEffect(() => {
    if (!firebaseReady || !callId) return;
    return watchChatMessages(callId, setMessages);
  }, [callId]);

  // Vào kênh Agora khi mở màn hình
  useEffect(() => {
    if (call?.status === 'active' && !agora.joined) {
      agora.join();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [call?.status]);

  const send = () => {
    const trimmed = text.trim();
    if (!trimmed || !callId) return;
    setText('');
    if (!firebaseReady) {
      // Chế độ demo: hiển thị local để thử UI
      setMessages((prev) => [
        ...prev,
        { sender: isAgent ? 'agent' : 'client', text: trimmed, createdAt: Date.now() },
      ]);
      return;
    }
    sendChatMessage(callId, isAgent ? 'agent' : 'client', trimmed).catch(() => {});
  };

  const report = () => {
    if (!callId) return;
    Alert.alert('Báo cáo cuộc gọi', 'Chọn lý do', [
      { text: 'Nội dung không an toàn', onPress: () => submitReport('Nội dung không an toàn') },
      { text: 'Quấy rối / lừa đảo', onPress: () => submitReport('Quấy rối / lừa đảo') },
      { text: 'Hành vi không phù hợp', onPress: () => submitReport('Hành vi không phù hợp') },
      { text: 'Huỷ', style: 'cancel' },
    ]);
  };

  const submitReport = async (reason: string) => {
    try {
      await createCallReport({
        callId,
        callType: 'human',
        reporterUid: user?.uid ?? null,
        reportedUserId: isAgent ? call?.clientId ?? null : call?.agentId ?? null,
        topicId: call?.topicId ?? null,
        reason,
        transcriptSnapshot: recentTranscriptSnapshot((call?.transcript ?? []) as any),
        elapsedSec: agora.elapsedSec,
      });
      Alert.alert('Đã gửi báo cáo', 'Cảm ơn bạn. Chúng tôi sẽ xem xét.');
    } catch {
      Alert.alert('Chưa gửi được', 'Vui lòng thử lại sau.');
    }
  };

  const hangUp = async () => {
    agora.leave();
    if (callId && firebaseReady) {
      await endCall(callId, user?.uid ?? '').catch(() => {});
    }
    router.replace('/(tabs)');
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>
              {isAgent ? `🎧 ${call?.clientName ?? 'Khách'}` : `🎧 ${call?.agentName ?? 'Người hỗ trợ'}`}
            </Text>
            <Text style={styles.status}>
              {agora.error
                ? agora.error
                : agora.remoteJoined
                  ? 'Đang trò chuyện · ' + formatDuration(agora.elapsedSec)
                  : 'Đang kết nối...'}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end', gap: 6 }}>
            <Pressable onPress={report} hitSlop={10}><Text style={{ fontSize: 18 }}>🚩</Text></Pressable>
            <Text style={[styles.timer, { color: Colors.danger }]}>{formatDuration(agora.elapsedSec)}</Text>
          </View>
        </View>

        <View style={styles.chatArea}>
          {messages.length === 0 ? (
            <Text style={styles.hint}>
              💬 Bạn có thể nhắn text song song khi đang gọi — ví dụ gửi số điện thoại, link...
            </Text>
          ) : (
            <FlatList
              ref={listRef}
              data={messages}
              keyExtractor={(_, i) => String(i)}
              contentContainerStyle={{ padding: Spacing.md, gap: Spacing.sm }}
              renderItem={({ item }) => {
                const mine = isAgent ? item.sender === 'agent' : item.sender === 'client';
                return (
                  <View style={[styles.msgBubble, mine ? styles.msgMine : styles.msgOther]}>
                    <Text style={styles.msgText}>{item.text}</Text>
                  </View>
                );
              }}
              onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
            />
          )}
        </View>

        <View style={styles.inputRow}>
          <TextInput
            style={styles.input}
            placeholder="Nhắn tin trong cuộc gọi..."
            placeholderTextColor={Colors.textMuted}
            value={text}
            onChangeText={setText}
            onSubmitEditing={send}
            returnKeyType="send"
          />
          <Pressable style={styles.sendBtn} onPress={send}>
            <Text style={styles.sendBtnText}>Gửi</Text>
          </Pressable>
        </View>

        <View style={styles.controls}>
          <Pressable style={styles.ctrlBtn} onPress={agora.toggleMute}>
            <Text style={styles.ctrlEmoji}>{agora.muted ? '🔇' : '🎙️'}</Text>
            <Text style={styles.ctrlLabel}>{agora.muted ? 'Bật mic' : 'Tắt mic'}</Text>
          </Pressable>
          <Pressable style={styles.ctrlBtn} onPress={agora.toggleSpeaker}>
            <Text style={styles.ctrlEmoji}>{agora.speakerOn ? '🔊' : '📱'}</Text>
            <Text style={styles.ctrlLabel}>Loa</Text>
          </Pressable>
          <Pressable style={[styles.ctrlBtn, styles.hangup]} onPress={hangUp}>
            <Text style={styles.ctrlEmoji}>📵</Text>
            <Text style={[styles.ctrlLabel, { color: '#fff' }]}>Kết thúc</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  title: { color: Colors.text, fontSize: 16, fontWeight: '800' },
  status: { color: Colors.textMuted, fontSize: 12, marginTop: 2 },
  timer: { fontSize: 13, fontWeight: '700' },
  chatArea: { flex: 1, justifyContent: 'center' },
  hint: { color: Colors.textMuted, textAlign: 'center', paddingHorizontal: Spacing.xl, lineHeight: 20 },
  msgBubble: {
    maxWidth: '75%',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: Radius.lg,
  },
  msgMine: { alignSelf: 'flex-end', backgroundColor: Colors.primary },
  msgOther: { alignSelf: 'flex-start', backgroundColor: Colors.surfaceLight },
  msgText: { color: '#fff', fontSize: 14, lineHeight: 19 },
  inputRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  input: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border,
    color: Colors.text,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 14,
  },
  sendBtn: { backgroundColor: Colors.primary, borderRadius: Radius.full, paddingHorizontal: 18, justifyContent: 'center' },
  sendBtnText: { color: '#fff', fontWeight: '800' },
  controls: { flexDirection: 'row', justifyContent: 'center', gap: Spacing.lg, paddingVertical: Spacing.lg },
  ctrlBtn: {
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: Radius.full,
    width: 78,
    height: 78,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  hangup: { backgroundColor: Colors.danger, borderColor: Colors.danger },
  ctrlEmoji: { fontSize: 24 },
  ctrlLabel: { color: Colors.textSecondary, fontSize: 11, marginTop: 4 },
});
