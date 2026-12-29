// GoArts AI - Enterprise Document & File Management Vault (DMS)
import { useEffect, useState, useCallback } from 'react';
import { Upload, Folder, Download, Eye, History, Share2, Trash2, FileText } from 'lucide-react';
import EnterpriseShell from '../../design-system/EnterpriseShell';
import DataTable from '../../design-system/DataTable';
import SlideOverDrawer from '../../design-system/SlideOverDrawer';
import ShareModal from '../sharing/ShareModal';
import { enterpriseAPI } from '../../lib/api';
import toast from 'react-hot-toast';

export default function DocumentsVaultPage() {
  const [docs, setDocs] = useState([]);
  const [folders, setFolders] = useState(['Contracts', 'Technical Riders', 'KYC Dossiers', 'Invoices', 'Promotional Media', 'General']);
  const [folderFilter, setFolderFilter] = useState('All');
  const [loading, setLoading] = useState(true);
  const [showUpload, setShowUpload] = useState(false);

  const [uploadForm, setUploadForm] = useState({ title: '', folder: 'Contracts', tags: '', file: null, contentText: '' });
  const [selectedDoc, setSelectedDoc] = useState(null);
  const [docVersions, setDocVersions] = useState([]);
  const [shareTarget, setShareTarget] = useState(null);
  const [versionNote, setVersionNote] = useState('');
  const [versionFile, setVersionFile] = useState(null);

  const loadDocs = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await enterpriseAPI.listDocuments({ folder: folderFilter });
      setDocs(data.data?.documents || []);
      if (data.data?.folders) setFolders(data.data.folders);
    } catch {
      toast.error('Failed to load documents.');
    } finally {
      setLoading(false);
    }
  }, [folderFilter]);

  useEffect(() => {
    loadDocs();
  }, [loadDocs]);

  const handleUpload = async (e) => {
    e.preventDefault();
    try {
      if (uploadForm.file) {
        const fd = new FormData();
        fd.append('file', uploadForm.file);
        fd.append('title', uploadForm.title || uploadForm.file.name);
        fd.append('folder', uploadForm.folder);
        fd.append('tags', uploadForm.tags);
        await enterpriseAPI.uploadDocument(fd);
      } else if (uploadForm.contentText.trim()) {
        await enterpriseAPI.uploadTextDocument({
          title: uploadForm.title || 'Untitled Note',
          folder: uploadForm.folder,
          tags: uploadForm.tags,
          contentText: uploadForm.contentText,
        });
      } else {
        return toast.error('Select a file or enter document text.');
      }
      toast.success('Document stored securely in Vault!');
      setUploadForm({ title: '', folder: 'Contracts', tags: '', file: null, contentText: '' });
      setShowUpload(false);
      loadDocs();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Upload failed.');
    }
  };

  const inspectDoc = async (doc) => {
    setSelectedDoc(doc);
    try {
      const { data } = await enterpriseAPI.getDocument(doc.id);
      setDocVersions(data.data?.versions || []);
    } catch {}
  };

  const handleUploadVersion = async (e) => {
    e.preventDefault();
    if (!selectedDoc || !versionFile) return toast.error('Choose a file for the new version.');
    try {
      const fd = new FormData();
      fd.append('documentId', selectedDoc.id);
      fd.append('file', versionFile);
      fd.append('changeNote', versionNote || 'Updated file revision');
      await enterpriseAPI.uploadDocument(fd);
      toast.success('New version uploaded!');
      setVersionFile(null);
      setVersionNote('');
      inspectDoc(selectedDoc);
      loadDocs();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Version upload failed.');
    }
  };

  const handleDownload = async (doc, preview = false, version = null) => {
    try {
      const res = await enterpriseAPI.downloadDocumentBlob(doc.id, {
        ...(preview ? { preview: 'true' } : {}),
        ...(version ? { version } : {}),
      });
      const blobUrl = window.URL.createObjectURL(res.data);
      if (preview) {
        window.open(blobUrl, '_blank', 'noopener,noreferrer');
      } else {
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = doc.originalName || `${doc.title}`;
        a.click();
      }
    } catch {
      toast.error('Download failed.');
    }
  };

  const handleDelete = async (id) => {
    try {
      await enterpriseAPI.deleteDocument(id);
      toast.success('Document removed from Vault.');
      if (selectedDoc?.id === id) setSelectedDoc(null);
      loadDocs();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Delete failed.');
    }
  };

  const columns = [
    {
      key: 'title',
      label: 'Document',
      render: (r) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <FileText size={16} color="#4285F4" />
          <div>
            <div style={{ fontWeight: 700 }}>{r.title}</div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{r.originalName}</div>
          </div>
        </div>
      ),
    },
    { key: 'folder', label: 'Folder', render: (r) => <span className="tag">{r.folder}</span> },
    { key: 'currentVersion', label: 'Version', render: (r) => <strong style={{ color: '#4285F4' }}>v{r.currentVersion || 1}</strong> },
    { key: 'sizeBytes', label: 'Size', render: (r) => `${((r.sizeBytes || 0) / 1024).toFixed(1)} KB` },
    {
      key: 'actions',
      label: 'Actions',
      sortable: false,
      render: (r) => (
        <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleDownload(r, true)} title="Preview">
            <Eye size={13} />
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleDownload(r, false)} title="Download">
            <Download size={13} />
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => inspectDoc(r)} title="Versions">
            <History size={13} />
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setShareTarget({ resourceType: 'document', resourceId: r.id, resourceTitle: r.title })}
            title="Share"
          >
            <Share2 size={13} />
          </button>
          <button type="button" className="btn btn-secondary btn-sm" style={{ color: '#ef4444' }} onClick={() => handleDelete(r.id)} title="Delete">
            <Trash2 size={13} />
          </button>
        </div>
      ),
    },
  ];

  return (
    <EnterpriseShell
      title="Enterprise Document Vault"
      subtitle="Versioned file storage, access-controlled contracts, riders, KYC dossiers & inline previews"
      actions={
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowUpload((v) => !v)} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
          <Upload size={14} /> Upload Document
        </button>
      }
    >
      {/* Folder Chips */}
      <div style={{ display: 'flex', gap: '0.5rem', overflowX: 'auto', paddingBottom: '0.75rem', marginBottom: '1rem' }}>
        {['All', ...folders].map((f) => {
          const active = folderFilter === f;
          return (
            <button
              key={f}
              type="button"
              onClick={() => setFolderFilter(f)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.4rem 0.85rem',
                borderRadius: '999px',
                border: `1px solid ${active ? '#4285F4' : 'var(--color-border)'}`,
                background: active ? 'rgba(66, 133, 244, 0.14)' : 'var(--color-card)',
                color: active ? '#4285F4' : 'var(--text-secondary)',
                fontSize: '0.8rem',
                fontWeight: 700,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              <Folder size={13} /> {f}
            </button>
          );
        })}
      </div>

      {showUpload && (
        <form onSubmit={handleUpload} style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: '16px', padding: '1.25rem', marginBottom: '1.25rem' }}>
          <h3 style={{ margin: '0 0 0.85rem', fontSize: '0.98rem', fontWeight: 800 }}>Upload File or Text Document</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.85rem', marginBottom: '0.85rem' }}>
            <div>
              <label className="form-label">Document Title</label>
              <input className="form-input" placeholder="e.g. Stadium Sound Rider" value={uploadForm.title} onChange={(e) => setUploadForm((p) => ({ ...p, title: e.target.value }))} />
            </div>
            <div>
              <label className="form-label">Folder</label>
              <select className="form-select" value={uploadForm.folder} onChange={(e) => setUploadForm((p) => ({ ...p, folder: e.target.value }))}>
                {folders.map((f) => <option key={f} value={f}>{f}</option>)}
              </select>
            </div>
            <div>
              <label className="form-label">Attach File (Optional if typing text)</label>
              <input className="form-input" type="file" onChange={(e) => setUploadForm((p) => ({ ...p, file: e.target.files?.[0] || null }))} />
            </div>
          </div>
          {!uploadForm.file && (
            <div style={{ marginBottom: '0.85rem' }}>
              <label className="form-label">Or Create Structured Text Document</label>
              <textarea className="form-textarea" rows={3} placeholder="Paste contract clauses, rider specs, or checklist..." value={uploadForm.contentText} onChange={(e) => setUploadForm((p) => ({ ...p, contentText: e.target.value }))} />
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowUpload(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary btn-sm">Upload to Vault</button>
          </div>
        </form>
      )}

      <DataTable columns={columns} rows={docs} loading={loading} searchPlaceholder="Search documents by title, filename or tag..." />

      <SlideOverDrawer
        open={Boolean(selectedDoc)}
        title={selectedDoc?.title || ''}
        subtitle={selectedDoc ? `${selectedDoc.folder} • Current: v${selectedDoc.currentVersion}` : ''}
        onClose={() => setSelectedDoc(null)}
      >
        {selectedDoc && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <form onSubmit={handleUploadVersion} style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '12px', padding: '1rem' }}>
              <h4 style={{ margin: '0 0 0.65rem', fontSize: '0.86rem', fontWeight: 800 }}>Upload New Revision</h4>
              <input className="form-input" type="file" onChange={(e) => setVersionFile(e.target.files?.[0] || null)} style={{ marginBottom: '0.5rem' }} />
              <input className="form-input" placeholder="Revision note (e.g. Updated stage mic count)" value={versionNote} onChange={(e) => setVersionNote(e.target.value)} style={{ marginBottom: '0.65rem' }} />
              <button type="submit" className="btn btn-primary btn-sm">Upload v{(selectedDoc.currentVersion || 1) + 1}</button>
            </form>

            <div>
              <h4 style={{ margin: '0 0 0.65rem', fontSize: '0.88rem', fontWeight: 800 }}>Version History</h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                {docVersions.map((v) => (
                  <div key={v.id} style={{ padding: '0.75rem', borderRadius: '10px', background: 'var(--color-surface)', border: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                    <div>
                      <div style={{ fontWeight: 800, fontSize: '0.84rem', color: '#4285F4' }}>Version v{v.version}</div>
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>{v.changeNote}</div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>By {v.uploadedByName} • {new Date(v.createdAt).toLocaleString()}</div>
                    </div>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleDownload(selectedDoc, false, v.version)}>
                      <Download size={13} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </SlideOverDrawer>

      <ShareModal open={Boolean(shareTarget)} {...(shareTarget || {})} onClose={() => setShareTarget(null)} />
    </EnterpriseShell>
  );
}
