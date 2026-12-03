# Mini Bulk Outreach Platform (Nylas-powered)

Production-style take-home: connect a mailbox via Nylas, import CSV prospects, schedule multi-step sequences through **MongoDB + RabbitMQ + cron + workers**, store every outbound/inbound message in **EmailConversation**, detect replies via webhooks, classify them, and cancel remaining follow-ups.

## Stack

| Service | Tech |
|---|---|
| `apps/web` | Next.js 14 |
| `apps/api` | Express + MongoDB + RabbitMQ producer |
| `apps/worker` | RabbitMQ consumers + node-cron |
| `packages/db` | Mongoose models |
| `packages/queue` | RabbitMQ helpers |
| `packages/shared` | Classifier, templates, constants |

## Architecture invariant

- **MongoDB** is the source of truth for jobs, prospects, conversations, and webhooks.
- **RabbitMQ** executes SEND and EVENTS work (not Mongo-only polling).
- **Cron** publishes due `SendJob`s to RabbitMQ and runs maintenance (quota reset / stuck jobs).
- Workers **reload Mongo state before every send** and skip replied/paused/quota-exceeded cases.

```
Activate → SendJobs (queued) → Cron publishes due jobs → RabbitMQ outreach.send
  → Worker claims job → Nylas send → EmailConversation outbound
  → schedule next step SendJob

Reply → Nylas webhook → WebhookEvent (idempotent) → RabbitMQ outreach.events
  → Worker creates inbound EmailConversation + classification
  → Prospect.status=replied → cancel remaining SendJobs
```

## Quick start (local)

### 1. Prerequisites

- Node.js 20+
- Docker (MongoDB + RabbitMQ)

### 2. Environment

```bash
cp .env.example .env
# Edit Nylas keys when ready for live send. DRY_RUN=true works without Nylas.
```

Default demo login (seeded on API boot):

- Email: `admin@example.com`
- Password: `admin123456`

### 3. Infrastructure

```bash
docker compose up -d mongo rabbitmq
```

RabbitMQ management UI: http://localhost:15672 (guest/guest)

### 4. Install & run (three terminals)

```bash
npm install
npm run build -w @outreach/shared && npm run build -w @outreach/db && npm run build -w @outreach/queue

npm run dev:api      # :4000
npm run dev:worker   # consumers + cron
npm run dev:web      # :3000
```

### 4.1 .  One script (API + worker + web)

```bash
  bash scripts/dev.sh
```

### 5. Full Docker stack

```bash
cp .env.example .env
docker compose up --build
```

- Web: http://localhost:3000  
- API: http://localhost:4000  
- Health: http://localhost:4000/health  

## RabbitMQ topology

| Name | Value |
|---|---|
| Exchange | `outreach.execution` (topic) |
| DLX | `outreach.execution.dlx` |
| SEND queue | `outreach.send` · routing key `job.send` |
| EVENTS queue | `outreach.events` · routing key `event.webhook` |
| DLQ | `outreach.dlq` |
| Prefetch | `RABBITMQ_PREFETCH` (default 5) |

**Ack policy:** consumers ack only after durable Mongo updates. Failures after max attempts mark the job `failed` and dead-letter via nack without requeue where appropriate.

**Duplicate send guard:** atomic claim `queued|published → processing`, unique `idempotencyKey` (`prospectId:stepNumber`), and skip if outbound `EmailConversation` already exists for the job.

## Cron schedules

| Job | Default | Behavior |
|---|---|---|
| Due-job publisher | `*/1 * * * *` | Find `SendJob` with `status=queued` and `dueAt<=now`, publish to RabbitMQ, set `published` |
| Maintenance | `*/5 * * * *` | Reset mailbox daily counters; requeue stuck `processing` / stale `published` jobs |

Locks use the Mongo `locks` collection so only one scheduler instance runs each tick. Look for `[cron] due-jobs` / `[cron] maintenance` log lines as scheduler heartbeats.

## Data models (mandatory)

- **Prospect** — status machine; unique `(campaignId, email)`
- **EmailConversation** — every outbound + inbound message; Inbox/timeline reads from this collection
- **SendJob** — scheduling, attempts, cancellation, idempotency
- **WebhookEvent** — unique `providerEventId` for idempotent webhook handling
- Also: User, Mailbox, Campaign (embedded `steps[]`)

## Nylas setup (manual dashboard)

1. Create a free Nylas v3 app.
2. Set OAuth redirect URI to `NYLAS_REDIRECT_URI` (e.g. `http://localhost:4000/api/mailboxes/nylas/callback` or your public API URL).
3. Create a webhook for `message.created` pointing to  
   `https://<public-host>/api/webhooks/nylas` (use ngrok for local).
