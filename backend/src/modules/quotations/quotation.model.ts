import mongoose, { Document, Schema } from 'mongoose';

export const QUOTATION_STATUSES = [
  'pending',
  'accepted',
  'rejected',
  'closed',
  'withdrawn',
] as const;
export type QuotationStatus = (typeof QUOTATION_STATUSES)[number];

export interface IQuotation {
  requestId: mongoose.Types.ObjectId;
  invitationId: mongoose.Types.ObjectId;
  providerId: mongoose.Types.ObjectId;
  providerUserId: mongoose.Types.ObjectId;
  quotedAmountPaise: number;
  estimatedDurationMinutes: number;
  notes?: string;
  status: QuotationStatus;
  withdrawnAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface IQuotationDocument extends IQuotation, Document {
  _id: mongoose.Types.ObjectId;
}

const quotationSchema = new Schema<IQuotationDocument>(
  {
    requestId: {
      type: Schema.Types.ObjectId,
      ref: 'ServiceRequest',
      required: true,
    },
    invitationId: {
      type: Schema.Types.ObjectId,
      ref: 'Invitation',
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
    quotedAmountPaise: {
      type: Number,
      required: true,
      min: [0, 'Quoted amount cannot be negative'],
      validate: {
        validator: Number.isInteger,
        message: 'Quoted amount must be an integer in paise',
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
    notes: {
      type: String,
      trim: true,
      maxlength: [500, 'Notes cannot exceed 500 characters'],
    },
    status: {
      type: String,
      enum: QUOTATION_STATUSES,
      default: 'pending',
    },
    withdrawnAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

// Business Rules 6 & 8: At most one quotation per provider per service request
quotationSchema.index({ requestId: 1, providerId: 1 }, { unique: true });
quotationSchema.index({ providerUserId: 1, status: 1, createdAt: -1 });
quotationSchema.index({ requestId: 1, status: 1, quotedAmountPaise: 1 });

export const QuotationModel =
  (mongoose.models.Quotation as mongoose.Model<IQuotationDocument> | undefined) ??
  mongoose.model<IQuotationDocument>('Quotation', quotationSchema, 'quotations');
