import { z } from 'zod';
import {
  indianPhoneSchema,
  strongPasswordSchema,
} from '../../validators/common.validator';
import { PUBLIC_REGISTRATION_ROLES } from '../users/user.model';

const emailCheckSchema = z.string().trim().toLowerCase().email();

export const identifierFieldSchema = z
  .string()
  .trim()
  .min(1, 'Email or phone number is required')
  .refine(
    (val) =>
      indianPhoneSchema.safeParse(val).success ||
      emailCheckSchema.safeParse(val).success,
    'Please enter a valid email address or 10-digit Indian phone number'
  );

export const otpCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'OTP must be a 6-digit numeric code');

export const registerSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters')
    .max(100, 'Full name cannot exceed 100 characters'),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Please provide a valid email address'),
  phone: indianPhoneSchema,
  password: strongPasswordSchema,
  role: z
    .enum(PUBLIC_REGISTRATION_ROLES, {
      errorMap: () => ({
        message: 'Role must be either customer or provider',
      }),
    })
    .default('customer'),
});

export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  identifier: identifierFieldSchema,
  password: z
    .string()
    .min(1, 'Password is required')
    .max(72, 'Password cannot exceed 72 characters'),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const verifyOtpSchema = z.object({
  otp: otpCodeSchema,
});

export type VerifyOtpInput = z.infer<typeof verifyOtpSchema>;

export const forgotPasswordSchema = z.object({
  identifier: identifierFieldSchema,
});

export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z.object({
  identifier: identifierFieldSchema,
  otp: otpCodeSchema,
  newPassword: strongPasswordSchema,
});

export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
