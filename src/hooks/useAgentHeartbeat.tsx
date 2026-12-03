import { AppState, type AppStateStatus } from 'react-native';
import { useEffect } from 'react';
import { useAppData } from './useAppData';
import { setAgentOnline } from '../lib/agentsService';
import { firebaseReady } from '../lib/firebase';
import { AGENT_HEARTBEAT_INTERVAL_SECONDS } from '../lib/config';

/**
 * Heartbeat agent toàn app: khi user là agent và đang bật trực tuyến,
 * cập nhật `lastSeen` định kỳ để không bị coi là offline (sau 90s).
 *
 * Mount 1 lần ở root layout — hoạt động cả khi agent rời tab console
 * (đang trong màn hình cuộc gọi...).
 */
export function AgentHeartbeat() {
  const { user } = useAppData();
  const uid = user?.uid;
  const isOnlineAgent = !!user && user.role === 'agent' && user.isOnline === true;

  useEffect(() => {
    if (!isOnlineAgent || !firebaseReady || !uid) return;
    const beat = () => setAgentOnline(uid, true).catch(() => {});
    beat();
    const timer = setInterval(beat, AGENT_HEARTBEAT_INTERVAL_SECONDS * 1000);
    // Đánh dấu offline khi app vào background, online lại khi foreground
    const sub = AppState.addEventListener('change', (state: AppStateStatus) => {
      if (state === 'active') {
        setAgentOnline(uid, true).catch(() => {});
      } else {
        setAgentOnline(uid, false).catch(() => {});
      }
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [isOnlineAgent, uid]);

  return null;
}
