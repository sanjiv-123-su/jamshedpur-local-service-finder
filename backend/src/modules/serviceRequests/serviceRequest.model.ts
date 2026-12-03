import mongoose, { Document, Schema } from 'mongoose';
import { PILOT_AREAS } from '../../validators/common.validator';
import type { PilotArea } from '../users/user.model';

export const SERVICE_REQUEST_STATUSES = [
  'open',
  'quoted',
  'assigned',
  'cancelled',
  'expired',
] as const;
export type ServiceRequestStatus = (typeof SERVICE_REQUEST_STATUSES)[number];

export interface IServiceRequest {
  customerId: mongoose.Types.ObjectId;
  categoryId: mongoose.Types.ObjectId;
  area: PilotArea;
  title: string;
  description: string;
  preferredTimeSlot: string;
  budgetPaise?: number;
  landmark?: string;
  fullAddress: string;
  status: ServiceRequestStatus;
  selectedProviderId?: mongoose.Types.ObjectId;
  selectedQuotationId?: mongoose.Types.ObjectId;
  cancelledAt?: Date;
  cancellationReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface IServiceRequestDocument extends IServiceRequest, Document {
  _id: mongoose.Types.ObjectId;
}

export interface ProviderPreviewServiceRequestDTO {
  id: string;
  categoryId: string;
  area: PilotArea;
  title: string;
  description: string;
  preferredTimeSlot: string;
  budgetPaise?: number;
  landmark?: string;
  status: ServiceRequestStatus;
  createdAt: Date;
}

export interface CustomerServiceRequestDTO extends ProviderPreviewServiceRequestDTO {
  customerId: string;
  fullAddress: string;
  selectedProviderId?: string;
  selectedQuotationId?: string;
  cancelledAt?: Date;
  cancellationReason?: string;
  updatedAt: Date;
}

const serviceRequestSchema = new Schema<IServiceRequestDocument>(
  {
    customerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    categoryId: {
      type: Schema.Types.ObjectId,
      ref: 'Category',
      required: true,
    },
    area: {
      type: String,
      enum: PILOT_AREAS,
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: [5, 'Title must be at least 5 characters'],
      maxlength: [120, 'Title cannot exceed 120 characters'],
    },
    description: {
      type: String,
      required: true,
      trim: true,
      minlength: [10, 'Description must be at least 10 characters'],
      maxlength: [1000, 'Description cannot exceed 1000 characters'],
    },
    preferredTimeSlot: {
      type: String,
      required: true,
      trim: true,
      maxlength: [80, 'Preferred time slot cannot exceed 80 characters'],
    },
    budgetPaise: {
      type: Number,
      min: [0, 'Budget cannot be negative'],
      validate: {
        validator: (v: number | undefined) => v === undefined || Number.isInteger(v),
        message: 'Budget must be an integer in paise',
      },
    },
    landmark: {
      type: String,
      trim: true,
      maxlength: [150, 'Landmark cannot exceed 150 characters'],
    },
    fullAddress: {
      type: String,
      required: true,
      trim: true,
      minlength: [5, 'Full address must be at least 5 characters'],
      maxlength: [300, 'Full address cannot exceed 300 characters'],
    },
    status: {
      type: String,
      enum: SERVICE_REQUEST_STATUSES,
      default: 'open',
    },
    selectedProviderId: {
      type: Schema.Types.ObjectId,
      ref: 'Provider',
    },
    selectedQuotationId: {
      type: Schema.Types.ObjectId,
      ref: 'Quotation',
    },
    cancelledAt: {
      type: Date,
    },
    cancellationReason: {
      type: String,
      trim: true,
      maxlength: [300, 'Cancellation reason cannot exceed 300 characters'],
    },
  },
  {
    timestamps: true,
  }
);

serviceRequestSchema.index({ customerId: 1, status: 1, createdAt: -1 });
serviceRequestSchema.index({ status: 1, categoryId: 1, area: 1 });

/**
 * Safe view for invited providers: hides exact fullAddress (Business Rule 13).
 */
export function toProviderPreviewServiceRequestDTO(
  doc: IServiceRequestDocument
): ProviderPreviewServiceRequestDTO {
  const dto: ProviderPreviewServiceRequestDTO = {
    id: doc._id.toString(),
    categoryId: doc.categoryId.toString(),
    area: doc.area,
    title: doc.title,
    description: doc.description,
    preferredTimeSlot: doc.preferredTimeSlot,
    status: doc.status,
    createdAt: doc.createdAt,
  };

  if (doc.budgetPaise !== undefined) dto.budgetPaise = doc.budgetPaise;
  if (doc.landmark) dto.landmark = doc.landmark;

  return dto;
}

/**
 * Full view for owning customer and admin.
 */
export function toCustomerServiceRequestDTO(
  doc: IServiceRequestDocument
): CustomerServiceRequestDTO {
  const dto: CustomerServiceRequestDTO = {
    ...toProviderPreviewServiceRequestDTO(doc),
    customerId: doc.customerId.toString(),
    fullAddress: doc.fullAddress,
    updatedAt: doc.updatedAt,
  };

  if (doc.selectedProviderId) {
    dto.selectedProviderId = doc.selectedProviderId.toString();
  }
  if (doc.selectedQuotationId) {
    dto.selectedQuotationId = doc.selectedQuotationId.toString();
  }
  if (doc.cancelledAt) dto.cancelledAt = doc.cancelledAt;
  if (doc.cancellationReason) dto.cancellationReason = doc.cancellationReason;

  return dto;
}

export const ServiceRequestModel =
  (mongoose.models.ServiceRequest as mongoose.Model<IServiceRequestDocument> | undefined) ??
  mongoose.model<IServiceRequestDocument>(
    'ServiceRequest',
    serviceRequestSchema,
    'serviceRequests'
  );
