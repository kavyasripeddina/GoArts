// GoArts AI - Multi-Tenant Workspace, Team RBAC, Active Sessions & Notification Preferences
import { useEffect, useState, useCallback } from 'react';
import { Building2, UserPlus, Shield, Bell, Trash2 } from 'lucide-react';
import EnterpriseShell from '../../design-system/EnterpriseShell';
import StatusBadge from '../../design-system/StatusBadge';
import { enterpriseAPI } from '../../lib/api';
import toast from 'react-hot-toast';

export default function WorkspaceSettingsPage() {
  const [orgs, setOrgs] = useState([]);
  const [activeOrgId, setActiveOrgId] = useState('');
  const [members, setMembers] = useState([]);
  const [usage, setUsage] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [prefs, setPrefs] = useState(null);
  const [rbac, setRbac] = useState(null);

  const [newOrgName, setNewOrgName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('manager');

  const loadWorkspaceData = useCallback(async () => {
    try {
      const [orgRes, sessRes, prefRes, rbacRes] = await Promise.all([
        enterpriseAPI.listOrgs(),
        enterpriseAPI.listSessions(),
        enterpriseAPI.getNotificationPrefs(),
        enterpriseAPI.rbacMe(),
      ]);
      const list = orgRes.data.data?.organizations || [];
      setOrgs(list);
      const currentId =
        sessionStorage.getItem('goarts_workspace_id') ||
        orgRes.data.data?.activeWorkspaceId ||
        list[0]?.id ||
        '';
      setActiveOrgId(currentId);
      setSessions(sessRes.data.data?.sessions || []);
      setPrefs(prefRes.data.data?.preferences || null);
      setRbac(rbacRes.data.data || null);

      if (currentId) {
        const [memRes, usgRes] = await Promise.all([
          enterpriseAPI.getOrgMembers(currentId).catch(() => null),
          enterpriseAPI.getOrgUsage(currentId).catch(() => null),
        ]);
        setMembers(memRes?.data?.data?.members || []);
        setUsage(usgRes?.data?.data || null);
      }
    } catch {
      toast.error('Failed to load workspace settings.');
    }
  }, []);

  useEffect(() => {
    loadWorkspaceData();
  }, [loadWorkspaceData]);

  const handleCreateOrg = async (e) => {
    e.preventDefault();
    if (!newOrgName.trim()) return;
    try {
      await enterpriseAPI.createOrg({ name: newOrgName.trim(), plan: 'pro' });
      toast.success('New Workspace created!');
      setNewOrgName('');
      loadWorkspaceData();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to create workspace.');
    }
  };

  const handleInviteMember = async (e) => {
    e.preventDefault();
    if (!inviteEmail.trim() || !activeOrgId) return;
    try {
      await enterpriseAPI.inviteOrgMember(activeOrgId, { email: inviteEmail.trim(), role: inviteRole });
      toast.success(`Invited ${inviteEmail} as ${inviteRole}!`);
      setInviteEmail('');
      loadWorkspaceData();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Invite failed.');
    }
  };

  const handleRevokeSession = async (id) => {
    try {
      await enterpriseAPI.revokeSession(id);
      toast.success('Session revoked.');
      loadWorkspaceData();
    } catch {
      toast.error('Failed to revoke session.');
    }
  };

  const handleRevokeAll = async () => {
    try {
      await enterpriseAPI.revokeAllSessions();
      toast.success('All other device sessions revoked.');
      loadWorkspaceData();
    } catch {
      toast.error('Failed to revoke sessions.');
    }
  };

  const togglePrefChannel = async (channel) => {
    if (!prefs) return;
    try {
      const next = { ...prefs.channels, [channel]: !prefs.channels[channel] };
      const { data } = await enterpriseAPI.updateNotificationPrefs({ channels: next });
      setPrefs(data.data?.preferences);
      toast.success('Notification preference saved!');
    } catch {
      toast.error('Update failed.');
    }
  };

  return (
    <EnterpriseShell
      title="Workspaces, Team RBAC & Security"
      subtitle="Multi-tenant organization management, role permissions, active device sessions & notification preferences"
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.25rem', marginBottom: '1.25rem' }}>
        {/* Organizations & Quota */}
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: '16px', padding: '1.25rem' }}>
          <h3 style={{ margin: '0 0 0.85rem', fontSize: '1rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Building2 size={17} color="#4285F4" /> Organizations & Plan Quotas ({orgs.length})
          </h3>
          {usage && (
            <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '12px', padding: '0.9rem', marginBottom: '1rem', fontSize: '0.82rem' }}>
              <div style={{ fontWeight: 800, marginBottom: '0.35rem', color: '#4285F4' }}>Plan: {usage.quotas?.label}</div>
              <div>AI Executions: {usage.usage?.aiExecutionsThisMonth} / {usage.quotas?.aiExecutionsPerMonth}</div>
              <div>Team Members: {usage.usage?.teamMembers} / {usage.quotas?.maxTeamMembers}</div>
              <div>Storage Used: {usage.usage?.storageMb} MB / {usage.quotas?.maxStorageMb} MB</div>
              <div>Webhooks: {usage.usage?.webhooks} / {usage.quotas?.maxWebhooks}</div>
            </div>
          )}
          <form onSubmit={handleCreateOrg} style={{ display: 'flex', gap: '0.5rem' }}>
            <input className="form-input" placeholder="Create new agency/team workspace..." value={newOrgName} onChange={(e) => setNewOrgName(e.target.value)} />
            <button type="submit" className="btn btn-primary btn-sm">Create</button>
          </form>
        </div>

        {/* Team Members & Invites */}
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: '16px', padding: '1.25rem' }}>
          <h3 style={{ margin: '0 0 0.85rem', fontSize: '1rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <UserPlus size={17} color="#10b981" /> Workspace Team Members ({members.length})
          </h3>
          <form onSubmit={handleInviteMember} style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.9rem' }}>
            <input className="form-input" style={{ flex: '1 1 170px' }} type="email" placeholder="Registered user email..." value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} />
            <select className="form-select" style={{ width: '125px' }} value={inviteRole} onChange={(e) => setInviteRole(e.target.value)}>
              <option value="manager">Manager</option>
              <option value="artist">Artist</option>
              <option value="customer">Customer</option>
            </select>
            <button type="submit" className="btn btn-primary btn-sm">Invite</button>
          </form>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: '190px', overflowY: 'auto' }}>
            {members.map((m) => (
              <div key={m.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.5rem 0.75rem', borderRadius: '10px', background: 'var(--color-surface)', border: '1px solid var(--color-border)', fontSize: '0.82rem' }}>
                <div>
                  <strong>{m.user?.name || m.userId}</strong>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{m.user?.email}</div>
                </div>
                <StatusBadge status={m.role} />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Active Sessions & Notification Preferences */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.25rem' }}>
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: '16px', padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Shield size={17} color="#BC4639" /> Active Sessions ({sessions.length})
            </h3>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleRevokeAll}>Revoke Others</button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: '220px', overflowY: 'auto' }}>
            {sessions.map((s) => (
              <div key={s.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.55rem 0.75rem', borderRadius: '10px', background: 'var(--color-surface)', border: '1px solid var(--color-border)', fontSize: '0.78rem' }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {s.isCurrent ? 'Current Device (Active)' : 'Session'} · {s.ip}
                  </div>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>{new Date(s.createdAt).toLocaleString()}</div>
                </div>
                {s.revokedAt ? (
                  <StatusBadge status="revoked" />
                ) : !s.isCurrent ? (
                  <button type="button" className="btn btn-secondary btn-sm" style={{ color: '#ef4444' }} onClick={() => handleRevokeSession(s.id)}>
                    <Trash2 size={13} />
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        </div>

        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: '16px', padding: '1.25rem' }}>
          <h3 style={{ margin: '0 0 0.85rem', fontSize: '1rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Bell size={17} color="#f59e0b" /> Notification Channels & RBAC Matrix
          </h3>
          {prefs && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', marginBottom: '1rem' }}>
              {[
                { key: 'inApp', label: 'In-App Real-time Alerts' },
                { key: 'email', label: 'Email Approval & SLA Notifications' },
                { key: 'realtimePush', label: 'Live SSE Push Stream' },
              ].map(({ key, label }) => (
                <label key={key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.55rem 0.75rem', borderRadius: '10px', background: 'var(--color-surface)', border: '1px solid var(--color-border)', cursor: 'pointer', fontSize: '0.84rem' }}>
                  <span>{label}</span>
                  <input type="checkbox" checked={Boolean(prefs.channels?.[key])} onChange={() => togglePrefChannel(key)} />
                </label>
              ))}
            </div>
          )}
          {rbac && (
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              <strong>Effective RBAC Permissions ({rbac.permissions?.length || 0}):</strong>{' '}
              {(rbac.permissions || []).slice(0, 8).join(', ')}{(rbac.permissions?.length || 0) > 8 ? '...' : ''}
            </div>
          )}
        </div>
      </div>
    </EnterpriseShell>
  );
}
