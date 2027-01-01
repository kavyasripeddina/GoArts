// Shared dialog frame for the gig board
import { useEffect } from 'react';
import { X, ShieldCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export function GigModal({ title, subtitle, onClose, footer, children, onSubmit, maxWidth = '560px' }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const Frame = onSubmit ? 'form' : 'div';
  return (
    <div className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <Frame className="modal gig-modal" role="dialog" aria-modal="true" aria-label={title} style={{ maxWidth }} onSubmit={onSubmit} noValidate={onSubmit ? true : undefined}>
        <div className="modal__header">
          <div style={{ minWidth: 0 }}>
            <h3>{title}</h3>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><X size={20} /></button>
        </div>
        <div className="modal__body">{children}</div>
        {footer && <div className="modal__footer">{footer}</div>}
      </Frame>
    </div>
  );
}

/** Shown before a form the server would refuse, so nobody fills it in for nothing. */
export function IdNeededModal({ title, action, isUnderReview, link, onClose }) {
  const navigate = useNavigate();
  return (
    <GigModal
      title={title}
      onClose={onClose}
      maxWidth="440px"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>Close</button>
          {!isUnderReview && <button type="button" className="btn btn-primary" onClick={() => navigate(link)}>Verify my ID</button>}
        </>
      }
    >
      <div className="gig-note" style={{ display: 'flex', gap: '0.75rem' }}>
        <ShieldCheck size={20} style={{ flexShrink: 0 }} />
        <span>
          {isUnderReview
            ? `Your ID is with the GoArts team for review. You can ${action} as soon as it is approved.`
            : `GoArts checks every customer and artist. Submit your government ID, and you can ${action} once an admin approves it.`}
        </span>
      </div>
    </GigModal>
  );
}
