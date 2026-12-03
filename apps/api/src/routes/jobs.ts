import { Router } from 'express';
import { ok, fail } from '@outreach/shared';
import { SendJob } from '@outreach/db';
import { requireAuth } from '../middleware/auth';

const router = Router();

const OPEN_STATUSES = ['queued', 'published', 'processing'] as const;

router.get('/jobs', requireAuth, async (req, res) => {
  const filter: Record<string, unknown> = {};
  if (req.query.status) filter.status = String(req.query.status);
  if (req.query.campaignId) filter.campaignId = String(req.query.campaignId);
  if (req.query.prospectId) filter.prospectId = String(req.query.prospectId);

  const jobs = await SendJob.find(filter)
    .sort({ updatedAt: -1 })
    .limit(200)
    .populate('prospectId', 'firstName lastName email status')
    .populate('campaignId', 'name');

  res.json(ok(jobs));
});

router.post('/jobs/cancel-open', requireAuth, async (req, res) => {
  const filter: Record<string, unknown> = {
    status: { $in: [...OPEN_STATUSES] },
  };
  if (req.body?.campaignId) filter.campaignId = String(req.body.campaignId);

  const result = await SendJob.updateMany(filter, {
    $set: {
      status: 'cancelled',
      lastError: 'Cancelled manually (bulk)',
    },
  });

  res.json(ok({ cancelled: result.modifiedCount }));
});

router.post('/jobs/:id/cancel', requireAuth, async (req, res) => {
  const job = await SendJob.findById(req.params.id);
  if (!job) {
    res.status(404).json(fail('NOT_FOUND', 'Job not found'));
    return;
  }
  if (!OPEN_STATUSES.includes(job.status as (typeof OPEN_STATUSES)[number])) {
    res.status(400).json(fail('INVALID_STATE', `Cannot cancel job in status ${job.status}`));
    return;
  }

  job.status = 'cancelled';
  job.lastError = 'Cancelled manually';
  await job.save();
  res.json(ok(job));
});

router.delete('/jobs/:id', requireAuth, async (req, res) => {
  const job = await SendJob.findById(req.params.id);
  if (!job) {
    res.status(404).json(fail('NOT_FOUND', 'Job not found'));
    return;
  }
  if (job.status === 'processing') {
    res.status(400).json(fail('INVALID_STATE', 'Cannot delete a processing job; cancel it first'));
    return;
  }

  await job.deleteOne();
  res.json(ok({ deleted: true, id: req.params.id }));
});

router.delete('/jobs', requireAuth, async (req, res) => {
  const statuses = Array.isArray(req.body?.statuses)
    ? req.body.statuses.map(String)
    : ['cancelled', 'failed', 'sent'];

  const filter: Record<string, unknown> = {
    status: { $in: statuses },
  };
  if (req.body?.campaignId) filter.campaignId = String(req.body.campaignId);

  // Never bulk-delete open/processing jobs via this endpoint
  filter.status = {
    $in: statuses.filter((s: string) => !['queued', 'published', 'processing'].includes(s)),
  };

  const result = await SendJob.deleteMany(filter);
  res.json(ok({ deleted: result.deletedCount }));
});

export default router;
