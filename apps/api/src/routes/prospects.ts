import { Router } from 'express';
import multer from 'multer';
import { parse } from 'csv-parse/sync';
import { ok, fail } from '@outreach/shared';
import { Campaign, Prospect, EmailConversation, SendJob } from '@outreach/db';
import { requireAuth } from '../middleware/auth';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2_000_000 } });

router.post('/campaigns/:campaignId/prospects/import', requireAuth, upload.single('file'), async (req, res) => {
  const campaign = await Campaign.findById(req.params.campaignId);
  if (!campaign) {
    res.status(404).json(fail('NOT_FOUND', 'Campaign not found'));
    return;
  }
  if (!req.file) {
    res.status(400).json(fail('VALIDATION_ERROR', 'CSV file is required'));
    return;
  }

  let rows: Array<Record<string, string>>;
  try {
    rows = parse(req.file.buffer, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    }) as Array<Record<string, string>>;
  } catch {
    res.status(400).json(fail('CSV_PARSE_ERROR', 'Could not parse CSV'));
    return;
  }

  const created = [];
  const duplicates = [];
  const invalid = [];

  for (const row of rows) {
    const email = (row.email || '').toLowerCase().trim();
    const firstName = (row.firstName || '').trim();
    const lastName = (row.lastName || '').trim();
    if (!email || !firstName || !lastName) {
      invalid.push(row);
      continue;
    }
    if (email.includes('replace_with_your_test_email')) {
      invalid.push({ ...row, reason: 'Replace placeholder email before import' });
      continue;
    }

    try {
      const prospect = await Prospect.create({
        campaignId: campaign._id,
        mailboxId: campaign.mailboxId,
        firstName,
        lastName,
        email,
        company: (row.company || '').trim(),
        title: (row.title || '').trim(),
        status: 'pending',
        currentStep: 0,
      });
      created.push(prospect);
    } catch (err: unknown) {
      const code = (err as { code?: number }).code;
      if (code === 11000) {
        duplicates.push(email);
      } else {
        invalid.push(row);
      }
    }
  }

  res.status(201).json(
    ok({
      imported: created.length,
      duplicates: duplicates.length,
      invalid: invalid.length,
      duplicateEmails: duplicates,
      prospects: created,
    })
  );
});

router.get('/campaigns/:campaignId/prospects', requireAuth, async (req, res) => {
  const filter: Record<string, unknown> = { campaignId: req.params.campaignId };
  if (req.query.status) filter.status = String(req.query.status);
  const prospects = await Prospect.find(filter).sort({ createdAt: -1 });
  res.json(ok(prospects));
});

router.get('/prospects/:id', requireAuth, async (req, res) => {
  const prospect = await Prospect.findById(req.params.id);
  if (!prospect) {
    res.status(404).json(fail('NOT_FOUND', 'Prospect not found'));
    return;
  }
  const conversations = await EmailConversation.find({ prospectId: prospect._id }).sort({
    createdAt: 1,
  });
  res.json(ok({ prospect, conversations }));
});

router.get('/prospects/:id/conversations', requireAuth, async (req, res) => {
  const conversations = await EmailConversation.find({ prospectId: req.params.id }).sort({
    createdAt: 1,
  });
  res.json(ok(conversations));
});

router.delete('/prospects/:id', requireAuth, async (req, res) => {
  const prospect = await Prospect.findById(req.params.id);
  if (!prospect) {
    res.status(404).json(fail('NOT_FOUND', 'Prospect not found'));
    return;
  }

  const prospectId = prospect._id;
  const [jobs, conversations] = await Promise.all([
    SendJob.deleteMany({ prospectId }),
    EmailConversation.deleteMany({ prospectId }),
  ]);
  await prospect.deleteOne();

  res.json(
    ok({
      deleted: true,
      id: req.params.id,
      removed: {
        jobs: jobs.deletedCount,
        conversations: conversations.deletedCount,
      },
    })
  );
});

export default router;
