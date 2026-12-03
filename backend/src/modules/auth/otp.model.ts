import mongoose, { Document, Schema } from 'mongoose';

export const OTP_PURPOSES = ['phone_verification', 'password_reset'] as const;
export type OtpPurpose = (typeof OTP_PURPOSES)[number];

export interface IOtp {
  userId: mongoose.Types.ObjectId;
  phone: string;
  purpose: OtpPurpose;
  otpHash: string;
  attempts: number;
  maxAttempts: number;
  expiresAt: Date;
  consumedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface IOtpDocument extends IOtp, Document {
  _id: mongoose.Types.ObjectId;
}

const otpSchema = new Schema<IOtpDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
      match: [/^[6-9]\d{9}$/, 'Phone number must be a valid 10-digit Indian mobile number'],
    },
    purpose: {
      type: String,
      enum: OTP_PURPOSES,
      required: true,
    },
    otpHash: {
      type: String,
      required: true,
    },
    attempts: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
    maxAttempts: {
      type: Number,
      default: 5,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    consumedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

otpSchema.index({ userId: 1, purpose: 1, consumedAt: 1 });
otpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const OtpModel =
  (mongoose.models.Otp as mongoose.Model<IOtpDocument> | undefined) ??
  mongoose.model<IOtpDocument>('Otp', otpSchema, 'otps');
