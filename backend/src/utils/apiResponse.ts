import type { Response } from 'express';
import type { ApiResponse, PaginationMeta } from '../types/api';

interface SuccessOptions<T> {
  statusCode?: number;
  message: string;
  data?: T;
  meta?: PaginationMeta | Record<string, unknown>;
}

export function sendSuccess<T>(
  res: Response,
  { statusCode = 200, message, data, meta }: SuccessOptions<T>
): Response<ApiResponse<T>> {
  const payload: ApiResponse<T> = {
    success: true,
    message,
  };

  if (data !== undefined) {
    payload.data = data;
  }

  if (meta !== undefined) {
    payload.meta = meta;
  }

  return res.status(statusCode).json(payload);
}
