export interface SuccessResponse<T> {
  success: true;
  data: T;
}

export interface PaginatedResponse<T> extends SuccessResponse<T[]> {
  meta: { page: number; limit: number; total: number; totalPages: number };
}

export interface ErrorResponse {
  success: false;
  statusCode: number;
  code: string;
  message: string;
  details?: string[];
}
