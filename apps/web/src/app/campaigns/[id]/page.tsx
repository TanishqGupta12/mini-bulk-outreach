'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { FormEvent, useCallback, useState } from 'react';
import { api } from '@/lib/api';
import { usePolling } from '@/lib/usePolling';

type Campaign = {
  _id: string;
  name: string;
  status: string;
  steps: Array<{ stepNumber: number; subject: string; delayMinutes: number }>;
  mailboxId?: { email?: string } | string;
};

type Prospect = {
  _id: string;
  firstName: string;
  lastName: string;
  email: string;
  company: string;
  status: string;
  currentStep: number;
  classification?: string;
};

export default function CampaignDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = String(params.id);
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [prospectCount, setProspectCount] = useState(0);
  const [jobStats, setJobStats] = useState<Array<{ _id: string; count: number }>>([]);
  const [prospects, setProspects] = useState<Prospect[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [cRes, pRes] = await Promise.all([
      api<{ campaign: Campaign; prospectCount: number; jobStats: Array<{ _id: string; count: number }> }>(
        `/api/campaigns/${id}`
      ),
      api<Prospect[]>(`/api/campaigns/${id}/prospects`),
    ]);
    if (cRes.success) {
      setCampaign(cRes.data.campaign);
      setProspectCount(cRes.data.prospectCount);
      setJobStats(cRes.data.jobStats);
    } else setError(cRes.error.message);
    if (pRes.success) setProspects(pRes.data);
  }, [id]);

  usePolling(load, 3000);

  async function activate() {
    setBusy(true);
    setError(null);
    setMessage(null);
    const res = await api<{ jobsCreated: number }>(`/api/campaigns/${id}/activate`, {
      method: 'POST',
    });
    setBusy(false);
    if (!res.success) setError(res.error.message);
    else {
      setMessage(`Activated. Created/queued ${res.data.jobsCreated} SendJobs.`);
      load();
    }
  }

  async function pause() {
    const res = await api(`/api/campaigns/${id}/pause`, { method: 'POST' });
    if (!res.success) setError(res.error.message);
    else load();
  }

  async function removeCampaign() {
    if (
      !confirm(
        `Delete campaign "${campaign?.name}" and all its prospects, jobs, and conversations?`
      )
    ) {
      return;
    }
    setBusy(true);
    setError(null);
    const res = await api(`/api/campaigns/${id}`, { method: 'DELETE' });
    setBusy(false);
    if (!res.success) setError(res.error.message);
    else router.push('/campaigns');
  }

  async function removeProspect(prospectId: string, label: string) {
    if (!confirm(`Delete prospect ${label}?`)) return;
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

  async function onImport(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fileInput = form.elements.namedItem('file') as HTMLInputElement;
    if (!fileInput.files?.[0]) return;
    const fd = new FormData();
    fd.append('file', fileInput.files[0]);
    setBusy(true);
    setError(null);
    const res = await api<{ imported: number; duplicates: number; invalid: number }>(
      `/api/campaigns/${id}/prospects/import`,
      { method: 'POST', body: fd }
    );
    setBusy(false);
    if (!res.success) setError(res.error.message);
    else {
      setMessage(
        `Imported ${res.data.imported}. Duplicates: ${res.data.duplicates}. Invalid: ${res.data.invalid}.`
      );
      load();
    }
  }

  if (!campaign) return <div className="muted">Loading…</div>;

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>{campaign.name}</h1>
          <p className="muted">
            Status: <span className={`badge ${campaign.status}`}>{campaign.status}</span> ·{' '}
            {prospectCount} prospects · Mailbox:{' '}
            {typeof campaign.mailboxId === 'object'
              ? campaign.mailboxId?.email
              : campaign.mailboxId}
          </p>
        </div>
        <div className="row">
          {campaign.status !== 'active' && (
            <button className="btn" onClick={activate} disabled={busy}>
              Activate
            </button>
          )}
          {campaign.status === 'active' && (
            <button className="btn secondary" onClick={pause}>
              Pause
            </button>
          )}
          <button className="btn danger" onClick={() => void removeCampaign()} disabled={busy}>
            Delete
          </button>
        </div>
      </div>

      {error && <div className="error">{error}</div>}
      {message && <div className="card" style={{ background: '#e6f4ef' }}>{message}</div>}

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Sequence</h3>
        <table className="table">
          <thead>
            <tr>
              <th>Step</th>
              <th>Delay (min)</th>
              <th>Subject</th>
            </tr>
          </thead>
          <tbody>
            {campaign.steps.map((s) => (
              <tr key={s.stepNumber}>
                <td>{s.stepNumber}</td>
                <td>{s.delayMinutes}</td>
                <td>{s.subject}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card">
        <div className="page-header" style={{ marginBottom: '0.5rem' }}>
          <h3 style={{ margin: 0 }}>Import prospects (CSV)</h3>
          <a href="/demo_prospects.csv" download="demo_prospects.csv">
            Download sample CSV
          </a>
        </div>
        <p className="muted">
          Headers: firstName,lastName,email,company,title — replace placeholder emails first.
        </p>
        <form className="row" onSubmit={onImport}>
          <input type="file" name="file" accept=".csv,text/csv" required />
          <button className="btn" type="submit" disabled={busy}>
            Import
          </button>
        </form>
      </div>

      <div className="card">
        <div className="page-header" style={{ marginBottom: '0.5rem' }}>
          <h3 style={{ margin: 0 }}>Prospects</h3>
          <Link href={`/campaigns/${id}/prospects`}>Manage</Link>
        </div>
        {prospects.length === 0 ? (
          <div className="empty">No prospects imported.</div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Status</th>
                <th>Step</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {prospects.slice(0, 10).map((p) => (
                <tr key={p._id}>
                  <td>
                    {p.firstName} {p.lastName}
                  </td>
                  <td>{p.email}</td>
                  <td>
                    <span className={`badge ${p.status}`}>{p.status}</span>
                  </td>
                  <td>{p.currentStep}</td>
                  <td>
                    <div className="row">
                      <Link href={`/prospects/${p._id}`}>View</Link>
                      <button
                        className="btn danger"
                        disabled={busy}
                        onClick={() => void removeProspect(p._id, `${p.firstName} ${p.lastName}`)}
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

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Job stats</h3>
        <p className="muted">After step 1 send, status stays scheduled while next step is queued.</p>
        {jobStats.length === 0 ? (
          <div className="empty">No jobs yet. Activate after importing prospects.</div>
        ) : (
          <div className="row">
            {jobStats.map((j) => (
              <span key={j._id} className={`badge ${j._id}`}>
                {j._id}: {j.count}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
