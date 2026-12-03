import mongoose, { Document, Schema } from 'mongoose';
import { PILOT_AREAS } from '../../validators/common.validator';
import type { PilotArea } from '../users/user.model';

export const BOOKING_STATUSES = [
  'confirmed',
  'in_progress',
  'completed',
  'cancelled',
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const BOOKING_CANCELLED_BY = ['customer', 'provider', 'admin'] as const;
export type BookingCancelledBy = (typeof BOOKING_CANCELLED_BY)[number];

export interface IBooking {
  requestId: mongoose.Types.ObjectId;
  quotationId: mongoose.Types.ObjectId;
  customerId: mongoose.Types.ObjectId;
  providerId: mongoose.Types.ObjectId;
  providerUserId: mongoose.Types.ObjectId;
  categoryId: mongoose.Types.ObjectId;
  area: PilotArea;
  fullAddress: string;
  landmark?: string;
  preferredTimeSlot: string;
  agreedAmountPaise: number;
  estimatedDurationMinutes: number;
  status: BookingStatus;
  startedAt?: Date;
  completedAt?: Date;
  completionNotes?: string;
  cancelledAt?: Date;
  cancelledBy?: BookingCancelledBy;
  cancellationReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface IBookingDocument extends IBooking, Document {
  _id: mongoose.Types.ObjectId;
}

const bookingSchema = new Schema<IBookingDocument>(
  {
    requestId: {
      type: Schema.Types.ObjectId,
      ref: 'ServiceRequest',
      required: true,
      unique: true,
    },
    quotationId: {
      type: Schema.Types.ObjectId,
      ref: 'Quotation',
      required: true,
      unique: true,
    },
    customerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    providerId: {
      type: Schema.Types.ObjectId,
      ref: 'Provider',
      required: true,
    },
    providerUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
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
    fullAddress: {
      type: String,
      required: true,
      trim: true,
      maxlength: [300, 'Full address cannot exceed 300 characters'],
    },
    landmark: {
      type: String,
      trim: true,
      maxlength: [150, 'Landmark cannot exceed 150 characters'],
    },
    preferredTimeSlot: {
      type: String,
      required: true,
      trim: true,
      maxlength: [80, 'Preferred time slot cannot exceed 80 characters'],
    },
    agreedAmountPaise: {
      type: Number,
      required: true,
      min: [0, 'Agreed amount cannot be negative'],
      validate: {
        validator: Number.isInteger,
        message: 'Agreed amount must be an integer in paise',
      },
    },
    estimatedDurationMinutes: {
      type: Number,
      required: true,
      min: [15, 'Estimated duration must be at least 15 minutes'],
      max: [1440, 'Estimated duration cannot exceed 24 hours (1440 minutes)'],
      validate: {
        validator: Number.isInteger,
        message: 'Estimated duration must be an integer in minutes',
      },
    },
    status: {
      type: String,
      enum: BOOKING_STATUSES,
      default: 'confirmed',
    },
    startedAt: {
      type: Date,
    },
    completedAt: {
      type: Date,
    },
    completionNotes: {
      type: String,
      trim: true,
      maxlength: [500, 'Completion notes cannot exceed 500 characters'],
    },
    cancelledAt: {
      type: Date,
    },
    cancelledBy: {
      type: String,
      enum: BOOKING_CANCELLED_BY,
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

bookingSchema.index({ customerId: 1, status: 1, createdAt: -1 });
bookingSchema.index({ providerUserId: 1, status: 1, createdAt: -1 });
bookingSchema.index({ providerId: 1, status: 1, createdAt: -1 });

export const BookingModel =
  (mongoose.models.Booking as mongoose.Model<IBookingDocument> | undefined) ??
  mongoose.model<IBookingDocument>('Booking', bookingSchema, 'bookings');
