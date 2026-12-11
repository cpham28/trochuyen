import { useCallback, useRef, useState } from 'react';
import * as Updates from 'expo-updates';

export type AppUpdateCheckOutcome =
  /** Đã tải xong bản mới, chờ khởi động lại. */
  | { status: 'ready' }
  /** Không có bản mới. */
  | { status: 'up-to-date' }
  /** Server yêu cầu quay về bản cài sẵn. */
  | { status: 'rollback' }
  /** Bản dev client / Expo Go không hỗ trợ OTA. */
  | { status: 'disabled' }
  /** Đang có lượt kiểm tra khác chạy. */
  | { status: 'busy' }
  /** Lỗi mạng / server. */
  | { status: 'error'; message: string };

export interface AppUpdateController {
  /** `false` trên dev client / Expo Go / bản chưa cấu hình updates. */
  enabled: boolean;
  channel: string | null;
  runtimeVersion: string | null;
  updateId: string | null;
  createdAt: Date | null;
  /** Bản đang chạy là bản nhúng trong APK hay bản tải qua OTA. */
  isEmbeddedLaunch: boolean;
  isChecking: boolean;
  isDownloading: boolean;
  isUpdateAvailable: boolean;
  isUpdatePending: boolean;
  downloadProgress: number;
  checkError: string | null;
  downloadError: string | null;
  lastCheckedAt: Date | null;
  /** Kiểm tra server và tải ngay bản mới nếu có. */
  check: () => Promise<AppUpdateCheckOutcome>;
  /** Khởi động lại để áp dụng bản đã tải. */
  apply: () => Promise<void>;
}

function toMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return 'Không kết nối được máy chủ cập nhật. Kiểm tra mạng rồi thử lại.';
}

/**
 * Bọc `expo-updates` cho màn "Cập nhật ứng dụng": kiểm tra → tải → khởi động
 * lại, kèm trạng thái tiến trình để hiển thị UI.
 *
 * Lưu ý: API chỉ hoạt động trên bản cài release (preview/production). Trên dev
 * client/Expo Go, `Updates.isEnabled` là `false` và mọi thao tác bị chặn.
 */
export function useAppUpdate(): AppUpdateController {
  const {
    isChecking,
    isDownloading,
    isUpdateAvailable,
    isUpdatePending,
    downloadProgress,
    checkError,
    downloadError,
  } = Updates.useUpdates();
  const [lastCheckedAt, setLastCheckedAt] = useState<Date | null>(null);
  const inFlight = useRef(false);

  const check = useCallback(async (): Promise<AppUpdateCheckOutcome> => {
    if (!Updates.isEnabled) return { status: 'disabled' };
    if (inFlight.current) return { status: 'busy' };

    inFlight.current = true;
    try {
      const result = await Updates.checkForUpdateAsync();
      setLastCheckedAt(new Date());

      if (result.isRollBackToEmbedded) {
        await Updates.fetchUpdateAsync();
        return { status: 'rollback' };
      }

      if (!result.isAvailable) return { status: 'up-to-date' };

      const fetched = await Updates.fetchUpdateAsync();
      if (fetched.isRollBackToEmbedded) return { status: 'rollback' };
      if (!fetched.isNew) return { status: 'up-to-date' };

      return { status: 'ready' };
    } catch (error) {
      return { status: 'error', message: toMessage(error) };
    } finally {
      inFlight.current = false;
    }
  }, []);

  const apply = useCallback(async () => {
    if (!Updates.isEnabled) return;
    // Không đặt logic quan trọng sau reloadAsync — app sẽ khởi động lại ngay.
    await Updates.reloadAsync();
  }, []);

  return {
    enabled: Updates.isEnabled,
    channel: Updates.channel,
    runtimeVersion: Updates.runtimeVersion,
    updateId: Updates.updateId,
    createdAt: Updates.createdAt,
    isEmbeddedLaunch: Updates.isEmbeddedLaunch,
    isChecking,
    isDownloading,
    isUpdateAvailable,
    isUpdatePending,
    downloadProgress: downloadProgress ?? 0,
    checkError: checkError ? toMessage(checkError) : null,
    downloadError: downloadError ? toMessage(downloadError) : null,
    lastCheckedAt,
    check,
    apply,
  };
}
