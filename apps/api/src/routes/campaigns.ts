import { Router } from 'express';
import { z } from 'zod';
import { ok, fail } from '@outreach/shared';
import { Campaign, Mailbox, Prospect, SendJob, EmailConversation } from '@outreach/db';
import { requireAuth } from '../middleware/auth';
import { activateCampaign } from '../services/campaignActivation';

const router = Router();

const stepSchema = z.object({
  stepNumber: z.number().int().min(1),
  subject: z.string().min(1),
  body: z.string().min(1),
  delayMinutes: z.number().min(0),
});

const createSchema = z.object({
  name: z.string().min(1),
  mailboxId: z.string().min(1),
  steps: z.array(stepSchema).min(2),
});

router.get('/', requireAuth, async (_req, res) => {
  const campaigns = await Campaign.find().sort({ createdAt: -1 }).populate('mailboxId', 'email status');
  res.json(ok(campaigns));
});

router.post('/', requireAuth, async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json(fail('VALIDATION_ERROR', 'Invalid campaign', parsed.error.flatten()));
    return;
  }

  const mailbox = await Mailbox.findById(parsed.data.mailboxId);
  if (!mailbox || mailbox.status !== 'connected') {
    res.status(400).json(fail('INVALID_MAILBOX', 'Mailbox must be connected'));
    return;
  }

  const campaign = await Campaign.create({
    name: parsed.data.name,
    mailboxId: parsed.data.mailboxId,
    steps: parsed.data.steps,
    status: 'draft',
  });

  res.status(201).json(ok(campaign));
});

router.get('/:id', requireAuth, async (req, res) => {
  const campaign = await Campaign.findById(req.params.id).populate('mailboxId', 'email status');
  if (!campaign) {
    res.status(404).json(fail('NOT_FOUND', 'Campaign not found'));
    return;
  }
  const prospectCount = await Prospect.countDocuments({ campaignId: campaign._id });
  const jobStats = await SendJob.aggregate([
    { $match: { campaignId: campaign._id } },
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ]);
  res.json(ok({ campaign, prospectCount, jobStats }));
});

router.patch('/:id', requireAuth, async (req, res) => {
  const campaign = await Campaign.findById(req.params.id);
  if (!campaign) {
    res.status(404).json(fail('NOT_FOUND', 'Campaign not found'));
    return;
  }
  if (campaign.status === 'active') {
    res.status(400).json(fail('LOCKED', 'Pause campaign before editing'));
    return;
  }

  const parsed = createSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json(fail('VALIDATION_ERROR', 'Invalid update', parsed.error.flatten()));
    return;
  }

  if (parsed.data.name) campaign.name = parsed.data.name;
  if (parsed.data.mailboxId) campaign.mailboxId = parsed.data.mailboxId as never;
  if (parsed.data.steps) campaign.steps = parsed.data.steps;
  await campaign.save();
  res.json(ok(campaign));
});

router.post('/:id/activate', requireAuth, async (req, res) => {
  try {
    const result = await activateCampaign(req.params.id);
    res.json(ok(result));
  } catch (err) {
    const e = err as { status?: number; code?: string; message: string };
    res.status(e.status ?? 500).json(fail(e.code ?? 'ACTIVATE_FAILED', e.message));
  }
});

router.post('/:id/pause', requireAuth, async (req, res) => {
  const campaign = await Campaign.findByIdAndUpdate(
    req.params.id,
    { status: 'paused' },
    { new: true }
  );
  if (!campaign) {
    res.status(404).json(fail('NOT_FOUND', 'Campaign not found'));
    return;
  }
  res.json(ok(campaign));
});

router.delete('/:id', requireAuth, async (req, res) => {
  const campaign = await Campaign.findById(req.params.id);
  if (!campaign) {
    res.status(404).json(fail('NOT_FOUND', 'Campaign not found'));
    return;
  }

  const campaignId = campaign._id;
  const [jobs, prospects, conversations] = await Promise.all([
    SendJob.deleteMany({ campaignId }),
    Prospect.deleteMany({ campaignId }),
    EmailConversation.deleteMany({ campaignId }),
  ]);
  await campaign.deleteOne();

  res.json(
    ok({
      deleted: true,
      id: req.params.id,
      removed: {
        jobs: jobs.deletedCount,
        prospects: prospects.deletedCount,
        conversations: conversations.deletedCount,
      },
    })
  );
});

export default router;
