import bcrypt from 'bcrypt';
import { BadRequestError } from './appError';

export const BCRYPT_SALT_ROUNDS = 12;
export const MAX_BCRYPT_BYTES = 72;

/**
 * Hashes a plaintext password using bcrypt with a cost factor of 12.
 * Guards against bcrypt's 72-byte silent truncation limit.
 */
export async function hashPassword(plainPassword: string): Promise<string> {
  if (!plainPassword) {
    throw new BadRequestError('Password cannot be empty');
  }

  if (Buffer.byteLength(plainPassword, 'utf8') > MAX_BCRYPT_BYTES) {
    throw new BadRequestError('Password exceeds maximum allowed length of 72 bytes');
  }

  return bcrypt.hash(plainPassword, BCRYPT_SALT_ROUNDS);
}

/**
 * Verifies a plaintext password against a stored bcrypt hash using constant-time comparison.
 */
export async function verifyPassword(
  plainPassword: string,
  passwordHash: string
): Promise<boolean> {
  if (!plainPassword || !passwordHash) {
    return false;
  }

  if (Buffer.byteLength(plainPassword, 'utf8') > MAX_BCRYPT_BYTES) {
    return false;
  }

  try {
    return await bcrypt.compare(plainPassword, passwordHash);
  } catch {
    return false;
  }
}

/**
 * Checks whether an existing bcrypt hash uses fewer salt rounds than the current policy.
 */
export function needsPasswordRehash(passwordHash: string): boolean {
  try {
    return bcrypt.getRounds(passwordHash) < BCRYPT_SALT_ROUNDS;
  } catch {
    return true;
  }
}