4. Copy API key, client id/secret, webhook secret into `.env`.
5. Set `DRY_RUN=false` for real sends.

Webhook challenge (GET/POST with `challenge`) and HMAC signature verification (`x-nylas-signature`) are implemented.

## Classification

Labels (from assignment assets): `INTERESTED | NOT_INTERESTED | OOO_AUTOMATED | OTHER`

- Default: rule-based classifier (`packages/shared`)
- Optional: set `OPENAI_API_KEY` for AI classification with rules fallback
- Classification failure **never** blocks stop-sequence

Test fixture: `task_assets/sample_classify_replies.json`

```bash
npm run test -w @outreach/shared
```

## CSV import

Use `task_assets/demo_prospects.csv` after replacing every `REPLACE_WITH_YOUR_TEST_EMAIL_…` with inboxes **you control**. Placeholder emails are rejected on import.

## API overview

Auth: `Authorization: Bearer <jwt>` or `x-admin-api-key: <ADMIN_API_KEY>`

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/auth/login` | Login |
| GET | `/api/mailboxes/nylas/connect` | Start OAuth |
| GET/POST | `/api/campaigns` | List/create |
| POST | `/api/campaigns/:id/activate` | Create step-1 jobs + publish due |
| POST | `/api/campaigns/:id/prospects/import` | CSV multipart |
| GET | `/api/inbox` | Inbound conversations |
| GET | `/api/jobs` | SendJob list |
| GET | `/api/dashboard/stats` | Totals |
| GET/POST | `/api/webhooks/nylas` | Nylas webhooks |

Response envelope: `{ success, data }` or `{ success: false, error: { code, message } }`.

## Testing

```bash
# Unit: template + classifier samples
npm test

# Manual DRY_RUN flow
# 1. Login → create campaign (or seed mailbox manually for DRY_RUN without OAuth)
# 2. For DRY_RUN without Nylas OAuth, insert a connected Mailbox via mongo shell, then create campaign
# 3. Import CSV with your emails
# 4. Activate → watch worker logs + Jobs page
# 5. POST sample webhook fixture to /api/webhooks/nylas to simulate reply
```

Simulate reply locally (after a prospect exists with matching email / thread):

```bash
curl -X POST http://localhost:4000/api/webhooks/nylas \
  -H 'Content-Type: application/json' \
  -d @task_assets/sample_nylas_webhook_reply.json
```

## E2E test results

> **Update this section after you personally complete live Nylas testing.**  
> Unit/DRY_RUN alone is not sufficient for submission.

| Check | Status | Notes |
|---|---|---|
| Boot stack (mongo/rabbit/api/worker/web) | Pending live proof | |
| Auth + protected APIs | Pending live proof | |
| Real Nylas OAuth mailbox connect | Pending live proof | Requires your Nylas app |
| Campaign ≥2 steps, short delays | Pending live proof | |
| CSV import ≥5 controlled emails | Pending live proof | |
| Activate → SendJobs → RabbitMQ → worker | Pending live proof | |
| Real outbound email received | Pending live proof | Set `DRY_RUN=false` |
| Outbound EmailConversation with provider ids | Pending live proof | |
| Follow-up SendJob scheduled | Pending live proof | |
| Real reply webhook (public HTTPS) | Pending live proof | ngrok/deploy |
| Inbound EmailConversation + classification | Pending live proof | |
| Remaining jobs cancelled / no further send | Pending live proof | **Critical** |
| Webhook idempotency (replay) | Pending live proof | |
| Duplicate send guard | Pending live proof | |
| Quota / retry / DRY_RUN demo | DRY_RUN path implemented | |

Attach Loom/screenshots + timestamps before submitting.

## Trade-offs / limitations

- Single-operator auth (JWT + optional admin API key), not multi-tenant RBAC.
- Campaign steps are embedded documents (per assignment), not a separate collection.
- If Nylas accepts a send and the worker crashes before Mongo write, recovery relies on providerMessageId uniqueness + re-send guard; a rare duplicate risk remains and is documented.
- Bounce handling is minimal (`status=bounced` path exists conceptually; full DSN parsing is optional).
- AI classification is optional; rules cover the provided sample fixture.

## Submission checklist

- [x] RabbitMQ SEND + EVENTS execution
- [x] Prospect + EmailConversation models used end-to-end in API/UI
- [x] Real cron (due publisher + maintenance)
- [x] Nylas OAuth + send + webhook integration code
- [x] Docker Compose for web/api/worker/mongo/rabbitmq
- [x] `.env.example` without secrets
- [ ] Live E2E evidence pack (candidate must complete with own mailbox)

## Demo credentials

- UI: http://localhost:3000  
- `admin@example.com` / `admin123456`  
- Or header `x-admin-api-key` matching `ADMIN_API_KEY`
# mini-bulk-outreach
