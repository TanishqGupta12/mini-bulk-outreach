'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useState } from 'react';
import { api } from '@/lib/api';
import { usePolling } from '@/lib/usePolling';

type Prospect = {
  _id: string;
  firstName: string;
  lastName: string;
  email: string;
  company: string;
  title: string;
  status: string;
  currentStep: number;
  classification?: string;
};

export default function CampaignProspectsPage() {
  const params = useParams();
  const id = String(params.id);
  const [prospects, setProspects] = useState<Prospect[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await api<Prospect[]>(`/api/campaigns/${id}/prospects`);
    if (res.success) setProspects(res.data);
    else setError(res.error.message);
  }, [id]);

  usePolling(load, 3000);

  async function remove(prospectId: string, label: string) {
    if (!confirm(`Delete prospect ${label} and related jobs/conversations?`)) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    const res = await api(`/api/prospects/${prospectId}`, { method: 'DELETE' });
    setBusy(false);
    if (!res.success) setError(res.error.message);
    else {
      setMessage('Prospect deleted.');
      void load();
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Prospects</h1>
          <p className="muted">
            <Link href={`/campaigns/${id}`}>← Back to campaign</Link>
          </p>
        </div>
      </div>
      {error && <div className="error">{error}</div>}
      {message && <div className="card" style={{ background: '#e6f4ef' }}>{message}</div>}
      <div className="card">
        {prospects.length === 0 ? (
          <div className="empty">No prospects.</div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Company</th>
                <th>Status</th>
                <th>Step</th>
                <th>Class</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {prospects.map((p) => (
                <tr key={p._id}>
                  <td>
                    {p.firstName} {p.lastName}
                  </td>
                  <td>{p.email}</td>
                  <td>{p.company}</td>
                  <td>
                    <span className={`badge ${p.status}`}>{p.status}</span>
                  </td>
                  <td>{p.currentStep}</td>
                  <td>
                    {p.classification ? (
                      <span className={`badge ${p.classification}`}>{p.classification}</span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td>
                    <div className="row">
                      <Link href={`/prospects/${p._id}`}>Timeline</Link>
                      <button
                        className="btn danger"
                        disabled={busy}
                        onClick={() => void remove(p._id, `${p.firstName} ${p.lastName}`)}
                      >
                        Delete
                      </button>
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
