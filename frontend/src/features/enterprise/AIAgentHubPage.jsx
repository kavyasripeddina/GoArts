// GoArts AI - Enterprise AI Agent Hub, Telemetry, Execution History & HITL Approvals
import { useEffect, useState, useCallback } from 'react';
import { Bot, Play, CheckCircle2, XCircle, Clock, Share2, Sparkles } from 'lucide-react';
import EnterpriseShell from '../../design-system/EnterpriseShell';
import StatusBadge from '../../design-system/StatusBadge';
import SlideOverDrawer from '../../design-system/SlideOverDrawer';
import ShareModal from '../sharing/ShareModal';
import { enterpriseAPI } from '../../lib/api';
import toast from 'react-hot-toast';

export default function AIAgentHubPage() {
  const [agents, setAgents] = useState([]);
  const [executions, setExecutions] = useState([]);
  const [approvals, setApprovals] = useState([]);
  const [loading, setLoading] = useState(true);

  const [selectedAgent, setSelectedAgent] = useState('event-architect');
  const [prompt, setPrompt] = useState('');
  const [city, setCity] = useState('Hyderabad');
  const [eventType, setEventType] = useState('Corporate Gala');
  const [budget, setBudget] = useState('200000');
  const [requireHitl, setRequireHitl] = useState(true);
  const [running, setRunning] = useState(false);

  const [inspectRun, setInspectRun] = useState(null);
  const [shareTarget, setShareTarget] = useState(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cat, ex, ap] = await Promise.all([
        enterpriseAPI.aiCatalog(),
        enterpriseAPI.aiExecutions({ limit: 30 }),
        enterpriseAPI.aiApprovals(),
      ]);
      setAgents(cat.data.data?.agents || []);
      setExecutions(ex.data.data?.executions || []);
      setApprovals(ap.data.data?.approvals || []);
    } catch {
      toast.error('Failed to load AI Agent Hub.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleRunAgent = async (e) => {
    e.preventDefault();
    if (!prompt.trim()) return toast.error('Enter an instruction for the AI agent.');
    setRunning(true);
    try {
      const { data } = await enterpriseAPI.executeAgent({
        agentId: selectedAgent,
        prompt,
        context: { city, eventType, budget: Number(budget) || 150000 },
        requireHumanApproval: requireHitl,
      });
      toast.success(
        data.data?.execution?.status === 'awaiting_approval'
          ? 'Agent completed & queued for Human Approval (HITL)!'
          : 'AI Agent execution completed!'
      );
      setPrompt('');
      setInspectRun(data.data?.execution || null);
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.error || 'AI execution failed.');
    } finally {
      setRunning(false);
    }
  };

  const handleDecide = async (approvalId, decision) => {
    try {
      await enterpriseAPI.decideAiApproval(approvalId, { decision, note: `Reviewed in AI Agent Hub (${decision})` });
      toast.success(`AI action ${decision}!`);
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Decision failed.');
    }
  };

  const pendingApprovals = approvals.filter((a) => a.status === 'pending');

  return (
    <EnterpriseShell
      title="AI Agent Hub & HITL Governance"
      subtitle="Orchestrate AI agents with workspace context, quota enforcement, telemetry & human approval gates"
    >
      {/* Agent Catalog Monitoring Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
        {agents.map((ag) => {
          const isSelected = selectedAgent === ag.id;
          return (
            <button
              key={ag.id}
              type="button"
              onClick={() => {
                setSelectedAgent(ag.id);
                setRequireHitl(ag.requiresHumanApprovalByDefault);
              }}
              style={{
                textAlign: 'left',
                padding: '1rem',
                borderRadius: '14px',
                background: isSelected ? 'rgba(66, 133, 244, 0.1)' : 'var(--color-card)',
                border: `1.5px solid ${isSelected ? '#4285F4' : 'var(--color-border)'}`,
                cursor: 'pointer',
                color: 'var(--text-primary)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
                <Bot size={18} color="#4285F4" />
                <span className="tag">{ag.category}</span>
              </div>
              <div style={{ fontWeight: 800, fontSize: '0.9rem', marginBottom: '0.25rem' }}>{ag.name}</div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginBottom: '0.6rem', lineHeight: 1.4 }}>{ag.description}</div>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                Runs: {ag.totalRuns} • Success: {ag.successRate}% • Avg: {ag.avgLatencyMs}ms
              </div>
            </button>
          );
        })}
      </div>

      {/* Run Agent Console + HITL Approvals */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.25rem', marginBottom: '1.5rem' }}>
        <form onSubmit={handleRunAgent} style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: '16px', padding: '1.25rem' }}>
          <h3 style={{ margin: '0 0 0.85rem', fontSize: '1rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Sparkles size={17} color="#4285F4" /> Execute Selected Agent
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '0.65rem', marginBottom: '0.75rem' }}>
            <div>
              <label className="form-label">City</label>
              <input className="form-input" value={city} onChange={(e) => setCity(e.target.value)} />
            </div>
            <div>
              <label className="form-label">Event Type (or Custom)</label>
              <input className="form-input" value={eventType} onChange={(e) => setEventType(e.target.value)} />
            </div>
            <div>
              <label className="form-label">Budget (₹)</label>
              <input className="form-input" type="number" value={budget} onChange={(e) => setBudget(e.target.value)} />
            </div>
          </div>
          <div style={{ marginBottom: '0.75rem' }}>
            <label className="form-label">Task Instruction *</label>
            <textarea className="form-textarea" rows={3} placeholder="Describe the event goal, artist criteria, or campaign brief..." value={prompt} onChange={(e) => setPrompt(e.target.value)} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.82rem', cursor: 'pointer' }}>
              <input type="checkbox" checked={requireHitl} onChange={(e) => setRequireHitl(e.target.checked)} />
              Require Human-in-the-Loop (HITL) Approval
            </label>
            <button type="submit" className="btn btn-primary btn-sm" disabled={running} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
              <Play size={14} /> {running ? 'Executing...' : 'Run Agent'}
            </button>
          </div>
        </form>

        {/* Human Approval Queue */}
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: '16px', padding: '1.25rem' }}>
          <h3 style={{ margin: '0 0 0.85rem', fontSize: '1rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Clock size={17} color="#f59e0b" /> Human Approval Queue ({pendingApprovals.length})
          </h3>
          {pendingApprovals.length === 0 ? (
            <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
              All AI executions are reviewed. Enable HITL above to queue an output for approval.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', maxHeight: '280px', overflowY: 'auto' }}>
              {pendingApprovals.map((ap) => (
                <div key={ap.id} style={{ padding: '0.75rem', borderRadius: '12px', background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.3rem' }}>
                    <strong style={{ fontSize: '0.84rem' }}>{ap.agentName}</strong>
                    <StatusBadge status={ap.status} />
                  </div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginBottom: '0.6rem' }}>{ap.promptSummary}</div>
                  <div style={{ display: 'flex', gap: '0.4rem' }}>
                    <button type="button" className="btn btn-sm" style={{ background: '#10b981', color: '#fff', border: 'none' }} onClick={() => handleDecide(ap.id, 'approved')}>
                      <CheckCircle2 size={13} /> Approve
                    </button>
                    <button type="button" className="btn btn-sm" style={{ background: '#ef4444', color: '#fff', border: 'none' }} onClick={() => handleDecide(ap.id, 'rejected')}>
                      <XCircle size={13} /> Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Execution History */}
      <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: '16px', padding: '1.25rem' }}>
        <h3 style={{ margin: '0 0 0.85rem', fontSize: '1rem', fontWeight: 800 }}>Execution History ({executions.length})</h3>
        {loading ? (
          <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>Loading execution log...</div>
        ) : executions.length === 0 ? (
          <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>No AI executions recorded yet.</div>
        ) : (
          <div style={{ display: 'grid', gap: '0.6rem' }}>
            {executions.map((ex) => (
              <div key={ex.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem', padding: '0.75rem 0.95rem', borderRadius: '12px', background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: '0.86rem' }}>{ex.agentName}</strong>
                    <StatusBadge status={ex.status} />
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{ex.providerUsed} • {ex.latencyMs}ms</span>
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>{ex.prompt}</div>
                </div>
                <div style={{ display: 'flex', gap: '0.4rem' }}>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => setInspectRun(ex)}>View Output</button>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShareTarget({ resourceType: 'ai_execution', resourceId: ex.id, resourceTitle: ex.agentName })}><Share2 size={13} /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <SlideOverDrawer
        open={Boolean(inspectRun)}
        title={inspectRun?.agentName || ''}
        subtitle={inspectRun ? `${inspectRun.providerUsed} • ${new Date(inspectRun.createdAt).toLocaleString()}` : ''}
        onClose={() => setInspectRun(null)}
        width="540px"
      >
        {inspectRun && (
          <pre style={{ margin: 0, fontSize: '0.8rem', whiteSpace: 'pre-wrap', wordBreak: 'break-word', background: 'var(--color-surface)', padding: '1rem', borderRadius: '12px', border: '1px solid var(--color-border)' }}>
            {JSON.stringify(inspectRun.output, null, 2)}
          </pre>
        )}
      </SlideOverDrawer>

      <ShareModal open={Boolean(shareTarget)} {...(shareTarget || {})} onClose={() => setShareTarget(null)} />
    </EnterpriseShell>
  );
}
