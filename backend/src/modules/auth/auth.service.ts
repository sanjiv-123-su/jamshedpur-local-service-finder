import type mongoose from 'mongoose';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  TooManyRequestsError,
  UnauthorizedError,
} from '../../utils/appError';
import {
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../../utils/jwt';
import { logger } from '../../utils/logger';
import {
  generateOtpCode,
  hashOtp,
  maskPhoneNumber,
  OTP_EXPIRY_MINUTES,
  OTP_EXPIRY_MS,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_MS,
  verifyOtpHash,
} from '../../utils/otp';
import { sendOtpNotification } from '../../utils/otpSender';
import {
  hashPassword,
  needsPasswordRehash,
  verifyPassword,
} from '../../utils/password';
import { indianPhoneSchema } from '../../validators/common.validator';
import {
  type IUserDocument,
  PUBLIC_REGISTRATION_ROLES,
  SafeUserDTO,
  toSafeUserDTO,
  UserModel,
  type UserRole,
} from '../users/user.model';
import type {
  ForgotPasswordInput,
  LoginInput,
  RegisterInput,
  ResetPasswordInput,
  VerifyOtpInput,
} from './auth.validator';
import { AuthSessionModel } from './authSession.model';
import { OtpModel, type OtpPurpose } from './otp.model';

export interface SessionMetadata {
  userAgent?: string;
  ipAddress?: string;
}

export interface AuthSessionResult {
  user: SafeUserDTO;
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
}

export interface SendOtpResult {
  phone: string;
  expiresInMinutes: number;
}

function buildIdentifierQuery(identifier: string) {
  const isPhone = indianPhoneSchema.safeParse(identifier).success;
  return isPhone
    ? { phone: identifier }
    : { email: identifier.toLowerCase() };
}

async function createAuthSession(
  userId: string,
  role: UserRole,
  metadata?: SessionMetadata
): Promise<{ accessToken: string; refreshToken: string; refreshExpiresAt: Date }> {
  const accessToken = signAccessToken(userId, role);
  const refresh = signRefreshToken(userId);

  await AuthSessionModel.create({
    userId,
    tokenHash: refresh.tokenHash,
    expiresAt: refresh.expiresAt,
    revokedAt: null,
    userAgent: metadata?.userAgent,
    ipAddress: metadata?.ipAddress,
  });

  return {
    accessToken,
    refreshToken: refresh.token,
    refreshExpiresAt: refresh.expiresAt,
  };
}

async function issueOtpForUser(
  user: IUserDocument,
  purpose: OtpPurpose,
  throwOnCooldown: boolean
): Promise<boolean> {
  const recentOtp = await OtpModel.findOne({
    userId: user._id,
    purpose,
    consumedAt: null,
  })
    .sort({ createdAt: -1 })
    .select('createdAt')
    .lean();

  if (
    recentOtp &&
    Date.now() - new Date(recentOtp.createdAt).getTime() < OTP_RESEND_COOLDOWN_MS
  ) {
    if (throwOnCooldown) {
      throw new TooManyRequestsError(
        'Please wait 60 seconds before requesting another OTP',
        'OTP_COOLDOWN'
      );
    }
    return false;
  }

  await OtpModel.updateMany(
    { userId: user._id, purpose, consumedAt: null },
    { consumedAt: new Date() }
  );

  const otpCode = generateOtpCode();
  const otpHash = await hashOtp(otpCode);

  await OtpModel.create({
    userId: user._id,
    phone: user.phone,
    purpose,
    otpHash,
    attempts: 0,
    maxAttempts: OTP_MAX_ATTEMPTS,
    expiresAt: new Date(Date.now() + OTP_EXPIRY_MS),
    consumedAt: null,
  });

  await sendOtpNotification({
    phone: user.phone,
    otp: otpCode,
    purpose,
    expiresInMinutes: OTP_EXPIRY_MINUTES,
  });

  return true;
}

async function consumeValidOtp(
  userId: mongoose.Types.ObjectId,
  purpose: OtpPurpose,
  otpCode: string
): Promise<void> {
  const otpRecord = await OtpModel.findOne({
    userId,
    purpose,
    consumedAt: null,
  }).sort({ createdAt: -1 });

  if (!otpRecord) {
    throw new BadRequestError(
      'No active OTP found. Please request a new OTP.',
      undefined,
      'OTP_NOT_FOUND'
    );
  }

  if (otpRecord.expiresAt <= new Date()) {
    otpRecord.consumedAt = new Date();
    await otpRecord.save();
    throw new BadRequestError(
      'OTP has expired. Please request a new one.',
      undefined,
      'OTP_EXPIRED'
    );
  }

  if (otpRecord.attempts >= otpRecord.maxAttempts) {
    otpRecord.consumedAt = new Date();
    await otpRecord.save();
    throw new TooManyRequestsError(
      'Maximum OTP attempts exceeded. Please request a new OTP.',
      'OTP_MAX_ATTEMPTS'
    );
  }

  const isValid = await verifyOtpHash(otpCode, otpRecord.otpHash);
  if (!isValid) {
    otpRecord.attempts += 1;
    const exhausted = otpRecord.attempts >= otpRecord.maxAttempts;
    if (exhausted) {
      otpRecord.consumedAt = new Date();
    }
    await otpRecord.save();

    if (exhausted) {
      throw new TooManyRequestsError(
        'Maximum OTP attempts exceeded. Please request a new OTP.',
        'OTP_MAX_ATTEMPTS'
      );
    }

    const remaining = otpRecord.maxAttempts - otpRecord.attempts;
    throw new BadRequestError(
      `Invalid OTP. ${remaining} attempt(s) remaining.`,
      undefined,
      'INVALID_OTP'
    );
  }

  // Atomically consume the OTP so concurrent verification requests cannot reuse it
  const consumed = await OtpModel.findOneAndUpdate(
    { _id: otpRecord._id, consumedAt: null },
    { consumedAt: new Date() }
  );

  if (!consumed) {
    throw new BadRequestError(
      'OTP has already been used. Please request a new one.',
      undefined,
      'OTP_ALREADY_USED'
    );
  }
}

export async function registerUser(input: RegisterInput): Promise<SafeUserDTO> {
  // Defense-in-depth: never allow public registration to create admin accounts
  if (!PUBLIC_REGISTRATION_ROLES.includes(input.role)) {
    throw new ForbiddenError('Public registration is only permitted for customer or provider roles');
  }

  const existingUser = await UserModel.findOne({
    $or: [{ email: input.email }, { phone: input.phone }],
  })
    .select('_id email phone')
    .lean();

  if (existingUser) {
    const duplicateField = existingUser.email === input.email ? 'email' : 'phone';
    const message =
      duplicateField === 'email'
        ? 'An account with this email already exists'
        : 'An account with this phone number already exists';

    throw new ConflictError(
      message,
      [{ field: duplicateField, message }],
      'DUPLICATE_USER'
    );
  }

  const passwordHash = await hashPassword(input.password);

  const user = await UserModel.create({
    fullName: input.fullName,
    email: input.email,
    phone: input.phone,
    passwordHash,
    role: input.role,
    isPhoneVerified: false,
    accountStatus: 'active',
  });

  logger.info('New user registered', {
    userId: user._id.toString(),
    role: user.role,
  });

  return toSafeUserDTO(user);
}

export async function loginUser(
  input: LoginInput,
  metadata?: SessionMetadata
): Promise<AuthSessionResult> {
  const user = await UserModel.findOne(buildIdentifierQuery(input.identifier)).select(
    '+passwordHash'
  );

  if (!user) {
    throw new UnauthorizedError('Invalid email/phone or password', 'INVALID_CREDENTIALS');
  }

  const isPasswordValid = await verifyPassword(input.password, user.passwordHash);
  if (!isPasswordValid) {
    throw new UnauthorizedError('Invalid email/phone or password', 'INVALID_CREDENTIALS');
  }

  // Checked after password verification to prevent probing suspended accounts
  if (user.accountStatus === 'suspended') {
    throw new ForbiddenError(
      'Your account has been suspended. Please contact support.',
      'ACCOUNT_SUSPENDED'
    );
  }

  if (needsPasswordRehash(user.passwordHash)) {
    user.passwordHash = await hashPassword(input.password);
  }

  user.lastLoginAt = new Date();
  await user.save();

  const tokens = await createAuthSession(user._id.toString(), user.role, metadata);

  logger.info('User logged in', {
    userId: user._id.toString(),
    role: user.role,
  });

  return {
    user: toSafeUserDTO(user),
    ...tokens,
  };
}

export async function refreshAuthSession(
  rawRefreshToken: string | undefined,
  metadata?: SessionMetadata
): Promise<AuthSessionResult> {
  if (!rawRefreshToken) {
    throw new UnauthorizedError('Refresh token is required', 'MISSING_REFRESH_TOKEN');
  }

  const payload = verifyRefreshToken(rawRefreshToken);
  const tokenHash = hashToken(rawRefreshToken);

  const session = await AuthSessionModel.findOne({ tokenHash });
  if (!session) {
    throw new UnauthorizedError('Invalid refresh session', 'INVALID_REFRESH_TOKEN');
  }

  // Reuse detection: if a rotated/revoked token is replayed, revoke all active sessions for safety
  if (session.revokedAt) {
    await AuthSessionModel.updateMany(
      { userId: session.userId, revokedAt: null },
      { revokedAt: new Date() }
    );
    logger.warn('Refresh token reuse detected; revoked all user sessions', {
      userId: session.userId.toString(),
    });
    throw new UnauthorizedError(
      'Refresh token has already been used; please log in again',
      'TOKEN_REUSED'
    );
  }

  if (session.expiresAt <= new Date()) {
    throw new UnauthorizedError('Refresh session has expired', 'REFRESH_TOKEN_EXPIRED');
  }

  const user = await UserModel.findById(payload.sub);
  if (!user) {
    throw new UnauthorizedError('User account no longer exists', 'INVALID_REFRESH_TOKEN');
  }

  if (user.accountStatus === 'suspended') {
    throw new ForbiddenError(
      'Your account has been suspended. Please contact support.',
      'ACCOUNT_SUSPENDED'
    );
  }

  const nextRefresh = signRefreshToken(user._id.toString());
  session.revokedAt = new Date();
  session.replacedByTokenHash = nextRefresh.tokenHash;
  await session.save();

  await AuthSessionModel.create({
    userId: user._id,
    tokenHash: nextRefresh.tokenHash,
    expiresAt: nextRefresh.expiresAt,
    revokedAt: null,
    userAgent: metadata?.userAgent,
    ipAddress: metadata?.ipAddress,
  });

  const accessToken = signAccessToken(user._id.toString(), user.role);

  return {
    user: toSafeUserDTO(user),
    accessToken,
    refreshToken: nextRefresh.token,
    refreshExpiresAt: nextRefresh.expiresAt,
  };
}

export async function logoutSession(rawRefreshToken: string | undefined): Promise<void> {
  if (!rawRefreshToken) {
    return;
  }

  const tokenHash = hashToken(rawRefreshToken);
  const updated = await AuthSessionModel.findOneAndUpdate(
    { tokenHash, revokedAt: null },
    { revokedAt: new Date() }
  );

  if (updated) {
    logger.info('User logged out of session', {
      userId: updated.userId.toString(),
    });
  }
}

export async function logoutAllSessions(userId: string): Promise<number> {
  const result = await AuthSessionModel.updateMany(
    { userId, revokedAt: null },
    { revokedAt: new Date() }
  );

  logger.info('Revoked all user sessions', {
    userId,
    revokedCount: result.modifiedCount,
  });

  return result.modifiedCount;
}

export async function getCurrentUser(userId: string): Promise<SafeUserDTO> {
  const user = await UserModel.findById(userId);
  if (!user) {
    throw new NotFoundError('User not found', 'USER_NOT_FOUND');
  }
  return toSafeUserDTO(user);
}

export async function sendPhoneVerificationOtp(userId: string): Promise<SendOtpResult> {
  const user = await UserModel.findById(userId);
  if (!user) {
    throw new NotFoundError('User not found', 'USER_NOT_FOUND');
  }

  if (user.isPhoneVerified) {
    throw new BadRequestError(
      'Phone number is already verified',
      undefined,
      'ALREADY_VERIFIED'
    );
  }

  await issueOtpForUser(user, 'phone_verification', true);

  return {
    phone: maskPhoneNumber(user.phone),
    expiresInMinutes: OTP_EXPIRY_MINUTES,
  };
}

export async function verifyPhoneOtp(
  userId: string,
  input: VerifyOtpInput
): Promise<SafeUserDTO> {
  const user = await UserModel.findById(userId);
  if (!user) {
    throw new NotFoundError('User not found', 'USER_NOT_FOUND');
  }

  if (user.isPhoneVerified) {
    throw new BadRequestError(
      'Phone number is already verified',
      undefined,
      'ALREADY_VERIFIED'
    );
  }

  await consumeValidOtp(user._id, 'phone_verification', input.otp);

  user.isPhoneVerified = true;
  await user.save();

  logger.info('User phone verified via OTP', {
    userId: user._id.toString(),
    role: user.role,
  });

  return toSafeUserDTO(user);
}

export async function requestPasswordReset(input: ForgotPasswordInput): Promise<void> {
  const user = await UserModel.findOne(buildIdentifierQuery(input.identifier));

  // Silently return on missing/suspended users to prevent account enumeration
  if (!user || user.accountStatus === 'suspended') {
    return;
  }

  await issueOtpForUser(user, 'password_reset', false);
}

export async function resetPassword(input: ResetPasswordInput): Promise<void> {
  const user = await UserModel.findOne(buildIdentifierQuery(input.identifier)).select(
    '+passwordHash'
  );

  if (!user) {
    throw new BadRequestError('Invalid or expired OTP', undefined, 'INVALID_OTP');
  }

  if (user.accountStatus === 'suspended') {
    throw new ForbiddenError(
      'Your account has been suspended. Please contact support.',
      'ACCOUNT_SUSPENDED'
    );
  }

  await consumeValidOtp(user._id, 'password_reset', input.otp);

  user.passwordHash = await hashPassword(input.newPassword);
  await user.save();

  await logoutAllSessions(user._id.toString());

  logger.info('Password reset completed and all sessions revoked', {
    userId: user._id.toString(),
  });
}
