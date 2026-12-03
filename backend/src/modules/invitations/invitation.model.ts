import mongoose, { Document, Schema } from 'mongoose';

export const INVITATION_STATUSES = [
  'pending',
  'accepted',
  'declined',
  'expired',
  'closed',
] as const;
export type InvitationStatus = (typeof INVITATION_STATUSES)[number];

export interface IInvitation {
  requestId: mongoose.Types.ObjectId;
  providerId: mongoose.Types.ObjectId;
  providerUserId: mongoose.Types.ObjectId;
  status: InvitationStatus;
  respondedAt?: Date;
  declineReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface IInvitationDocument extends IInvitation, Document {
  _id: mongoose.Types.ObjectId;
}

const invitationSchema = new Schema<IInvitationDocument>(
  {
    requestId: {
      type: Schema.Types.ObjectId,
      ref: 'ServiceRequest',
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
    status: {
      type: String,
      enum: INVITATION_STATUSES,
      default: 'pending',
    },
    respondedAt: {
      type: Date,
    },
    declineReason: {
      type: String,
      trim: true,
      maxlength: [300, 'Decline reason cannot exceed 300 characters'],
    },
  },
  {
    timestamps: true,
  }
);

// Business Rule 8: Prevent duplicate invitations for the same request + provider
invitationSchema.index({ requestId: 1, providerId: 1 }, { unique: true });
invitationSchema.index({ providerUserId: 1, status: 1, createdAt: -1 });

export const InvitationModel =
  (mongoose.models.Invitation as mongoose.Model<IInvitationDocument> | undefined) ??
  mongoose.model<IInvitationDocument>('Invitation', invitationSchema, 'invitations');
