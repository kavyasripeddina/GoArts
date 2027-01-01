// Where a customer sends their ID, the first time or again after an admin asks for changes
import { useState } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import { X } from 'lucide-react';
import { authAPI } from '../../lib/api';
import IdFields from './IdFields';
import './verification.css';

export default function CustomerIdModal({ user, onClose, onSuccess }) {
  const sent = ['needs_info', 'rejected', 'under_review'].includes(user?.aadhaarStatus) ? user.aadhaarData : null;
  const onFile = sent?.maskedNumber && user.idDocumentOnFile ? { idType: sent.idType, number: sent.maskedNumber, fileName: 'id' } : null;
  const [form, setForm] = useState({ idType: sent?.idType || 'Aadhaar (UIDAI)', idNumber: '', legalName: sent?.legalName || user?.name || '', file: null });
  const [sending, setSending] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!form.file && onFile?.idType !== form.idType) return toast.error('Please add a photo or PDF of your ID.');
    setSending(true);
    try {
      const { data } = await authAPI.verifyAadhaar({
        idType: form.idType,
        aadhaarNumber: form.idNumber,
        legalName: form.legalName,
        idProofDoc: form.file?.dataUrl,
        idProofDocName: form.file?.name,
      });
      toast.success(data.message);
      onSuccess(data.user);
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Your ID could not be sent. Please try again.');
    } finally {
      setSending(false);
    }
  };

  return createPortal(
    <div className="modal-overlay vf-overlay">
      <form className="modal vf-dialog" role="dialog" aria-modal="true" aria-labelledby="vf-customer-title" onSubmit={submit}>
        <header className="vf-dialog__head">
          <div>
            <h3 id="vf-customer-title">Verify your ID</h3>
            <p>An admin checks it once. Then you can book artists, post gigs and use the AI tools.</p>
          </div>
          <button type="button" className="vf-close" onClick={onClose} aria-label="Close"><X size={20} /></button>
        </header>
        <div className="vf-dialog__body">
          {['needs_info', 'rejected'].includes(user?.aadhaarStatus) && user?.adminNotes && (
            <p className="vf-message vf-message--bad"><strong>What to fix:</strong> {user.adminNotes}</p>
          )}
          <IdFields value={form} onChange={(patch) => setForm((f) => ({ ...f, ...patch }))} onFile={onFile} />
        </div>
        <footer className="vf-dialog__foot">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={sending}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={sending}>{sending ? 'Sending…' : 'Send for review'}</button>
        </footer>
      </form>
    </div>,
    document.body
  );
}
