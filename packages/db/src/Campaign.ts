import mongoose, { Schema, Document, Types } from 'mongoose';
import { CAMPAIGN_STATUSES, type CampaignStatus } from '@outreach/shared';

export interface ISequenceStep {
  stepNumber: number;
  subject: string;
  body: string;
  delayMinutes: number;
}

export interface ICampaign extends Document {
  name: string;
  status: CampaignStatus;
  mailboxId: Types.ObjectId;
  steps: ISequenceStep[];
  activatedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const SequenceStepSchema = new Schema<ISequenceStep>(
  {
    stepNumber: { type: Number, required: true },
    subject: { type: String, required: true },
    body: { type: String, required: true },
    delayMinutes: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const CampaignSchema = new Schema<ICampaign>(
  {
    name: { type: String, required: true, trim: true },
    status: { type: String, enum: CAMPAIGN_STATUSES, default: 'draft' },
    mailboxId: { type: Schema.Types.ObjectId, ref: 'Mailbox', required: true },
    steps: {
      type: [SequenceStepSchema],
      validate: {
        validator: (v: ISequenceStep[]) => Array.isArray(v) && v.length >= 2,
        message: 'Campaign must have at least 2 steps',
      },
    },
    activatedAt: { type: Date },
  },
  { timestamps: true }
);

CampaignSchema.index({ status: 1 });
CampaignSchema.index({ mailboxId: 1 });

export const Campaign = mongoose.model<ICampaign>('Campaign', CampaignSchema);
