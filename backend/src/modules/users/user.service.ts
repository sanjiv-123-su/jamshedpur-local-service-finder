import {
  ConflictError,
  NotFoundError,
  UnauthorizedError,
} from '../../utils/appError';
import { logger } from '../../utils/logger';
import { hashPassword, verifyPassword } from '../../utils/password';
import { logoutAllSessions } from '../auth/auth.service';
import { SafeUserDTO, toSafeUserDTO, UserModel } from './user.model';
import type { ChangePasswordInput, UpdateProfileInput } from './user.validator';

export async function getUserProfile(userId: string): Promise<SafeUserDTO> {
  const user = await UserModel.findById(userId);
  if (!user) {
    throw new NotFoundError('User not found', 'USER_NOT_FOUND');
  }

  return toSafeUserDTO(user);
}

export async function updateUserProfile(
  userId: string,
  input: UpdateProfileInput
): Promise<SafeUserDTO> {
  const user = await UserModel.findById(userId);
  if (!user) {
    throw new NotFoundError('User not found', 'USER_NOT_FOUND');
  }

  let phoneChanged = false;

  if (input.phone && input.phone !== user.phone) {
    const existingPhoneUser = await UserModel.findOne({
      phone: input.phone,
      _id: { $ne: user._id },
    })
      .select('_id')
      .lean();

    if (existingPhoneUser) {
      throw new ConflictError(
        'Phone number is already registered to another account',
        [{ field: 'phone', message: 'Phone number is already in use' }],
        'PHONE_IN_USE'
      );
    }

    user.phone = input.phone;
    // Reset phone OTP verification whenever phone number changes
    user.isPhoneVerified = false;
    phoneChanged = true;
  }

  if (input.fullName !== undefined) {
    user.fullName = input.fullName;
  }

  if (input.preferredArea !== undefined) {
    user.preferredArea = input.preferredArea;
  }

  await user.save();

  logger.info('User profile updated', {
    userId: user._id.toString(),
    phoneChanged,
  });

  return toSafeUserDTO(user);
}

export async function changeUserPassword(
  userId: string,
  input: ChangePasswordInput
): Promise<void> {
  const user = await UserModel.findById(userId).select('+passwordHash');
  if (!user) {
    throw new NotFoundError('User not found', 'USER_NOT_FOUND');
  }

  const isCurrentValid = await verifyPassword(input.currentPassword, user.passwordHash);
  if (!isCurrentValid) {
    throw new UnauthorizedError('Current password is incorrect', 'INVALID_CREDENTIALS');
  }

  user.passwordHash = await hashPassword(input.newPassword);
  await user.save();

  await logoutAllSessions(user._id.toString());

  logger.info('User changed password and revoked active sessions', {
    userId: user._id.toString(),
  });
}
