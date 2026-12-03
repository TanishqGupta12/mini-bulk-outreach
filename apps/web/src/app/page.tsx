'use client';

import { useCallback, useState } from 'react';
import { api } from '@/lib/api';
import { usePolling } from '@/lib/usePolling';

type Stats = {
  prospects: number;
  sent: number;
  replies: number;
  interested: number;
  failed: number;
  activeCampaigns: number;
  jobsByStatus: Record<string, number>;
};

export default function DashboardPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await api<Stats>('/api/dashboard/stats');
    if (res.success) setStats(res.data);
    else setError(res.error.message);
  }, []);

  usePolling(load, 3000);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Dashboard</h1>
          <p className="muted">Live outreach totals from MongoDB.</p>
        </div>
      </div>
      {error && <div className="error">{error}</div>}
      {!stats && !error && <div className="muted">Loading stats…</div>}
      {stats && (
        <>
          <div className="grid-stats">
            <div className="stat">
              <div className="label">Prospects</div>
              <div className="value">{stats.prospects}</div>
            </div>
            <div className="stat">
              <div className="label">Sent</div>
              <div className="value">{stats.sent}</div>
            </div>
            <div className="stat">
              <div className="label">Replies</div>
              <div className="value">{stats.replies}</div>
            </div>
            <div className="stat">
              <div className="label">Interested</div>
              <div className="value">{stats.interested}</div>
            </div>
            <div className="stat">
              <div className="label">Failed jobs</div>
              <div className="value">{stats.failed}</div>
            </div>
            <div className="stat">
              <div className="label">Active campaigns</div>
              <div className="value">{stats.activeCampaigns}</div>
            </div>
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Jobs by status</h3>
            {Object.keys(stats.jobsByStatus).length === 0 ? (
              <div className="empty">No jobs yet.</div>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Status</th>
                    <th>Count</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(stats.jobsByStatus).map(([status, count]) => (
                    <tr key={status}>
                      <td>
                        <span className={`badge ${status}`}>{status}</span>
                      </td>
                      <td>{count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </div>
  );
}
