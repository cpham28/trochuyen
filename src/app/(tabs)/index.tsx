import { useEffect, useMemo, useState, type ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import {
  Animated,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
  useAnimatedValue,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppData } from '@/hooks/useAppData';
import { Colors, Spacing, Radius } from '@/constants/theme';
import { loadTopics } from '@/lib/topicsService';
import { CallModeCards, type CallMode } from '@/components/CallModeCards';
import { GroupCallPanel } from '@/components/GroupCallPanel';
import { VoicePicker } from '@/components/VoicePicker';
import { useVoicePreference } from '@/hooks/useVoicePreference';
import { useEmotionVoicePreference } from '@/hooks/useEmotionVoicePreference';
import { AUTO_VOICE, getVoiceProfile, resolveVoiceProfile } from '@/data/voices';
import type { Topic } from '@/types';

/** Fade nhẹ khi đổi giữa Call Cá nhân và Call Nhóm. */
function FadeIn({ trigger, children }: { trigger: string; children: ReactNode }) {
  const opacity = useAnimatedValue(1);
  useEffect(() => {
    opacity.setValue(0.35);
    Animated.timing(opacity, {
      toValue: 1,
      duration: 200,
      useNativeDriver: true,
    }).start();
  }, [trigger, opacity]);
  return <Animated.View style={{ opacity }}>{children}</Animated.View>;
}

/** Trang chủ: chọn chế độ gọi (Cá nhân / Nhóm) và chủ đề trò chuyện. */
export default function HomeScreen() {
  const { user, tier, topics, loading, refreshUser, deviceId } = useAppData();
  const router = useRouter();
  const [refreshing, setRefreshing] = useState(false);
  const [mode, setMode] = useState<CallMode>('personal');
  const [voicePickerOpen, setVoicePickerOpen] = useState(false);
  const [todayCount, setTodayCount] = useState(0);
  const voiceScope = user?.uid ?? (deviceId || undefined);
  const { preference, setPreference } = useVoicePreference(voiceScope);
  const { emotionVoiceEnabled, setEmotionVoiceEnabled } = useEmotionVoicePreference(voiceScope);
  const selectedVoice = getVoiceProfile(preference);
  const voiceLabel =
    preference === AUTO_VOICE || !selectedVoice
      ? 'Tự động · đúng giọng mặc định của từng chủ đề'
      : `${selectedVoice.name} · ${selectedVoice.pitchLabel}`;

  const groups = useMemo(() => {
    const map = new Map<string, Topic[]>();
    for (const t of topics) {
      const list = map.get(t.group) ?? [];
      list.push(t);
      map.set(t.group, list);
    }
    return Array.from(map.entries());
  }, [topics]);

  const suggestion = useMemo(() => {
    const hour = new Date().getHours();
    const pick = (id: string) => topics.find((t) => t.id === id) ?? null;
    if (hour >= 22 || hour < 5) return { label: 'Đêm muộn rồi, bạn có muốn tâm sự nhẹ nhàng?', topic: pick('buon') ?? pick('tinh-yeu') ?? topics[0] ?? null };
    if (hour < 10) return { label: 'Bắt đầu ngày mới với một cuộc trò chuyện tích cực?', topic: pick('vui') ?? topics[0] ?? null };
    if (hour < 17) return { label: 'Giữa ngày, bạn muốn chia sẻ về công việc hay học tập?', topic: pick('nghe-nghiep') ?? pick('hoc-tap') ?? topics[0] ?? null };
    return { label: 'Buổi tối, muốn thư giãn hay tâm sự một chút?', topic: pick('gia-dinh') ?? pick('tinh-yeu') ?? topics[0] ?? null };
  }, [topics]);

  const onRefresh = async () => {
    setRefreshing(true);
    refreshUser();
    await loadTopics().catch(() => {});
    setRefreshing(false);
  };

  useEffect(() => {
    const key = `trochuyen.dailyCalls.${new Date().toISOString().slice(0,10)}`;
    AsyncStorage.getItem(key).then((v) => setTodayCount(Number(v || 0))).catch(() => {});
  }, []);

  const openTopic = (topic: Topic) => {
    const key = `trochuyen.dailyCalls.${new Date().toISOString().slice(0,10)}`;
    const next = todayCount + 1;
    setTodayCount(next);
    AsyncStorage.setItem(key, String(next)).catch(() => {});
    router.push(`/call/${topic.id}`);
  };

  const openGroupRoom = (roomId: string) => {
    router.push({ pathname: '/group/[roomId]', params: { roomId } });
  };

  const joinGroupByCode = (code: string) => {
    router.push({
      pathname: '/group/[roomId]',
      params: {
        roomId: code.toLowerCase(),
        kind: 'friends',
        name: `Phòng ${code.toUpperCase()}`,
      },
    });
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={{ paddingBottom: Spacing.xl }}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={Colors.primary}
          />
        }
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.hello}>
              {user ? `Xin chào, ${user.displayName}` : 'Chào mừng!'}
            </Text>
            <Text style={styles.sub}>
              {tier === 'guest' && 'Chưa đăng nhập · giới hạn 10 phút/lượt'}
              {tier === 'member' && 'Thành viên · không giới hạn thời gian'}
              {tier === 'vip' && '⭐ VIP · chọn được agent yêu thích'}
            </Text>
          </View>
          <Pressable
            style={tier === 'vip' ? styles.vipBadge : styles.guestBadge}
            onPress={() => router.push(tier === 'guest' ? '/auth/login' : '/profile')}
          >
            <Text style={tier === 'vip' ? styles.vipBadgeText : styles.guestBadgeText}>
              {tier === 'guest' ? 'Đăng nhập' : tier === 'vip' ? 'VIP' : 'Thành viên'}
            </Text>
          </Pressable>
        </View>

        {/* Chọn chế độ gọi */}
        {todayCount >= 2 && (
          <View style={styles.careCard}>
            <Text style={styles.careText}>H?m nay b?n ?? tr? chuy?n {todayCount} l?n, h?y ngh? ng?i m?t ch?t nh? ??</Text>
          </View>
        )}

        <Pressable style={styles.silentCard} onPress={() => router.push('/silent-companion' as never)}>
          <Text style={styles.suggestionKicker}>??ng h?nh th?m</Text>
          <Text style={styles.suggestionText}>Kh?ng c?n n?i g? ? ch? c?n ? ??y m?t ch?t ??</Text>
        </Pressable>

        {mode === 'personal' && suggestion.topic && (
          <Pressable style={styles.suggestionCard} onPress={() => openTopic(suggestion.topic!)}>
            <Text style={styles.suggestionKicker}>Gợi ý cho bạn</Text>
            <Text style={styles.suggestionText}>{suggestion.label}</Text>
            <Text style={styles.suggestionTopic}>{suggestion.topic.emoji} {suggestion.topic.name} →</Text>
          </Pressable>
        )}

        <CallModeCards mode={mode} onChange={setMode} />

        {mode === 'personal' ? (
          <FadeIn trigger="personal">
            {/* Gặp người hỗ trợ — gọn, đặt ngay dưới thẻ chế độ */}
            <Pressable
              style={({ pressed }) => [styles.supportCard, pressed && { opacity: 0.85 }]}
              onPress={() => router.push(tier === 'guest' ? '/auth/login' : '/choose-agent')}
              accessibilityRole="button"
              accessibilityLabel="Gặp người hỗ trợ trực tuyến"
            >
              <View style={styles.supportIcon}>
                <Text style={styles.supportEmoji}>🎧</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.supportTitle}>Gặp người hỗ trợ</Text>
                <Text style={styles.supportDesc}>Care agent thật sự lắng nghe bạn</Text>
              </View>
              <Text style={styles.supportCtaText}>
                {tier === 'guest' ? 'Đăng nhập' : 'Gọi ›'}
              </Text>
            </Pressable>

            <Text style={styles.sectionTitle}>Chọn chủ đề trò chuyện</Text>
            <Text style={styles.sectionSub}>
              Gọi audio với AI có tính cách riêng cho từng chủ đề
            </Text>

            <Pressable
              style={({ pressed }) => [styles.voiceCard, pressed && { opacity: 0.85 }]}
              onPress={() => setVoicePickerOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Chọn giọng AI"
            >
              <View style={styles.voiceIcon}>
                <Text style={styles.voiceEmoji}>🎙️</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.voiceTitle}>Giọng AI</Text>
                <Text style={styles.voiceDesc}>{voiceLabel}</Text>
              </View>
              <Text style={styles.voiceCta}>Đổi ›</Text>
            </Pressable>

            <View style={styles.voiceCard}>
              <View style={styles.voiceIcon}>
                <Text style={styles.voiceEmoji}>💫</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.voiceTitle}>Giọng cảm xúc</Text>
                <Text style={styles.voiceDesc}>
                  {emotionVoiceEnabled ? 'Truyền cảm, nhấn nhá tự nhiên' : 'Bình tĩnh, đều và trung tính hơn'}
                </Text>
              </View>
              <Switch
                value={emotionVoiceEnabled}
                onValueChange={setEmotionVoiceEnabled}
                trackColor={{ false: Colors.border, true: Colors.accent + '88' }}
                thumbColor={emotionVoiceEnabled ? Colors.accent : Colors.textMuted}
                accessibilityLabel="Bật giọng cảm xúc"
                accessibilityRole="switch"
              />
            </View>

            {loading && topics.length === 0 && (
              <Text style={styles.empty}>Đang tải chủ đề...</Text>
            )}

            {groups.map(([group, groupTopics]) => (
              <View key={group} style={styles.group}>
                <Text style={styles.groupTitle}>{group}</Text>
                <View style={styles.grid}>
                  {groupTopics.map((topic) => (
                    <Pressable
                      key={topic.id}
                      style={({ pressed }) => [
                        styles.topicCard,
                        { borderColor: topic.color + '55', opacity: pressed ? 0.85 : 1 },
                      ]}
                      onPress={() => openTopic(topic)}
                    >
                      <Text style={styles.topicEmoji}>{topic.emoji}</Text>
                      <Text style={styles.topicName}>{topic.name}</Text>
                      <Text style={styles.topicDesc} numberOfLines={2}>
                        {topic.description}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ))}
          </FadeIn>
        ) : (
          <FadeIn trigger="group">
            <GroupCallPanel
              isGuest={tier === 'guest'}
              onLogin={() => router.push('/auth/login')}
              onOpenRoom={openGroupRoom}
              onJoinByCode={joinGroupByCode}
            />
          </FadeIn>
        )}
      </ScrollView>

      <VoicePicker
        visible={voicePickerOpen}
        selected={preference}
        topicName={suggestion.topic?.name}
        defaultPreviewVoiceId={
          suggestion.topic ? resolveVoiceProfile(suggestion.topic, AUTO_VOICE).id : undefined
        }
        onSelect={(value) => {
          setPreference(value);
          setVoicePickerOpen(false);
        }}
        onClose={() => setVoicePickerOpen(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  container: { flex: 1, paddingHorizontal: Spacing.md },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: Spacing.md,
    paddingBottom: Spacing.md,
  },
  hello: { color: Colors.text, fontSize: 22, fontWeight: '800' },
  sub: { color: Colors.textSecondary, fontSize: 12, marginTop: 4 },
  guestBadge: {
    backgroundColor: Colors.surfaceLight,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.full,
  },
  guestBadgeText: { color: Colors.textSecondary, fontSize: 12, fontWeight: '700' },
  vipBadge: {
    backgroundColor: Colors.vip + '22',
    borderWidth: 1,
    borderColor: Colors.vip,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.full,
  },
  vipBadgeText: { color: Colors.vip, fontSize: 12, fontWeight: '800' },
  supportCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.accent + '44',
    padding: Spacing.md,
    marginTop: Spacing.lg,
  },
  supportIcon: {
    width: 40,
    height: 40,
    borderRadius: Radius.full,
    backgroundColor: Colors.accent + '22',
    alignItems: 'center',
    justifyContent: 'center',
  },
  supportEmoji: { fontSize: 20 },
  supportTitle: { color: Colors.text, fontSize: 14, fontWeight: '800' },
  supportDesc: { color: Colors.textSecondary, fontSize: 12, marginTop: 2 },
  supportCtaText: { color: Colors.accent, fontSize: 13, fontWeight: '800' },
  sectionTitle: {
    color: Colors.text,
    fontSize: 17,
    fontWeight: '800',
    marginTop: Spacing.lg,
  },
  sectionSub: { color: Colors.textMuted, fontSize: 13, marginTop: 2 },
  voiceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    backgroundColor: Colors.surface,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.accent + '44',
    padding: Spacing.md,
    marginTop: Spacing.md,
  },
  voiceIcon: {
    width: 40,
    height: 40,
    borderRadius: Radius.full,
    backgroundColor: Colors.accent + '1F',
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceEmoji: { fontSize: 20 },
  voiceTitle: { color: Colors.text, fontSize: 14, fontWeight: '800' },
  voiceDesc: { color: Colors.textSecondary, fontSize: 12, marginTop: 2 },
  voiceCta: { color: Colors.accent, fontSize: 13, fontWeight: '800' },
  group: { marginTop: Spacing.lg },
  groupTitle: {
    color: Colors.textSecondary,
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: Spacing.sm,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  topicCard: {
    width: '48.5%',
    flexGrow: 1,
    backgroundColor: Colors.surface,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
  },
  topicEmoji: { fontSize: 32 },
  topicName: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: '700',
    marginTop: 8,
  },
  topicDesc: { color: Colors.textMuted, fontSize: 12, marginTop: 4, lineHeight: 16 },
  empty: { color: Colors.textMuted, textAlign: 'center', marginTop: Spacing.xl },
  suggestionCard: { backgroundColor: Colors.surface, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.accent + '44', padding: Spacing.md, marginBottom: Spacing.md },
  suggestionKicker: { color: Colors.accent, fontSize: 11, fontWeight: '800', textTransform: 'uppercase', marginBottom: 4 },
  suggestionText: { color: Colors.text, fontSize: 14, fontWeight: '700', lineHeight: 20 },
  suggestionTopic: { color: Colors.textSecondary, fontSize: 13, marginTop: 6 },
  careCard: { backgroundColor: Colors.primary + '18', borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.primary + '44', padding: Spacing.md, marginBottom: Spacing.md },
  careText: { color: Colors.text, fontSize: 13, lineHeight: 19 },
  silentCard: { backgroundColor: Colors.surface, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border, padding: Spacing.md, marginBottom: Spacing.md },
});
