import mongoose, { Document, Schema } from 'mongoose';
import { PILOT_AREAS } from '../../validators/common.validator';

export type PilotArea = (typeof PILOT_AREAS)[number];

export const USER_ROLES = ['customer', 'provider', 'admin'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const PUBLIC_REGISTRATION_ROLES = ['customer', 'provider'] as const;
export type PublicRegistrationRole = (typeof PUBLIC_REGISTRATION_ROLES)[number];

export const ACCOUNT_STATUSES = ['active', 'suspended'] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

export interface IUser {
  fullName: string;
  email: string;
  phone: string;
  passwordHash: string;
  role: UserRole;
  isPhoneVerified: boolean;
  accountStatus: AccountStatus;
  preferredArea?: PilotArea;
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface IUserDocument extends IUser, Document {
  _id: mongoose.Types.ObjectId;
}

export interface SafeUserDTO {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
  isPhoneVerified: boolean;
  accountStatus: AccountStatus;
  preferredArea?: PilotArea;
  createdAt: Date;
}

const userSchema = new Schema<IUserDocument>(
  {
    fullName: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
      minlength: [2, 'Full name must be at least 2 characters'],
      maxlength: [100, 'Full name cannot exceed 100 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email address is required'],
      trim: true,
      lowercase: true,
      unique: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email address'],
    },
    phone: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true,
      unique: true,
      match: [/^[6-9]\d{9}$/, 'Phone number must be a valid 10-digit Indian mobile number'],
    },
    passwordHash: {
      type: String,
      required: [true, 'Password hash is required'],
      select: false,
    },
    role: {
      type: String,
      enum: USER_ROLES,
      default: 'customer',
      required: true,
    },
    isPhoneVerified: {
      type: Boolean,
      default: false,
    },
    accountStatus: {
      type: String,
      enum: ACCOUNT_STATUSES,
      default: 'active',
    },
    preferredArea: {
      type: String,
      enum: PILOT_AREAS,
    },
    lastLoginAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        delete ret.passwordHash;
        return ret;
      },
    },
  }
);

userSchema.index({ role: 1, accountStatus: 1 });

export function toSafeUserDTO(user: IUserDocument): SafeUserDTO {
  const dto: SafeUserDTO = {
    id: user._id.toString(),
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    role: user.role,
    isPhoneVerified: user.isPhoneVerified,
    accountStatus: user.accountStatus,
    createdAt: user.createdAt,
  };

  if (user.preferredArea) {
    dto.preferredArea = user.preferredArea;
  }

  return dto;
}

export const UserModel =
  (mongoose.models.User as mongoose.Model<IUserDocument> | undefined) ??
  mongoose.model<IUserDocument>('User', userSchema, 'users');
