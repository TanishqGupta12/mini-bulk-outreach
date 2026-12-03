import { Campaign, Prospect, SendJob } from '@outreach/db';
import { config } from '../config';
import { enqueueSendJob } from './rabbit';

export async function activateCampaign(campaignId: string) {
  const campaign = await Campaign.findById(campaignId);
  if (!campaign) {
    throw Object.assign(new Error('Campaign not found'), { status: 404, code: 'NOT_FOUND' });
  }
  if (!campaign.steps?.length || campaign.steps.length < 2) {
    throw Object.assign(new Error('Campaign needs at least 2 steps'), {
      status: 400,
      code: 'INVALID_STEPS',
    });
  }
  if (campaign.status === 'active') {
    throw Object.assign(new Error('Campaign already active'), {
      status: 409,
      code: 'ALREADY_ACTIVE',
    });
  }

  const prospects = await Prospect.find({
    campaignId: campaign._id,
    status: { $in: ['pending', 'failed'] },
  });

  if (prospects.length === 0) {
    throw Object.assign(new Error('No prospects to activate'), {
      status: 400,
      code: 'NO_PROSPECTS',
    });
  }

  const step1 = campaign.steps.find((s) => s.stepNumber === 1) ?? campaign.steps[0];
  const now = new Date();
  const dueAt = new Date(now.getTime() + (step1.delayMinutes || 0) * 60_000);
  const createdJobs = [];

  for (const prospect of prospects) {
    const idempotencyKey = `${prospect._id.toString()}:1`;
    let job = await SendJob.findOne({ idempotencyKey });
    if (!job) {
      job = await SendJob.create({
        campaignId: campaign._id,
        prospectId: prospect._id,
        mailboxId: campaign.mailboxId,
        stepNumber: 1,
        dueAt,
        status: 'queued',
        attempts: 0,
        maxAttempts:
          Number.isFinite(config.maxSendAttempts) && config.maxSendAttempts > 0
            ? config.maxSendAttempts
            : 3,
        idempotencyKey,
      });
    } else if (['cancelled', 'failed'].includes(job.status)) {
      job.status = 'queued';
      job.dueAt = dueAt;
      job.attempts = 0;
      job.lastError = undefined;
      job.publishedToQueueAt = undefined;
      await job.save();
    }

    prospect.status = 'scheduled';
    prospect.currentStep = 0;
    prospect.mailboxId = campaign.mailboxId;
    await prospect.save();
    createdJobs.push(job);

    if (dueAt.getTime() <= Date.now()) {
      job.status = 'published';
      job.publishedToQueueAt = new Date();
      await job.save();
      await enqueueSendJob({
        sendJobId: job._id.toString(),
        campaignId: campaign._id.toString(),
        prospectId: prospect._id.toString(),
        stepNumber: 1,
      });
    }
  }

  campaign.status = 'active';
  campaign.activatedAt = now;
  await campaign.save();

  return { campaign, jobsCreated: createdJobs.length };
}
