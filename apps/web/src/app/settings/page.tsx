'use client';

import { useAuth } from '@/lib/auth';
import { API_URL } from '@/lib/api';

export default function SettingsPage() {
  const { user } = useAuth();

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Settings</h1>
          <p className="muted">Operator account and integration notes.</p>
        </div>
      </div>
      <div className="stack">
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Account</h3>
          <p>
            <strong>{user?.name}</strong>
            <br />
            {user?.email}
          </p>
        </div>
        <div className="card">
          <h3 style={{ marginTop: 0 }}>API</h3>
          <p className="muted">Frontend talks to:</p>
          <code>{API_URL}</code>
          <p className="muted" style={{ marginTop: '1rem' }}>
            Configure Nylas keys, webhook secret, and RabbitMQ in the server <code>.env</code>. Never
            put secrets in the frontend.
          </p>
        </div>
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Webhook URL</h3>
          <code>{API_URL}/api/webhooks/nylas</code>
          <p className="muted">
            Point your Nylas webhook (message.created) at a public HTTPS URL (ngrok or deploy).
          </p>
        </div>
      </div>
    </div>
  );
}
