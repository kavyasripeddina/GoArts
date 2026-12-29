// GoArts AI - Integrations Registry, Webhooks, Partner API Keys & OpenAPI Explorer
import { useEffect, useState, useCallback } from 'react';
import { Webhook, Key, Plug, Play, Trash2, BookOpen } from 'lucide-react';
import EnterpriseShell from '../../design-system/EnterpriseShell';
import StatusBadge from '../../design-system/StatusBadge';
import { enterpriseAPI } from '../../lib/api';
import toast from 'react-hot-toast';

export default function IntegrationsPage() {
  const [catalog, setCatalog] = useState([]);
  const [webhooks, setWebhooks] = useState([]);
  const [deliveries, setDeliveries] = useState([]);
  const [apiKeys, setApiKeys] = useState([]);
  const [openApi, setOpenApi] = useState(null);

  const [hookForm, setHookForm] = useState({ name: '', url: 'https://example.com/webhooks/goarts' });
  const [keyName, setKeyName] = useState('');
  const [newRawKey, setNewRawKey] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [cat, wh, ak, spec] = await Promise.all([
        enterpriseAPI.integrationsCatalog(),
        enterpriseAPI.listWebhooks(),
        enterpriseAPI.listApiKeys(),
        enterpriseAPI.openApiSpec(),
      ]);
      setCatalog(cat.data.data?.integrations || []);
      setWebhooks(wh.data.data?.webhooks || []);
      setDeliveries(wh.data.data?.recentDeliveries || []);
      setApiKeys(ak.data.data?.apiKeys || []);
      setOpenApi(spec.data || null);
    } catch {
      toast.error('Failed to load integration center.');
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateWebhook = async (e) => {
    e.preventDefault();
    if (!hookForm.name.trim() || !hookForm.url.trim()) return;
    try {
      await enterpriseAPI.createWebhook(hookForm);
      toast.success('Webhook registered with HMAC-SHA256 secret!');
      setHookForm({ name: '', url: 'https://example.com/webhooks/goarts' });
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to add webhook.');
    }
  };

  const handleTestWebhook = async (id) => {
    try {
      await enterpriseAPI.testWebhook(id);
      toast.success('Test webhook event dispatched!');
      loadAll();
    } catch {
      toast.error('Test ping failed.');
    }
  };

  const handleCreateKey = async (e) => {
    e.preventDefault();
    if (!keyName.trim()) return;
    try {
      const { data } = await enterpriseAPI.createApiKey({ name: keyName.trim() });
      setNewRawKey(data.data?.apiKey?.secretKey || '');
      setKeyName('');
      toast.success('Scoped API Key issued!');
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to issue API key.');
    }
  };

  return (
    <EnterpriseShell
      title="Integrations, Webhooks & API Management"
      subtitle="Connect external CRMs, register HMAC-signed webhooks, issue API keys & explore OpenAPI 3.1 docs"
    >
      {/* Integrations Catalog */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
        {catalog.map((item) => (
          <div key={item.id} style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: '14px', padding: '1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
              <Plug size={17} color="#4285F4" />
              <StatusBadge status={item.status} />
            </div>
            <div style={{ fontWeight: 800, fontSize: '0.92rem' }}>{item.name}</div>
            <div style={{ fontSize: '0.72rem', color: '#4285F4', fontWeight: 700, marginBottom: '0.35rem' }}>{item.category}</div>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>{item.description}</div>
          </div>
        ))}
      </div>

      {/* Webhooks & API Keys */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.25rem', marginBottom: '1.5rem' }}>
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: '16px', padding: '1.25rem' }}>
          <h3 style={{ margin: '0 0 0.85rem', fontSize: '1rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Webhook size={17} color="#4285F4" /> Outbound Webhooks ({webhooks.length})
          </h3>
          <form onSubmit={handleCreateWebhook} style={{ display: 'grid', gap: '0.5rem', marginBottom: '0.9rem' }}>
            <input className="form-input" placeholder="Webhook name (e.g. Finance Sync)" value={hookForm.name} onChange={(e) => setHookForm((p) => ({ ...p, name: e.target.value }))} />
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <input className="form-input" placeholder="https://..." value={hookForm.url} onChange={(e) => setHookForm((p) => ({ ...p, url: e.target.value }))} />
              <button type="submit" className="btn btn-primary btn-sm">Add</button>
            </div>
          </form>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {webhooks.map((w) => (
              <div key={w.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.6rem 0.75rem', borderRadius: '10px', background: 'var(--color-surface)', border: '1px solid var(--color-border)', fontSize: '0.78rem' }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700 }}>{w.name}</div>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>{w.url}</div>
                </div>
                <div style={{ display: 'flex', gap: '0.35rem' }}>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleTestWebhook(w.id)} title="Send test ping"><Play size={12} /></button>
                  <button type="button" className="btn btn-secondary btn-sm" style={{ color: '#ef4444' }} onClick={() => enterpriseAPI.deleteWebhook(w.id).then(loadAll)}><Trash2 size={12} /></button>
                </div>
              </div>
            ))}
          </div>
          {deliveries.length > 0 && (
            <div style={{ marginTop: '0.85rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              Latest delivery: <strong>{deliveries[0].eventType}</strong> ({deliveries[0].status})
            </div>
          )}
        </div>

        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: '16px', padding: '1.25rem' }}>
          <h3 style={{ margin: '0 0 0.85rem', fontSize: '1rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Key size={17} color="#f59e0b" /> Partner API Keys ({apiKeys.length})
          </h3>
          <form onSubmit={handleCreateKey} style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.85rem' }}>
            <input className="form-input" placeholder="Key label (e.g. Agency ERP)" value={keyName} onChange={(e) => setKeyName(e.target.value)} />
            <button type="submit" className="btn btn-primary btn-sm">Issue Key</button>
          </form>
          {newRawKey && (
            <div style={{ background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.35)', borderRadius: '10px', padding: '0.65rem', marginBottom: '0.75rem', fontSize: '0.76rem' }}>
              <strong>Copy Secret Key Now (shown once):</strong>
              <div style={{ fontFamily: 'monospace', marginTop: '0.2rem', wordBreak: 'break-all' }}>{newRawKey}</div>
            </div>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {apiKeys.map((k) => (
              <div key={k.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.6rem 0.75rem', borderRadius: '10px', background: 'var(--color-surface)', border: '1px solid var(--color-border)', fontSize: '0.78rem' }}>
                <div>
                  <div style={{ fontWeight: 700 }}>{k.name}</div>
                  <div style={{ fontFamily: 'monospace', color: 'var(--text-muted)', fontSize: '0.72rem' }}>{k.prefix}••••••••</div>
                </div>
                {k.revokedAt ? (
                  <StatusBadge status="revoked" />
                ) : (
                  <button type="button" className="btn btn-secondary btn-sm" style={{ color: '#ef4444' }} onClick={() => enterpriseAPI.revokeApiKey(k.id).then(loadAll)}>
                    Revoke
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* OpenAPI Documentation */}
      {openApi && (
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: '16px', padding: '1.25rem' }}>
          <h3 style={{ margin: '0 0 0.65rem', fontSize: '1rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <BookOpen size={17} color="#10b981" /> {openApi.info?.title} (OpenAPI {openApi.openapi})
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '0.6rem' }}>
            {Object.entries(openApi.paths || {}).map(([pathKey, methods]) => (
              <div key={pathKey} style={{ padding: '0.65rem 0.85rem', borderRadius: '10px', background: 'var(--color-surface)', border: '1px solid var(--color-border)', fontSize: '0.78rem' }}>
                <div style={{ fontFamily: 'monospace', fontWeight: 700, color: '#4285F4' }}>{pathKey}</div>
                <div style={{ color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                  {Object.entries(methods).map(([m, info]) => `${m.toUpperCase()}: ${info.summary}`).join(' | ')}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </EnterpriseShell>
  );
}
