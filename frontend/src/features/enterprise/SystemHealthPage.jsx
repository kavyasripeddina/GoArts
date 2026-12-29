// GoArts AI - System Health Telemetry, Performance Monitoring, Logs & Module Controls
import { useEffect, useState, useCallback } from 'react';
import { Activity, Cpu, Database, Sliders, RefreshCw } from 'lucide-react';
import EnterpriseShell from '../../design-system/EnterpriseShell';
import KpiCard from '../../design-system/KpiCard';
import StatusBadge from '../../design-system/StatusBadge';
import { enterpriseAPI } from '../../lib/api';
import { useAuth } from '../../context/useAuth';
import toast from 'react-hot-toast';

export default function SystemHealthPage() {
  const { isAdmin } = useAuth();
  const [health, setHealth] = useState(null);
  const [metrics, setMetrics] = useState(null);
  const [logs, setLogs] = useState([]);
  const [settings, setSettings] = useState(null);

  const loadAll = useCallback(async () => {
    try {
      const [hRes, sRes] = await Promise.all([enterpriseAPI.health(), enterpriseAPI.getSettings()]);
      setHealth(hRes.data.data);
      setSettings(sRes.data.data?.settings || null);

      if (isAdmin) {
        const [mRes, lRes] = await Promise.all([
          enterpriseAPI.metrics().catch(() => null),
          enterpriseAPI.logs({ limit: 50 }).catch(() => null),
        ]);
        setMetrics(mRes?.data?.data || null);
        setLogs(lRes?.data?.data?.logs || []);
      }
    } catch {
      toast.error('Failed to fetch system health.');
    }
  }, [isAdmin]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const toggleModule = async (modKey) => {
    if (!isAdmin || !settings) return;
    try {
      const nextModules = { ...settings.modules, [modKey]: !settings.modules[modKey] };
      const { data } = await enterpriseAPI.updateSettings({ modules: nextModules });
      setSettings(data.data?.settings);
      toast.success(`Module "${modKey}" ${nextModules[modKey] ? 'enabled' : 'disabled'}.`);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Update failed.');
    }
  };

  return (
    <EnterpriseShell
      title="System Health, Telemetry & Controls"
      subtitle="API latency monitoring, memory telemetry, database collection metrics & configurable platform modules"
      actions={
        <button type="button" className="btn btn-primary btn-sm" onClick={loadAll} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
          <RefreshCw size={14} /> Refresh Telemetry
        </button>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
        <KpiCard title="System Status" value={(health?.status || 'healthy').toUpperCase()} subtitle={`Env: ${health?.environment || 'dev'}`} icon={Activity} accent="#10b981" />
        <KpiCard title="API Avg Latency" value={`${metrics?.latency?.avgMs ?? 0} ms`} subtitle={`P95: ${metrics?.latency?.p95Ms ?? 0} ms`} icon={Cpu} accent="#4285F4" />
        <KpiCard title="Total Requests" value={metrics?.totalRequests ?? 0} subtitle={`Error Rate: ${metrics?.errorRatePercent ?? 0}%`} icon={Activity} accent="#f59e0b" />
        <KpiCard title="Heap Memory" value={`${metrics?.memoryMb?.heapUsed ?? 0} MB`} subtitle={`MongoDB: ${health?.database?.connected ? 'Connected' : 'In-Memory'}`} icon={Database} accent="#8b5cf6" />
      </div>

      {/* Configurable Modules */}
      {settings && (
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: '16px', padding: '1.25rem', marginBottom: '1.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem', flexWrap: 'wrap', gap: '0.5rem' }}>
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Sliders size={17} color="#4285F4" /> Enterprise Module Feature Toggles
            </h3>
            {!isAdmin && <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Read-only (Admin required to modify)</span>}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.65rem' }}>
            {Object.entries(settings.modules || {}).map(([key, enabled]) => (
              <div key={key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.65rem 0.85rem', borderRadius: '10px', background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
                <span style={{ fontSize: '0.82rem', fontWeight: 700 }}>{key}</span>
                {isAdmin ? (
                  <input type="checkbox" checked={Boolean(enabled)} onChange={() => toggleModule(key)} style={{ cursor: 'pointer' }} />
                ) : (
                  <StatusBadge status={enabled ? 'active' : 'revoked'} />
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Structured Logs (Admin only) */}
      {isAdmin && (
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: '16px', padding: '1.25rem' }}>
          <h3 style={{ margin: '0 0 0.85rem', fontSize: '1rem', fontWeight: 800 }}>Structured Security & System Logs ({logs.length})</h3>
          {logs.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', fontSize: '0.84rem' }}>No recent warning/error logs recorded.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', maxHeight: '280px', overflowY: 'auto' }}>
              {logs.map((l, i) => (
                <div key={i} style={{ padding: '0.55rem 0.75rem', borderRadius: '8px', background: 'var(--color-surface)', border: '1px solid var(--color-border)', fontFamily: 'monospace', fontSize: '0.75rem' }}>
                  <strong>[{l.level.toUpperCase()}]</strong> {l.ts} — {l.message}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </EnterpriseShell>
  );
}
