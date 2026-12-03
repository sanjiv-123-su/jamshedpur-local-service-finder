import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { ZodError } from 'zod';
import { env } from '../config/env';
import type { ApiErrorResponse, ErrorDetail } from '../types/api';
import {
  AppError,
  BadRequestError,
  ConflictError,
  NotFoundError,
  UnauthorizedError,
} from '../utils/appError';
import { logger } from '../utils/logger';

interface MongoDuplicateKeyError extends Error {
  code: number;
  keyPattern?: Record<string, unknown>;
  keyValue?: Record<string, unknown>;
}

function isMongoDuplicateKeyError(err: unknown): err is MongoDuplicateKeyError {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: unknown }).code === 11000
  );
}

function isJsonSyntaxError(err: unknown): err is SyntaxError {
  return (
    err instanceof SyntaxError &&
    'status' in err &&
    (err as { status?: unknown }).status === 400 &&
    'body' in err
  );
}

function normalizeError(err: unknown): AppError {
  if (err instanceof AppError) {
    return err;
  }

  if (err instanceof ZodError) {
    const details: ErrorDetail[] = err.issues.map((issue) => ({
      field: issue.path.join('.') || undefined,
      message: issue.message,
    }));
    return new BadRequestError('Validation failed', details, 'VALIDATION_ERROR');
  }

  if (err instanceof mongoose.Error.CastError) {
    return new BadRequestError(
      `Invalid ${err.path}: ${String(err.value)}`,
      undefined,
      'INVALID_ID'
    );
  }

  if (err instanceof mongoose.Error.ValidationError) {
    const details: ErrorDetail[] = Object.values(err.errors).map((item) => ({
      field: item.path,
      message: item.message,
    }));
    return new BadRequestError('Database validation failed', details, 'VALIDATION_ERROR');
  }

  if (isMongoDuplicateKeyError(err)) {
    const fields = Object.keys(err.keyPattern ?? err.keyValue ?? {});
    const label = fields.length > 0 ? fields.join(', ') : 'unique field';
    return new ConflictError(
      `Duplicate value for ${label}`,
      fields.map((field) => ({ field, message: `${field} already exists` })),
      'DUPLICATE_KEY'
    );
  }

  if (isJsonSyntaxError(err)) {
    return new BadRequestError('Malformed JSON request payload', undefined, 'INVALID_JSON');
  }

  if (err instanceof Error && err.name === 'TokenExpiredError') {
    return new UnauthorizedError('Authentication token has expired', 'TOKEN_EXPIRED');
  }

  if (err instanceof Error && err.name === 'JsonWebTokenError') {
    return new UnauthorizedError('Invalid authentication token', 'INVALID_TOKEN');
  }

  return new AppError('Internal server error', 500, 'INTERNAL_ERROR', false);
}

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new NotFoundError(`Cannot ${req.method} ${req.originalUrl} - Route not found`));
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): Response<ApiErrorResponse> {
  const normalized = normalizeError(err);

  if (!normalized.isOperational) {
    logger.error('Unhandled application error', {
      requestId: req.requestId,
      method: req.method,
      path: req.originalUrl,
      err,
    });
  }

  const body: ApiErrorResponse = {
    success: false,
    message: normalized.message,
    code: normalized.code,
  };

  if (normalized.details && normalized.details.length > 0) {
    body.details = normalized.details;
  }

  if (env.NODE_ENV === 'development' && err instanceof Error && err.stack) {
    body.stack = err.stack;
  }

  return res.status(normalized.statusCode).json(body);
}
