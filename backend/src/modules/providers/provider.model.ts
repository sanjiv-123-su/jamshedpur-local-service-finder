import mongoose, { Document, Schema } from 'mongoose';
import { PILOT_AREAS } from '../../validators/common.validator';
import type { PilotArea } from '../users/user.model';

export const PROVIDER_APPROVAL_STATUSES = [
  'pending',
  'approved',
  'rejected',
  'suspended',
] as const;
export type ProviderApprovalStatus = (typeof PROVIDER_APPROVAL_STATUSES)[number];

export interface IProvider {
  userId: mongoose.Types.ObjectId;
  displayName: string;
  bio?: string;
  categories: mongoose.Types.ObjectId[];
  serviceAreas: PilotArea[];
  experienceYears: number;
  baseVisitChargePaise: number;
  isAvailable: boolean;
  approvalStatus: ProviderApprovalStatus;
  approvalNotes?: string;
  approvedAt?: Date;
  approvedBy?: mongoose.Types.ObjectId;
  ratingAverage: number;
  totalReviews: number;
  completedBookingsCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface IProviderDocument extends IProvider, Document {
  _id: mongoose.Types.ObjectId;
}

export interface PublicProviderDTO {
  id: string;
  displayName: string;
  bio?: string;
  categories: string[];
  serviceAreas: PilotArea[];
  experienceYears: number;
  baseVisitChargePaise: number;
  isAvailable: boolean;
  ratingAverage: number;
  totalReviews: number;
  completedBookingsCount: number;
}

export interface OwnProviderDTO extends PublicProviderDTO {
  userId: string;
  approvalStatus: ProviderApprovalStatus;
  approvalNotes?: string;
  approvedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const providerSchema = new Schema<IProviderDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    displayName: {
      type: String,
      required: [true, 'Display name is required'],
      trim: true,
      minlength: [2, 'Display name must be at least 2 characters'],
      maxlength: [100, 'Display name cannot exceed 100 characters'],
    },
    bio: {
      type: String,
      trim: true,
      maxlength: [500, 'Bio cannot exceed 500 characters'],
    },
    categories: {
      type: [{ type: Schema.Types.ObjectId, ref: 'Category', required: true }],
      required: true,
      validate: {
        validator: (items: mongoose.Types.ObjectId[]) => items.length >= 1,
        message: 'At least one service category is required',
      },
    },
    serviceAreas: {
      type: [{ type: String, enum: PILOT_AREAS, required: true }],
      required: true,
      validate: {
        validator: (areas: string[]) => areas.length >= 1,
        message: 'At least one service area is required',
      },
    },
    experienceYears: {
      type: Number,
      required: true,
      min: [0, 'Experience cannot be negative'],
      max: [60, 'Experience cannot exceed 60 years'],
      validate: {
        validator: Number.isInteger,
        message: 'Experience years must be an integer',
      },
    },
    baseVisitChargePaise: {
      type: Number,
      required: true,
      min: [0, 'Base visit charge cannot be negative'],
      validate: {
        validator: Number.isInteger,
        message: 'Base visit charge must be an integer in paise',
      },
    },
    isAvailable: {
      type: Boolean,
      default: true,
    },
    approvalStatus: {
      type: String,
      enum: PROVIDER_APPROVAL_STATUSES,
      default: 'pending',
    },
    approvalNotes: {
      type: String,
      trim: true,
      maxlength: [500, 'Approval notes cannot exceed 500 characters'],
    },
    approvedAt: {
      type: Date,
    },
    approvedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    ratingAverage: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
    totalReviews: {
      type: Number,
      default: 0,
      min: 0,
    },
    completedBookingsCount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
  }
);

providerSchema.index({ approvalStatus: 1, isAvailable: 1, serviceAreas: 1, categories: 1 });

export function toPublicProviderDTO(provider: IProviderDocument): PublicProviderDTO {
  const dto: PublicProviderDTO = {
    id: provider._id.toString(),
    displayName: provider.displayName,
    categories: provider.categories.map((cat) => cat.toString()),
    serviceAreas: [...provider.serviceAreas],
    experienceYears: provider.experienceYears,
    baseVisitChargePaise: provider.baseVisitChargePaise,
    isAvailable: provider.isAvailable,
    ratingAverage: provider.ratingAverage,
    totalReviews: provider.totalReviews,
    completedBookingsCount: provider.completedBookingsCount,
  };

  if (provider.bio) {
    dto.bio = provider.bio;
  }

  return dto;
}

export function toOwnProviderDTO(provider: IProviderDocument): OwnProviderDTO {
  const dto: OwnProviderDTO = {
    ...toPublicProviderDTO(provider),
    userId: provider.userId.toString(),
    approvalStatus: provider.approvalStatus,
    createdAt: provider.createdAt,
    updatedAt: provider.updatedAt,
  };

  if (provider.approvalNotes) {
    dto.approvalNotes = provider.approvalNotes;
  }
  if (provider.approvedAt) {
    dto.approvedAt = provider.approvedAt;
  }

  return dto;
}

export const ProviderModel =
  (mongoose.models.Provider as mongoose.Model<IProviderDocument> | undefined) ??
  mongoose.model<IProviderDocument>('Provider', providerSchema, 'providers');
