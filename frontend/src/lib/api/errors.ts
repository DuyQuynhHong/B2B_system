import type { DataRow } from '../types';

export function isRecord(value: unknown): value is DataRow {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
    readonly details: string[] = [],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const messages: Record<string, string> = {
  INVALID_CREDENTIALS: 'Tên đăng nhập hoặc mật khẩu không đúng.',
  AUTH_REQUIRED: 'Vui lòng đăng nhập để tiếp tục.',
  ACCOUNT_LOCKED: 'Tài khoản đã bị khóa. Liên hệ quản trị viên.',
  ACCOUNT_INACTIVE: 'Tài khoản đã ngừng hoạt động.',
  FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.',
  VALIDATION_ERROR: 'Kiểm tra lại các trường được liệt kê bên dưới.',
  STOCK_ADJUSTMENT_STALE: 'Tồn kho đã thay đổi. Hủy phiếu này và kiểm kê lại.',
  RECEIVABLE_PAYMENT_MISMATCH: 'Số liệu thanh toán không khớp. Cần đối soát trước khi tiếp tục.',
  INVALID_CURRENT_PASSWORD: 'Mật khẩu hiện tại không đúng.',
  NETWORK_ERROR: 'Không kết nối được hệ thống. Kiểm tra kết nối và thử lại.',
  API_CONFIGURATION_ERROR:
    'Thiếu hoặc sai API_BASE_URL trong frontend/.env. Kiểm tra cấu hình rồi khởi động lại FE.',
};

export function parseApiError(payload: unknown, status: number): ApiError {
  const body = isRecord(payload) ? payload : {};
  const code = typeof body.code === 'string' ? body.code : `HTTP_${status}`;
  const backendMessage =
    typeof body.message === 'string' ? body.message : 'Yêu cầu không thành công.';
  const details = Array.isArray(body.details)
    ? body.details.filter((entry): entry is string => typeof entry === 'string')
    : [];

  return new ApiError(messages[code] ?? backendMessage, status, code, details);
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  return 'Có lỗi xảy ra. Vui lòng thử lại.';
}
