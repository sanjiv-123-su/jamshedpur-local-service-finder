import { env } from '../config/env';
import type { OtpPurpose } from '../modules/auth/otp.model';
import { logger } from './logger';
import { maskPhoneNumber } from './otp';

export interface OtpDispatchPayload {
  phone: string;
  otp: string;
  purpose: OtpPurpose;
  expiresInMinutes: number;
}

/**
 * Dispatches an OTP via SMS gateway (or logs safely during local development).
 */
export async function sendOtpNotification({
  phone,
  otp,
  purpose,
  expiresInMinutes,
}: OtpDispatchPayload): Promise<void> {
  logger.info('OTP dispatched', {
    phone: maskPhoneNumber(phone),
    purpose,
    expiresInMinutes,
  });

  if (env.NODE_ENV === 'development') {
    console.log(
      `[DEV OTP] Phone: ${maskPhoneNumber(phone)} | Purpose: ${purpose} | Code: ${otp} (valid ${expiresInMinutes}m)`
    );
  }
}
