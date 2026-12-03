import { env } from '../config/env';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const SENSITIVE_KEY_PATTERN =
  /(password|passcode|otp|token|secret|authorization|cookie|jwt|hash)/i;

/**
 * Recursively redacts sensitive fields from log metadata before serialization.
 */
export function redactSensitive(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(redactSensitive);
  }

  if (value !== null && typeof value === 'object') {
    if (value instanceof Error) {
      return {
        name: value.name,
        message: value.message,
      };
    }

    const sanitized: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      sanitized[key] = SENSITIVE_KEY_PATTERN.test(key)
        ? '[REDACTED]'
        : redactSensitive(entry);
    }
    return sanitized;
  }

  return value;
}

export function formatLogEntry(
  level: LogLevel,
  message: string,
  meta?: Record<string, unknown>,
  nodeEnv: string = env.NODE_ENV
): string {
  const timestamp = new Date().toISOString();
  const safeMeta = meta ? (redactSensitive(meta) as Record<string, unknown>) : undefined;

  if (nodeEnv === 'production') {
    return JSON.stringify({
      timestamp,
      level,
      message,
      ...(safeMeta ?? {}),
    });
  }

  const metaSuffix =
    safeMeta && Object.keys(safeMeta).length > 0 ? ` ${JSON.stringify(safeMeta)}` : '';
  return `[${timestamp}] ${level.toUpperCase()}: ${message}${metaSuffix}`;
}

function writeLog(level: LogLevel, message: string, meta?: Record<string, unknown>): void {
  if (env.NODE_ENV === 'test') {
    return;
  }

  const line = formatLogEntry(level, message, meta);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export const logger = {
  debug: (message: string, meta?: Record<string, unknown>) =>
    writeLog('debug', message, meta),
  info: (message: string, meta?: Record<string, unknown>) =>
    writeLog('info', message, meta),
  warn: (message: string, meta?: Record<string, unknown>) =>
    writeLog('warn', message, meta),
  error: (message: string, meta?: Record<string, unknown>) =>
    writeLog('error', message, meta),
};
