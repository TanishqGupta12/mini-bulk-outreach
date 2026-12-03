import { Router } from 'express';
import { ok, classifyReplyRules } from '@outreach/shared';
import { requireAuth } from '../middleware/auth';

const router = Router();

router.post('/dev/classify', requireAuth, (req, res) => {
  const text = String(req.body?.text ?? '');
  res.json(ok(classifyReplyRules(text)));
});

export default router;
