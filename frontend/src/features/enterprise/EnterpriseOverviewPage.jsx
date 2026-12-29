// GoArts AI - Centralized Enterprise Command Dashboard & Analytics
import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  CartesianGrid,
} from 'recharts';
import {
  Activity,
  GitBranch,
  Bot,
  FolderLock,
  Share2,
  Download,
  RefreshCw,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  ShieldCheck,
} from 'lucide-react';
import EnterpriseShell from '../../design-system/EnterpriseShell';
import KpiCard from '../../design-system/KpiCard';
import StatusBadge from '../../design-system/StatusBadge';
import { enterpriseAPI, bookingsAPI } from '../../lib/api';
import { useAuth } from '../../context/useAuth';
import { formatINR } from '../../lib/utils';
import toast from 'react-hot-toast';

const PIE_COLORS = ['#4285F4', '#10b981', '#f59e0b', '#BC4639', '#8b5cf6'];

export default function EnterpriseOverviewPage() {
  const { user, isAdmin } = useAuth();
  const [loading, setLoading] = useState(true);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [health, setHealth] = useState(null);
  const [workflows, setWorkflows] = useState([]);
  const [docs, setDocs] = useState([]);
  const [sharesWithMe, setSharesWithMe] = useState([]);
  const [aiRuns, setAiRuns] = useState([]);
  const [aiApprovals, setAiApprovals] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [usage, setUsage] = useState(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [h, wf, d, sh, ex, ap, bk, orgs] = await Promise.all([
        enterpriseAPI.health().catch(() => null),
        enterpriseAPI.listWorkflows({ limit: 50 }).catch(() => null),
        enterpriseAPI.listDocuments({ limit: 50 }).catch(() => null),
        enterpriseAPI.sharedWithMe().catch(() => null),
        enterpriseAPI.aiExecutions({ limit: 50 }).catch(() => null),
        enterpriseAPI.aiApprovals().catch(() => null),
        bookingsAPI.myBookings({ limit: 100 }).catch(() => null),
        enterpriseAPI.listOrgs().catch(() => null),
      ]);

      setHealth(h?.data?.data || null);
      setWorkflows(wf?.data?.data?.workflows || []);
      setDocs(d?.data?.data?.documents || []);
      setSharesWithMe(sh?.data?.data?.shares || []);
      setAiRuns(ex?.data?.data?.executions || []);
      setAiApprovals(ap?.data?.data?.approvals || []);
      setBookings(bk?.data?.bookings || []);
      setHasLoadedOnce(true);

      const activeId =
        sessionStorage.getItem('goarts_workspace_id') ||
        orgs?.data?.data?.activeWorkspaceId ||
        orgs?.data?.data?.organizations?.[0]?.id;
      if (activeId) {
        sessionStorage.setItem('goarts_workspace_id', activeId);
        enterpriseAPI.getOrgUsage(activeId)
          .then((uRes) => setUsage(uRes?.data?.data || null))
          .catch(() => {});
      }
    } finally {
      setLoading(false);
      setHasLoadedOnce(true);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleExportBookings = async () => {
    try {
      const res = await enterpriseAPI.exportEntity('bookings', 'csv');
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = `goarts_bookings_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      window.URL.revokeObjectURL(url);
      toast.success('Bookings CSV exported!');
    } catch {
      toast.error('Export failed.');
    }
  };

  const pendingApprovals =
    aiApprovals.filter((a) => a.status === 'pending').length +
    workflows.filter((w) => w.status === 'awaiting_approval' || w.status === 'in_progress').length;

  const committedBookings = bookings.filter((b) => ['confirmed', 'completed'].includes(b.status));
  const totalCommittedVolume = committedBookings.reduce((sum, b) => sum + (Number(b.quotedPrice || b.budget) || 0), 0);
  const completedCount = bookings.filter((b) => b.status === 'completed').length;

  const workflowChartData = ['in_progress', 'awaiting_approval', 'approved', 'completed', 'exception'].map((st) => ({
    name: st.replace(/_/g, ' '),
    count: workflows.filter((w) => w.status === st).length,
  }));

  const bookingStatuses = [
    { key: 'completed', label: 'Completed', color: '#10b981' },
    { key: 'confirmed', label: 'Confirmed', color: '#4285F4' },
    { key: 'quoted', label: 'Quoted', color: '#f59e0b' },
    { key: 'requested', label: 'Requested', color: '#8b5cf6' },
    { key: 'cancelled', label: 'Cancelled', color: '#BC4639' },
    { key: 'declined', label: 'Declined', color: '#64748b' },
  ];

  const bookingPieData = bookingStatuses
    .map((s) => ({
      name: s.label,
      color: s.color,
      value: bookings.filter((b) => b.status === s.key).length,
    }))
    .filter((d) => d.value > 0);

  const showInitialSkeleton = loading && !hasLoadedOnce;

  return (
    <EnterpriseShell
      title="Enterprise Command Analytics"
      subtitle={`Personalized executive workspace for ${user?.name || 'Member'} • Role: ${String(user?.role || '').toUpperCase()}`}
      actions={
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button type="button" onClick={handleExportBookings} className="btn btn-secondary btn-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
            <Download size={14} /> Export Report
          </button>
          <button type="button" onClick={loadAll} className="btn btn-primary btn-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      }
    >
      {/* System Status Banner */}
      <div
        style={{
          background: 'var(--color-card)',
          border: '1px solid var(--color-border)',
          borderRadius: '14px',
          padding: '0.85rem 1.15rem',
          marginBottom: '1.25rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.75rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
          <ShieldCheck size={18} color="#10b981" />
          <span style={{ fontWeight: 700, fontSize: '0.88rem' }}>Platform Status:</span>
          <StatusBadge status={health?.status || 'healthy'} />
          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            DB: {health?.database?.connected ? 'MongoDB Atlas Connected' : 'In-Memory Dev Mode'} • Gemini AI:{' '}
            {health?.aiProviders?.gemini ? 'Active' : 'Rule Fallback'}
          </span>
        </div>
        {usage && (
          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
            Plan: <strong>{usage.quotas?.label}</strong> · AI Quota: {usage.usage?.aiExecutionsThisMonth}/{usage.quotas?.aiExecutionsPerMonth} · Storage: {usage.usage?.storageMb}MB
          </div>
        )}
      </div>

      {/* KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
        <KpiCard
          title="Committed Booking Value"
          value={formatINR(totalCommittedVolume)}
          subtitle={`${committedBookings.length} active/done of ${bookings.length} total`}
          icon={Activity}
          accent="#4285F4"
          badge={`${completedCount} Completed`}
          loading={showInitialSkeleton}
        />
        <KpiCard
          title="Active Workflows & SLAs"
          value={workflows.length}
          subtitle={`${pendingApprovals} awaiting decision`}
          icon={GitBranch}
          accent="#f59e0b"
          badge="Live Tracking"
          loading={showInitialSkeleton}
        />
        <KpiCard
          title="AI Agent Executions"
          value={aiRuns.length}
          subtitle={`${aiApprovals.filter((a) => a.status === 'pending').length} HITL approvals pending`}
          icon={Bot}
          accent="#8b5cf6"
          badge={health?.aiProviders?.gemini ? 'Gemini Active' : 'Rules Active'}
          loading={showInitialSkeleton}
        />
        <KpiCard
          title="Vault Documents"
          value={docs.length}
          subtitle={`${sharesWithMe.length} shared with you`}
          icon={FolderLock}
          accent="#10b981"
          badge="Versioned DMS"
          loading={showInitialSkeleton}
        />
      </div>

      {/* Charts Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.25rem', marginBottom: '1.5rem' }}>
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: '16px', padding: '1.25rem', minWidth: 0 }}>
          <h3 style={{ margin: '0 0 1rem', fontSize: '0.98rem', fontWeight: 800 }}>Workflow & Approval Distribution</h3>
          <div style={{ width: '100%', height: '240px', minWidth: 0 }}>
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={workflowChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(128,128,128,0.18)" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
                <Tooltip />
                <Bar dataKey="count" fill="#4285F4" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: '16px', padding: '1.25rem', minWidth: 0 }}>
          <h3 style={{ margin: '0 0 0.75rem', fontSize: '0.98rem', fontWeight: 800 }}>
            Booking Lifecycle Breakdown ({bookings.length} Total)
          </h3>
          {bookingPieData.length === 0 ? (
            <div style={{ height: '220px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
              No bookings in current scope yet.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div style={{ width: '100%', height: '185px', minWidth: 0 }}>
                <ResponsiveContainer width="100%" height={185}>
                  <PieChart>
                    <Pie data={bookingPieData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={46} outerRadius={78} paddingAngle={3}>
                      {bookingPieData.map((entry, i) => (
                        <Cell key={entry.name} fill={entry.color || PIE_COLORS[i % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '0.45rem' }}>
                {bookingPieData.map((item) => {
                  const pct = bookings.length > 0 ? Math.round((item.value / bookings.length) * 100) : 0;
                  return (
                    <div key={item.name} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.38rem 0.6rem', borderRadius: '8px', background: 'var(--color-surface)', border: '1px solid var(--color-border)', fontSize: '0.75rem' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontWeight: 600 }}>
                        <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: item.color }} />
                        {item.name}
                      </span>
                      <strong style={{ color: 'var(--text-primary)' }}>{item.value} ({pct}%)</strong>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Quick Action Modules & Recent Activity */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.25rem' }}>
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: '16px', padding: '1.25rem' }}>
          <h3 style={{ margin: '0 0 0.85rem', fontSize: '0.98rem', fontWeight: 800 }}>Connected Enterprise Modules</h3>
          <div style={{ display: 'grid', gap: '0.6rem' }}>
            {[
              { to: '/enterprise/workflows', title: 'Workflow & Approval Engine', desc: 'Create tasks, assign approvers, track SLAs', icon: GitBranch },
              { to: '/enterprise/ai-hub', title: 'AI Agent Hub & HITL Queue', desc: 'Execute agents with human-in-the-loop oversight', icon: Bot },
              { to: '/enterprise/documents', title: 'Enterprise Document Vault', desc: 'Versioned contracts, technical riders & KYC files', icon: FolderLock },
              { to: '/enterprise/shares', title: 'Share & Collaboration Center', desc: 'Viewer/Editor/Admin ACLs & revocable links', icon: Share2 },
            ].map(({ to, title, desc, icon: Icon }) => (
              <Link
                key={to}
                to={to}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '0.75rem 0.9rem',
                  borderRadius: '12px',
                  border: '1px solid var(--color-border)',
                  background: 'var(--color-surface)',
                  textDecoration: 'none',
                  color: 'var(--text-primary)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <Icon size={18} color="#4285F4" />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.86rem' }}>{title}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{desc}</div>
                  </div>
                </div>
                <ArrowUpRight size={16} color="var(--text-muted)" />
              </Link>
            ))}
          </div>
        </div>

        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: '16px', padding: '1.25rem' }}>
          <h3 style={{ margin: '0 0 0.85rem', fontSize: '0.98rem', fontWeight: 800 }}>Recent Workflows & AI Runs</h3>
          {workflows.length === 0 && aiRuns.length === 0 ? (
            <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
              No recent activity yet. Start a workflow or run an AI agent!
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              {workflows.slice(0, 4).map((w) => (
                <div key={w.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.65rem 0.85rem', borderRadius: '10px', background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', minWidth: 0 }}>
                    <Clock size={15} color="#f59e0b" />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '0.84rem', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{w.title}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{w.category} • {w.tasks?.length || 0} tasks</div>
                    </div>
                  </div>
                  <StatusBadge status={w.status} />
                </div>
              ))}
              {aiRuns.slice(0, 3).map((r) => (
                <div key={r.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.65rem 0.85rem', borderRadius: '10px', background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', minWidth: 0 }}>
                    <CheckCircle2 size={15} color="#4285F4" />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '0.84rem', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.agentName}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.prompt}</div>
                    </div>
                  </div>
                  <StatusBadge status={r.status} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </EnterpriseShell>
  );
}
