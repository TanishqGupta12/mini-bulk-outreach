import { Router } from 'express';
import { ok } from '@outreach/shared';
import { Campaign, Prospect, EmailConversation, SendJob } from '@outreach/db';
import { requireAuth } from '../middleware/auth';

const router = Router();

router.get('/dashboard/stats', requireAuth, async (_req, res) => {
  const [
    prospects,
    sent,
    replies,
    interested,
    failed,
    activeCampaigns,
    jobsByStatus,
  ] = await Promise.all([
    Prospect.countDocuments(),
    EmailConversation.countDocuments({ direction: 'outbound', status: 'sent' }),
    EmailConversation.countDocuments({ direction: 'inbound', status: 'replied' }),
    Prospect.countDocuments({ classification: 'INTERESTED' }),
    SendJob.countDocuments({ status: 'failed' }),
    Campaign.countDocuments({ status: 'active' }),
    SendJob.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
  ]);

  res.json(
    ok({
      prospects,
      sent,
      replies,
      interested,
      failed,
      activeCampaigns,
      jobsByStatus: Object.fromEntries(jobsByStatus.map((j) => [j._id, j.count])),
    })
  );
});

export default router;
