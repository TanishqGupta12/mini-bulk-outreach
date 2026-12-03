import { Router } from 'express';
import { ok, fail } from '@outreach/shared';
import { EmailConversation } from '@outreach/db';
import { requireAuth } from '../middleware/auth';

const router = Router();

router.get('/inbox', requireAuth, async (req, res) => {
  const filter: Record<string, unknown> = { direction: 'inbound' };
  if (req.query.classification) filter.classification = String(req.query.classification);
  if (req.query.campaignId) filter.campaignId = String(req.query.campaignId);

  const items = await EmailConversation.find(filter)
    .sort({ createdAt: -1 })
    .limit(100)
    .populate('prospectId', 'firstName lastName email company status classification')
    .populate('campaignId', 'name status');

  res.json(ok(items));
});

router.delete('/inbox/:id', requireAuth, async (req, res) => {
  const item = await EmailConversation.findOne({
    _id: req.params.id,
    direction: 'inbound',
  });
  if (!item) {
    res.status(404).json(fail('NOT_FOUND', 'Inbox item not found'));
    return;
  }
  await item.deleteOne();
  res.json(ok({ deleted: true, id: req.params.id }));
});

router.delete('/inbox', requireAuth, async (_req, res) => {
  const result = await EmailConversation.deleteMany({ direction: 'inbound' });
  res.json(ok({ deleted: result.deletedCount }));
});

export default router;
