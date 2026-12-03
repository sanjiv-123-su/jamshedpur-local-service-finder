import bcrypt from 'bcrypt';
import { describe, expect, it } from 'vitest';
import {
  BCRYPT_SALT_ROUNDS,
  hashPassword,
  needsPasswordRehash,
  verifyPassword,
} from '../src/utils/password';

describe('Password Hashing Utilities', () => {
  it('generates unique salted bcrypt hashes for the same password', async () => {
    const hash1 = await hashPassword('Pass1234!');
    const hash2 = await hashPassword('Pass1234!');

    expect(hash1).not.toBe(hash2);
    expect(hash1).toMatch(/^\$2[aby]\$12\$/);
    expect(bcrypt.getRounds(hash1)).toBe(BCRYPT_SALT_ROUNDS);
  });

  it('verifies matching passwords and rejects incorrect passwords', async () => {
    const hash = await hashPassword('Jamshedpur2026');

    await expect(verifyPassword('Jamshedpur2026', hash)).resolves.toBe(true);
    await expect(verifyPassword('WrongPassword1', hash)).resolves.toBe(false);
    await expect(verifyPassword('', hash)).resolves.toBe(false);
    await expect(verifyPassword('Jamshedpur2026', '')).resolves.toBe(false);
    await expect(verifyPassword('Jamshedpur2026', 'not-a-valid-hash')).resolves.toBe(false);
  });

  it('rejects empty passwords and passwords exceeding 72 UTF-8 bytes', async () => {
    await expect(hashPassword('')).rejects.toThrow('Password cannot be empty');

    const overLimit = 'a'.repeat(73);
    await expect(hashPassword(overLimit)).rejects.toThrow('72 bytes');
    await expect(verifyPassword(overLimit, '$2b$12$invalid')).resolves.toBe(false);

    // Multi-byte UTF-8 characters (20 emojis * 4 bytes = 80 bytes > 72 bytes)
    const multiByteOverLimit = '🔑'.repeat(20);
    await expect(hashPassword(multiByteOverLimit)).rejects.toThrow('72 bytes');
  });

  it('detects hashes that need rehashing when cost factor is below policy', async () => {
    const weakHash = await bcrypt.hash('Test1234', 6);
    const strongHash = await hashPassword('Test1234');

    expect(needsPasswordRehash(weakHash)).toBe(true);
    expect(needsPasswordRehash(strongHash)).toBe(false);
    expect(needsPasswordRehash('invalid-hash')).toBe(true);
  });
});
