import { randomInt } from 'crypto';
import bcrypt from 'bcrypt';

export const OTP_LENGTH = 6;
export const OTP_EXPIRY_MINUTES = 5;
export const OTP_EXPIRY_MS = OTP_EXPIRY_MINUTES * 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000;

const OTP_BCRYPT_ROUNDS = 10;

export function generateOtpCode(): string {
  return randomInt(100000, 1000000).toString();
}

export async function hashOtp(otp: string): Promise<string> {
  return bcrypt.hash(otp, OTP_BCRYPT_ROUNDS);
}

export async function verifyOtpHash(otp: string, otpHash: string): Promise<boolean> {
  if (!otp || !otpHash) return false;
  try {
    return await bcrypt.compare(otp, otpHash);
  } catch {
    return false;
  }
}

export function maskPhoneNumber(phone: string): string {
  if (phone.length < 4) return '******';
  return `******${phone.slice(-4)}`;
}
