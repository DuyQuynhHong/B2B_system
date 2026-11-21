import type { ApiErrorBody } from './types';

const errorMessages: Readonly<Record<string, string>> = {
  INVALID_CREDENTIALS: 'Tên đăng nhập hoặc mật khẩu không chính xác.',
  ACCOUNT_EXISTS: 'Tên đăng nhập hoặc email đã được sử dụng.',
  ACCOUNT_LOCKED: 'Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.',
  ACCOUNT_INACTIVE: 'Tài khoản hiện không hoạt động. Vui lòng liên hệ quản trị viên.',
  INVALID_CURRENT_PASSWORD: 'Mật khẩu hiện tại không chính xác.',
  PASSWORD_UNCHANGED: 'Mật khẩu mới phải khác mật khẩu hiện tại.',
  INVALID_RESET_TOKEN: 'Liên kết đặt lại mật khẩu không hợp lệ. Vui lòng yêu cầu liên kết mới.',
  RESET_TOKEN_USED: 'Liên kết này đã được sử dụng. Vui lòng yêu cầu liên kết mới.',
  RESET_TOKEN_EXPIRED: 'Liên kết đã hết hạn. Vui lòng yêu cầu liên kết mới.',
  SESSION_EXPIRED: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  SESSION_REVOKED: 'Phiên đăng nhập đã bị thu hồi. Vui lòng đăng nhập lại.',
  INVALID_REFRESH_TOKEN: 'Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.',
  REFRESH_TOKEN_EXPIRED: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  REFRESH_TOKEN_REUSED: 'Phiên đăng nhập không còn an toàn và đã bị thu hồi.',
  CUSTOMER_NOT_FOUND: 'Không tìm thấy khách hàng hoặc khách hàng đã thay đổi.',
  CUSTOMER_CONFLICT: 'Mã khách hàng hoặc mã số thuế đã tồn tại.',
  CUSTOMER_GROUP_NOT_FOUND: 'Không tìm thấy nhóm khách hàng đã chọn.',
  CUSTOMER_GROUP_CONFLICT: 'Tên nhóm khách hàng đã tồn tại.',
  CONTACT_NOT_FOUND: 'Không tìm thấy người liên hệ.',
  CONTACT_CONFLICT: 'Thông tin người liên hệ bị trùng. Hãy tải lại và thử lại.',
  CONTACT_CONCURRENT_MODIFICATION: 'Người liên hệ vừa được thay đổi. Hãy tải lại và thử lại.',
  CONTACT_REFERENCE_CHANGED: 'Khách hàng hoặc chức vụ vừa thay đổi. Hãy tải lại và thử lại.',
  POSITION_NOT_FOUND: 'Không tìm thấy chức vụ đã chọn.',
  POSITION_CONFLICT: 'Tên chức vụ đã tồn tại.',
  ADDRESS_NOT_FOUND: 'Không tìm thấy địa chỉ.',
  ADDRESS_CONFLICT: 'Địa chỉ bị trùng với dữ liệu hiện có. Hãy tải lại và thử lại.',
  ADDRESS_CONCURRENT_MODIFICATION: 'Địa chỉ vừa được thay đổi. Hãy tải lại và thử lại.',
};

export class ApiError extends Error {
  readonly statusCode: number | null;

  readonly code: string;

  readonly details: string[];

  constructor(
    message: string,
    code = 'UNKNOWN_ERROR',
    statusCode: number | null = null,
    details: string[] = [],
  ) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function isApiErrorBody(value: unknown): value is ApiErrorBody {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const body = value as Record<string, unknown>;

  return (
    body.success === false &&
    typeof body.statusCode === 'number' &&
    typeof body.code === 'string' &&
    typeof body.message === 'string'
  );
}

export function createApiError(body: ApiErrorBody): ApiError {
  return new ApiError(
    errorMessages[body.code] ?? body.message,
    body.code,
    body.statusCode,
    body.details ?? [],
  );
}

export function normalizeApiError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error;
  }

  if (error instanceof TypeError) {
    return new ApiError(
      'Không thể kết nối đến máy chủ. Vui lòng kiểm tra kết nối và thử lại.',
      'NETWORK_ERROR',
    );
  }

  return new ApiError('Đã xảy ra lỗi không xác định. Vui lòng thử lại.', 'UNKNOWN_ERROR');
}
