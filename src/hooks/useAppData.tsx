import { useContext, createContext, useState, useEffect, useMemo, type ReactNode } from 'react';
import type { Topic, UserProfile } from '../types';
import { watchAuth, getCachedProfile } from '../lib/authService';
import { loadTopics } from '../lib/topicsService';
import { getDeviceId } from '../lib/guestSession';
import { firebaseReady } from '../lib/firebase';
import { listenToProfile } from '../lib/profileListener';

interface AppData {
  /** null khi chưa đăng nhập (guest mode). */
  user: UserProfile | null;
  /** true khi đang load lần đầu. */
  loading: boolean;
  /** Chủ đề trò chuyện. */
  topics: Topic[];
  /** ID thiết bị cho guest. */
  deviceId: string;
  /** Cấp độ người dùng: guest/member/vip. */
  tier: 'guest' | 'member' | 'vip';
  /** Làm mới hồ sơ. */
  refreshUser: () => void;
}

const AppDataContext = createContext<AppData>({
  user: null,
  loading: true,
  topics: [],
  deviceId: '',
  tier: 'guest',
  refreshUser: () => {},
});

export function AppDataProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(getCachedProfile());
  const [loading, setLoading] = useState(firebaseReady);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [deviceId, setDeviceId] = useState('');

  // Lắng nghe auth state (loading khởi tạo = firebaseReady nên không cần sync thêm)
  useEffect(() => {
    if (!firebaseReady) return;
    const unsub = watchAuth((u) => {
      setUser(u);
      setLoading(false);
    });
    return unsub;
  }, []);

  // Lắng nghe realtime profile (để cập nhật VIP/role ngay khi admin đổi)
  useEffect(() => {
    const uid = user?.uid;
    if (!firebaseReady || !uid) return;
    const unsub = listenToProfile(uid, (p) => {
      if (p) setUser(p);
    });
    return unsub;
  }, [user?.uid]);

  // Load chủ đề
  useEffect(() => {
    let alive = true;
    loadTopics().then((t) => {
      if (alive) setTopics(t);
    });
    getDeviceId().then((id) => {
      if (alive) setDeviceId(id);
    });
    return () => {
      alive = false;
    };
  }, []);

  const tier = useMemo<'guest' | 'member' | 'vip'>(() => {
    if (!user) return 'guest';
    if (user.vip) return 'vip';
    return 'member';
  }, [user]);

  const value = useMemo<AppData>(
    () => ({
      user,
      loading,
      topics,
      deviceId,
      tier,
      refreshUser: () => {
        if (user) {
          import('../lib/authService').then(({ refreshProfile }) =>
            refreshProfile(user.uid).then((p) => p && setUser(p)),
          );
        }
      },
    }),
    [user, loading, topics, deviceId, tier],
  );

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData(): AppData {
  return useContext(AppDataContext);
}
