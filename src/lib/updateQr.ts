import Constants from 'expo-constants';

/**
 * Mã QR "kích hoạt cập nhật" — app đọc mã để chủ động kiểm tra/tải bản OTA
 * trên đúng kênh đã nhúng trong bản cài (không chứa link tải APK, không đổi
 * URL cập nhật để tránh rủi ro bảo mật).
 *
 * Mã được sinh bởi `scripts/gen-update-qr.mjs`.
 */

/** Tag nhận diện mã QR của app. */
export const UPDATE_QR_APP = 'trochuyen';

/** Phiên bản định dạng payload hiện tại. */
export const UPDATE_QR_VERSION = 1;

/** Project ID trên EAS — dùng để từ chối QR của project khác. */
export const EAS_PROJECT_ID =
  (Constants.expoConfig?.extra?.eas?.projectId as string | undefined) ??
  '3c0c335e-6f69-4c9b-91b4-abb90b71815c';

export interface UpdateQrPayload {
  /** Phiên bản định dạng mã. */
  v: number;
  /** Tag app (`trochuyen`). */
  app: string;
  /** EAS project ID. */
  pid: string;
  /** Kênh cập nhật mà mã dành cho (vd. `preview`). */
  ch?: string;
  /** Runtime version mà bản cập nhật cần. */
  rt?: string;
  /** Ghi chú hiển thị cho người dùng. */
  note?: string;
}

export type UpdateQrParseResult =
  | { ok: true; payload: UpdateQrPayload }
  | { ok: false; reason: string };

/**
 * Đọc và xác thực nội dung QR. Mã hợp lệ phải là JSON đúng định dạng và
 * thuộc đúng app/project; mọi trường khác đều được kiểm tra kiểu.
 */
export function parseUpdateQr(raw: string): UpdateQrParseResult {
  let data: unknown;
  try {
    data = JSON.parse(raw.trim());
  } catch {
    return { ok: false, reason: 'Mã QR không đúng định dạng. Hãy quét mã do app tạo.' };
  }

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, reason: 'Mã QR không đúng định dạng. Hãy quét mã do app tạo.' };
  }

  const obj = data as Record<string, unknown>;

  if (obj.app !== UPDATE_QR_APP || obj.pid !== EAS_PROJECT_ID) {
    return { ok: false, reason: 'Mã QR này không dành cho ứng dụng Trò Chuyện.' };
  }

  if (typeof obj.v !== 'number' || obj.v < 1) {
    return { ok: false, reason: 'Mã QR dùng phiên bản không hỗ trợ. Hãy cập nhật app.' };
  }

  const optional = (key: 'ch' | 'rt' | 'note'): string | undefined => {
    const value = obj[key];
    return typeof value === 'string' && value.trim() ? value.trim() : undefined;
  };

  return {
    ok: true,
    payload: {
      v: obj.v,
      app: UPDATE_QR_APP,
      pid: EAS_PROJECT_ID,
      ch: optional('ch'),
      rt: optional('rt'),
      note: optional('note'),
    },
  };
}
