// Shared dialog frame for the gig board
import { useEffect } from 'react';
import { X } from 'lucide-react';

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
