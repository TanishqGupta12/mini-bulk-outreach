'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { api } from '@/lib/api';
import { usePolling } from '@/lib/usePolling';

type InboxItem = {
  _id: string;
  subject: string;
  snippet?: string;
  classification?: string;
  repliedAt?: string;
  createdAt: string;
  prospectId?: { _id: string; firstName: string; lastName: string; email: string };
  campaignId?: { _id: string; name: string };
};

export default function InboxPage() {
  const [items, setItems] = useState<InboxItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await api<InboxItem[]>('/api/inbox');
    if (res.success) setItems(res.data);
    else setError(res.error.message);
  }, []);

  usePolling(load, 3000);

  async function remove(id: string) {
    if (!confirm('Delete this inbox reply?')) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    const res = await api(`/api/inbox/${id}`, { method: 'DELETE' });
    setBusy(false);
    if (!res.success) setError(res.error.message);
    else {
      setMessage('Inbox item deleted.');
      void load();
    }
  }

  async function clearAll() {
    if (!confirm('Delete all inbox replies?')) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    const res = await api<{ deleted: number }>('/api/inbox', { method: 'DELETE' });
    setBusy(false);
    if (!res.success) setError(res.error.message);
    else {
      setMessage(`Deleted ${res.data.deleted} inbox item(s).`);
      void load();
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Inbox</h1>
          <p className="muted">Matched inbound replies from EmailConversation.</p>
        </div>
        <button className="btn danger" disabled={busy || items.length === 0} onClick={() => void clearAll()}>
          Clear inbox
        </button>
      </div>
      {error && <div className="error">{error}</div>}
      {message && <div className="card" style={{ background: '#e6f4ef' }}>{message}</div>}
      <div className="card">
        {items.length === 0 ? (
          <div className="empty">No replies yet.</div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>From</th>
                <th>Campaign</th>
                <th>Snippet</th>
                <th>Classification</th>
                <th>When</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item._id}>
                  <td>
                    {item.prospectId ? (
                      <Link href={`/prospects/${item.prospectId._id}`}>
                        {item.prospectId.firstName} {item.prospectId.lastName}
                        <div className="muted">{item.prospectId.email}</div>
                      </Link>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td>
                    {item.campaignId ? (
                      <Link href={`/campaigns/${item.campaignId._id}`}>{item.campaignId.name}</Link>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td>{item.snippet || item.subject}</td>
                  <td>
                    {item.classification ? (
                      <span className={`badge ${item.classification}`}>{item.classification}</span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td>{new Date(item.repliedAt || item.createdAt).toLocaleString()}</td>
                  <td>
                    <button
                      className="btn danger"
                      disabled={busy}
                      onClick={() => void remove(item._id)}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
