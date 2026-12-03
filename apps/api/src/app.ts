import express from 'express';
import cors from 'cors';
import { fail } from '@outreach/shared';
import { config } from './config';
import authRoutes from './routes/auth';
import mailboxRoutes from './routes/mailboxes';
import campaignRoutes from './routes/campaigns';
import prospectRoutes from './routes/prospects';
import inboxRoutes from './routes/inbox';
import jobRoutes from './routes/jobs';
import dashboardRoutes from './routes/dashboard';
import webhookRoutes from './routes/webhooks';
import devRoutes from './routes/dev';

function allowedCorsOrigins(): string[] {
  const fromFrontend = config.frontendUrl
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return [...new Set([...fromFrontend, ...config.corsOrigins, 'http://localhost:3000'])];
}

export function createApp() {
  const app = express();
  const origins = allowedCorsOrigins();

  app.use(
    cors({
      origin(origin, callback) {
        // Non-browser clients (curl, server-to-server) send no Origin.
        if (!origin) {
          callback(null, true);
          return;
        }
        if (origins.includes(origin) || origins.includes('*')) {
          callback(null, true);
          return;
        }
        console.warn(`[cors] blocked origin: ${origin}; allowed=${origins.join(',')}`);
        callback(null, false);
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'x-admin-api-key'],
    })
  );

  // Webhooks need raw body for signature verification — mount before json parser
  app.use('/api/webhooks', webhookRoutes);

  app.use(express.json({ limit: '2mb' }));

  app.get('/health', (_req, res) => {
    res.json({ success: true, data: { status: 'ok' } });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/mailboxes', mailboxRoutes);
  app.use('/api/campaigns', campaignRoutes);
  app.use('/api', prospectRoutes);
  app.use('/api', inboxRoutes);
  app.use('/api', jobRoutes);
  app.use('/api', dashboardRoutes);
  app.use('/api', devRoutes);

  app.use((_req, res) => {
    res.status(404).json(fail('NOT_FOUND', 'Route not found'));
  });

  app.use(
    (
      err: Error,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      console.error('[api]', err);
      res.status(500).json(fail('INTERNAL_ERROR', err.message || 'Internal error'));
    }
  );

  return app;
}
