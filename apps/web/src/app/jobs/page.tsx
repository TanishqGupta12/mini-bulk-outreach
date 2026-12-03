'use client';

import { useCallback, useState } from 'react';
import { api } from '@/lib/api';
import { usePolling } from '@/lib/usePolling';

type Job = {
  _id: string;
  stepNumber: number;
  status: string;
  dueAt: string;
  attempts: number;
  lastError?: string;
  idempotencyKey: string;
  prospectId?: { firstName: string; lastName: string; email: string };
  campaignId?: { name: string };
};

const OPEN = new Set(['queued', 'published', 'processing']);

export default function JobsPage() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [status, setStatus] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const q = status ? `?status=${status}` : '';
    const res = await api<Job[]>(`/api/jobs${q}`);
    if (res.success) setJobs(res.data);
    else setError(res.error.message);
  }, [status]);

  usePolling(load, 3000);

  async function cancelJob(id: string) {
    setBusy(true);
    setError(null);
    setMessage(null);
    const res = await api(`/api/jobs/${id}/cancel`, { method: 'POST' });
    setBusy(false);
    if (!res.success) setError(res.error.message);
    else {
      setMessage('Job cancelled.');
      void load();
    }
  }

  async function deleteJob(id: string) {
    if (!confirm('Delete this job record permanently?')) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    const res = await api(`/api/jobs/${id}`, { method: 'DELETE' });
    setBusy(false);
    if (!res.success) setError(res.error.message);
    else {
      setMessage('Job deleted.');
      void load();
    }
  }

  async function terminateOpen() {
    if (!confirm('Cancel all queued / published / processing jobs?')) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    const res = await api<{ cancelled: number }>('/api/jobs/cancel-open', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    setBusy(false);
    if (!res.success) setError(res.error.message);
    else {
      setMessage(`Terminated ${res.data.cancelled} open job(s).`);
      void load();
    }
  }

  async function clearFinished() {
    if (!confirm('Delete all cancelled / failed / sent job records?')) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    const res = await api<{ deleted: number }>('/api/jobs', {
      method: 'DELETE',
      body: JSON.stringify({ statuses: ['cancelled', 'failed', 'sent'] }),
    });
    setBusy(false);
    if (!res.success) setError(res.error.message);
    else {
      setMessage(`Deleted ${res.data.deleted} finished job(s).`);
      void load();
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Send jobs</h1>
          <p className="muted">Queued / published / processing / sent / failed / cancelled.</p>
        </div>
        <div className="row">
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            {['queued', 'published', 'processing', 'sent', 'failed', 'cancelled'].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <button className="btn danger" onClick={terminateOpen} disabled={busy}>
            Terminate open
          </button>
          <button className="btn secondary" onClick={clearFinished} disabled={busy}>
            Clear finished
          </button>
        </div>
      </div>
      {error && <div className="error">{error}</div>}
      {message && <div className="card" style={{ background: '#e6f4ef' }}>{message}</div>}
      <div className="card">
        {jobs.length === 0 ? (
          <div className="empty">No jobs.</div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Campaign</th>
                <th>Prospect</th>
                <th>Step</th>
                <th>Status</th>
                <th>Due</th>
                <th>Attempts</th>
                <th>Error</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((j) => (
                <tr key={j._id}>
                  <td>{j.campaignId?.name || '—'}</td>
                  <td>
                    {j.prospectId
                      ? `${j.prospectId.firstName} ${j.prospectId.lastName}`
                      : '—'}
                    <div className="muted">{j.prospectId?.email}</div>
                  </td>
                  <td>{j.stepNumber}</td>
                  <td>
                    <span className={`badge ${j.status}`}>{j.status}</span>
                  </td>
                  <td>{new Date(j.dueAt).toLocaleString()}</td>
                  <td>{j.attempts}</td>
                  <td className="muted">{j.lastError || '—'}</td>
                  <td>
                    <div className="row">
                      {OPEN.has(j.status) && (
                        <button
                          className="btn secondary"
                          disabled={busy}
                          onClick={() => void cancelJob(j._id)}
                        >
                          Cancel
                        </button>
                      )}
                      {j.status !== 'processing' && (
                        <button
                          className="btn danger"
                          disabled={busy}
                          onClick={() => void deleteJob(j._id)}
                        >
                          Delete
                        </button>
                      )}
                    </div>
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
