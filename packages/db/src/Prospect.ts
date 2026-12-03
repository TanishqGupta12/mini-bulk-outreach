import mongoose, { Schema, Document, Types } from 'mongoose';
import {
  PROSPECT_STATUSES,
  CLASSIFICATIONS,
  type ProspectStatus,
  type Classification,
} from '@outreach/shared';

export interface IProspect extends Document {
  campaignId: Types.ObjectId;
  mailboxId?: Types.ObjectId;
  firstName: string;
  lastName: string;
  email: string;
  company: string;
  title: string;
  status: ProspectStatus;
  currentStep: number;
  lastOutboundAt?: Date;
  lastInboundAt?: Date;
  repliedAt?: Date;
  stoppedReason?: string;
  lastEmailConversationId?: Types.ObjectId;
  lastProviderThreadId?: string;
  classification?: Classification;
  createdAt: Date;
  updatedAt: Date;
}

const ProspectSchema = new Schema<IProspect>(
  {
    campaignId: { type: Schema.Types.ObjectId, ref: 'Campaign', required: true },
    mailboxId: { type: Schema.Types.ObjectId, ref: 'Mailbox' },
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    company: { type: String, default: '', trim: true },
    title: { type: String, default: '', trim: true },
    status: { type: String, enum: PROSPECT_STATUSES, default: 'pending' },
    currentStep: { type: Number, default: 0 },
    lastOutboundAt: { type: Date },
    lastInboundAt: { type: Date },
    repliedAt: { type: Date },
    stoppedReason: { type: String },
    lastEmailConversationId: { type: Schema.Types.ObjectId, ref: 'EmailConversation' },
    lastProviderThreadId: { type: String },
    classification: { type: String, enum: CLASSIFICATIONS },
  },
  { timestamps: true }
);

ProspectSchema.index({ campaignId: 1, email: 1 }, { unique: true });
ProspectSchema.index({ campaignId: 1, status: 1 });
ProspectSchema.index({ lastProviderThreadId: 1 });
ProspectSchema.index({ email: 1, mailboxId: 1 });

export const Prospect = mongoose.model<IProspect>('Prospect', ProspectSchema);
