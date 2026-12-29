// GoArts AI - Enterprise Workflow & Task Approval Engine UI
import { useEffect, useState, useCallback } from 'react';
import { Plus, CheckCircle2, XCircle, AlertTriangle, ListTodo, Share2 } from 'lucide-react';
import EnterpriseShell from '../../design-system/EnterpriseShell';
import DataTable from '../../design-system/DataTable';
import StatusBadge from '../../design-system/StatusBadge';
import SlideOverDrawer from '../../design-system/SlideOverDrawer';
import ShareModal from '../sharing/ShareModal';
import { enterpriseAPI } from '../../lib/api';
import toast from 'react-hot-toast';

export default function WorkflowsPage() {
  const [workflows, setWorkflows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [selected, setSelected] = useState(null);
  const [showCreate, setShowCreate] = useState(false);
  const [shareTarget, setShareTarget] = useState(null);

  const [newWf, setNewWf] = useState({ title: '', category: 'operations', slaHours: 48, requiresApproval: true });
  const [newTask, setNewTask] = useState({ title: '', priority: 'medium' });

  const loadWorkflows = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await enterpriseAPI.listWorkflows({ status: statusFilter || undefined });
      const list = data.data?.workflows || [];
      setWorkflows(list);
      if (selected) {
        const updated = list.find((w) => w.id === selected.id);
        if (updated) setSelected(updated);
      }
    } catch {
      toast.error('Failed to load workflows.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, selected]);

  useEffect(() => {
    loadWorkflows();
  }, [statusFilter]);

  const handleCreateWorkflow = async (e) => {
    e.preventDefault();
    if (!newWf.title.trim()) return toast.error('Workflow title is required.');
    try {
      await enterpriseAPI.createWorkflow(newWf);
      toast.success('Workflow created!');
      setNewWf({ title: '', category: 'operations', slaHours: 48, requiresApproval: true });
      setShowCreate(false);
      loadWorkflows();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to create workflow.');
    }
  };

  const handleTransition = async (wfId, status, note = '') => {
    try {
      await enterpriseAPI.transitionWorkflow(wfId, { status, note });
      toast.success(`Workflow updated to ${status.replace(/_/g, ' ')}`);
      loadWorkflows();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Transition denied.');
    }
  };

  const handleAddTask = async (e) => {
    e.preventDefault();
    if (!selected || !newTask.title.trim()) return;
    try {
      await enterpriseAPI.addTask(selected.id, newTask);
      setNewTask({ title: '', priority: 'medium' });
      toast.success('Task added to workflow.');
      loadWorkflows();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to add task.');
    }
  };

  const handleToggleTask = async (task) => {
    try {
      const nextStatus = task.status === 'completed' ? 'in_progress' : 'completed';
      await enterpriseAPI.updateTask(selected.id, task.id, { status: nextStatus });
      loadWorkflows();
    } catch {
      toast.error('Failed to update task.');
    }
  };

  const handleExportCsv = async () => {
    try {
      const res = await enterpriseAPI.exportEntity('workflows', 'csv');
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'goarts_workflows_export.csv';
      a.click();
      window.URL.revokeObjectURL(url);
    } catch {
      toast.error('Export failed.');
    }
  };

  const columns = [
    { key: 'title', label: 'Workflow Title', render: (r) => <span style={{ fontWeight: 700 }}>{r.title}</span> },
    { key: 'category', label: 'Category', render: (r) => <span style={{ textTransform: 'capitalize' }}>{r.category}</span> },
    { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'tasks', label: 'Tasks', accessor: (r) => r.tasks?.length || 0, render: (r) => `${r.tasks?.filter((t) => t.status === 'completed').length || 0}/${r.tasks?.length || 0} done` },
    { key: 'dueAt', label: 'SLA Due', render: (r) => (r.dueAt ? new Date(r.dueAt).toLocaleDateString() : '—') },
    {
      key: 'actions',
      label: 'Actions',
      sortable: false,
      render: (r) => (
        <div style={{ display: 'flex', gap: '0.4rem' }}>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setSelected(r)}>
            Inspect
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setShareTarget({ resourceType: 'workflow', resourceId: r.id, resourceTitle: r.title })}
            title="Share workflow"
          >
            <Share2 size={13} />
          </button>
        </div>
      ),
    },
  ];

  return (
    <EnterpriseShell
      title="Workflow & Approval Engine"
      subtitle="End-to-end task tracking, multi-stage approvals, SLA deadlines & exception handling"
      actions={
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowCreate((v) => !v)} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
          <Plus size={15} /> New Workflow
        </button>
      }
    >
      {showCreate && (
        <form onSubmit={handleCreateWorkflow} style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: '16px', padding: '1.25rem', marginBottom: '1.25rem' }}>
          <h3 style={{ margin: '0 0 0.85rem', fontSize: '0.98rem', fontWeight: 800 }}>Initialize Enterprise Workflow</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.85rem', marginBottom: '0.9rem' }}>
            <div>
              <label className="form-label">Workflow Title *</label>
              <input className="form-input" placeholder="e.g. Approve Diwali Gala Artist Contract" value={newWf.title} onChange={(e) => setNewWf((p) => ({ ...p, title: e.target.value }))} />
            </div>
            <div>
              <label className="form-label">Category</label>
              <select className="form-select" value={newWf.category} onChange={(e) => setNewWf((p) => ({ ...p, category: e.target.value }))}>
                <option value="operations">Operations</option>
                <option value="bookings">Bookings & Escrow</option>
                <option value="kyc">KYC & Compliance</option>
                <option value="ai_governance">AI Governance</option>
              </select>
            </div>
            <div>
              <label className="form-label">SLA Target (Hours)</label>
              <input className="form-input" type="number" min={1} value={newWf.slaHours} onChange={(e) => setNewWf((p) => ({ ...p, slaHours: Number(e.target.value) }))} />
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowCreate(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary btn-sm">Create Workflow</button>
          </div>
        </form>
      )}

      <DataTable
        columns={columns}
        rows={workflows}
        loading={loading}
        searchPlaceholder="Filter workflows by title or category..."
        onExportCsv={handleExportCsv}
        actions={
          <select className="form-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ height: '36px', fontSize: '0.82rem', minWidth: '150px' }}>
            <option value="">All Statuses</option>
            <option value="in_progress">In Progress</option>
            <option value="awaiting_approval">Awaiting Approval</option>
            <option value="approved">Approved</option>
            <option value="completed">Completed</option>
            <option value="exception">Exception</option>
            <option value="rejected">Rejected</option>
          </select>
        }
      />

      <SlideOverDrawer
        open={Boolean(selected)}
        title={selected?.title || ''}
        subtitle={selected ? `${selected.category} • Created ${new Date(selected.createdAt).toLocaleString()}` : ''}
        onClose={() => setSelected(null)}
      >
        {selected && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
              <StatusBadge status={selected.status} />
              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-sm" style={{ background: '#10b981', color: '#fff', border: 'none' }} onClick={() => handleTransition(selected.id, 'approved', 'Approved via Workflow Hub')}>
                  <CheckCircle2 size={14} /> Approve
                </button>
                <button type="button" className="btn btn-sm" style={{ background: '#f59e0b', color: '#fff', border: 'none' }} onClick={() => handleTransition(selected.id, 'exception', 'Flagged for exception review')}>
                  <AlertTriangle size={14} /> Exception
                </button>
                <button type="button" className="btn btn-sm" style={{ background: '#ef4444', color: '#fff', border: 'none' }} onClick={() => handleTransition(selected.id, 'rejected', 'Rejected during audit')}>
                  <XCircle size={14} /> Reject
                </button>
              </div>
            </div>

            {/* Tasks */}
            <div>
              <h4 style={{ margin: '0 0 0.6rem', fontSize: '0.88rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <ListTodo size={15} color="#4285F4" /> Assigned Tasks ({selected.tasks?.length || 0})
              </h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', marginBottom: '0.75rem' }}>
                {(selected.tasks || []).map((t) => (
                  <label
                    key={t.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.5rem',
                      padding: '0.55rem 0.75rem',
                      borderRadius: '10px',
                      background: 'var(--color-surface)',
                      border: '1px solid var(--color-border)',
                      cursor: 'pointer',
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.84rem', textDecoration: t.status === 'completed' ? 'line-through' : 'none' }}>
                      <input type="checkbox" checked={t.status === 'completed'} onChange={() => handleToggleTask(t)} />
                      {t.title}
                    </span>
                    <StatusBadge status={t.status} />
                  </label>
                ))}
              </div>
              <form onSubmit={handleAddTask} style={{ display: 'flex', gap: '0.5rem' }}>
                <input className="form-input" placeholder="Add new task..." value={newTask.title} onChange={(e) => setNewTask((p) => ({ ...p, title: e.target.value }))} style={{ fontSize: '0.82rem' }} />
                <button type="submit" className="btn btn-primary btn-sm">Add</button>
              </form>
            </div>

            {/* History */}
            <div>
              <h4 style={{ margin: '0 0 0.6rem', fontSize: '0.88rem', fontWeight: 800 }}>Workflow Execution History</h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {(selected.history || []).slice().reverse().map((h, i) => (
                  <div key={i} style={{ padding: '0.55rem 0.75rem', borderRadius: '10px', background: 'var(--color-surface)', border: '1px solid var(--color-border)', fontSize: '0.78rem' }}>
                    <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{h.note}</div>
                    <div style={{ color: 'var(--text-muted)', marginTop: '0.15rem' }}>{new Date(h.ts).toLocaleString()}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </SlideOverDrawer>

      <ShareModal
        open={Boolean(shareTarget)}
        {...(shareTarget || {})}
        onClose={() => setShareTarget(null)}
      />
    </EnterpriseShell>
  );
}
