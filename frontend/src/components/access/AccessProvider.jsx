// Anyone can look around. This asks people to sign in, or to get their ID approved, when they use a feature.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { AccessContext } from '../../context/accessContextCore';
import { useAuth } from '../../context/useAuth';
import { canUseFeatures, idStatusOf } from '../../lib/access';
import { GigModal } from '../gigs/GigModal';
import CustomerIdModal from '../verification/CustomerIdModal';
import '../gigs/gigs-chat.css';

const ID_TEXT = {
  unverified: (action) => ['Verify your ID first', `GoArts checks everyone once. Send a photo of your government ID, and you can ${action} as soon as it is approved.`, 'Verify my ID'],
  under_review: (action) => ['Your ID is being checked', `You can ${action} as soon as it is approved. We will send you a notification.`, null],
  needs_info: (action, note) => ['Your ID needs a change', `${note || 'Please check your details and send your ID again.'} You can ${action} once it is approved.`, 'Fix and send again'],
  rejected: (action, note) => ['Your ID was not approved', `${note || 'Please check your details and send your ID again.'} You can ${action} once it is approved.`, 'Fix and send again'],
};

export default function AccessProvider({ children }) {
  const { user, updateUser, refreshUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [ask, setAsk] = useState(null); // { action, from, state }
  const [sendingId, setSendingId] = useState(false);
  const allowed = canUseFeatures(user);
  const here = location.pathname + location.search;

  const requireAccess = useCallback((action, { from } = {}) => {
    if (allowed) return true;
    setAsk({ action, from: from || here, state: location.state });
    return false;
  }, [allowed, here, location.state]);

  // The server has the last word, for example when an approval was taken back a moment ago
  useEffect(() => {
    const onRefused = async () => {
      await refreshUser();
      setAsk((open) => open || { action: 'use this', from: here, state: location.state });
    };
    window.addEventListener('goarts:access', onRefused);
    return () => window.removeEventListener('goarts:access', onRefused);
  }, [here, location.state, refreshUser]);

  // The approval may have arrived since the page was opened
  useEffect(() => { if (ask) refreshUser(); }, [ask, refreshUser]);
  useEffect(() => {
    if (!ask || !allowed) return;
    setAsk(null);
    toast.success('Your ID is approved. You can go on.');
  }, [ask, allowed]);

  const close = useCallback(() => setAsk(null), []);
  const value = useMemo(() => ({ allowed, idStatus: idStatusOf(user), requireAccess }), [allowed, user, requireAccess]);

  const goTo = (path) => {
    close();
    navigate(path, { state: { from: ask.from, fromState: ask.state } });
  };
  const verify = () => {
    if (user.role !== 'artist') return setSendingId(true);
    close();
    return navigate('/artist/dashboard?tab=settings', { state: { backTo: ask.from } });
  };

  const [title, body, button] = !ask ? [] : user
    ? ID_TEXT[idStatusOf(user)]?.(ask.action, user.adminNotes) || []
    : [`Sign in to ${ask.action}`, 'You can look around GoArts without an account. To use it, create a free account and send a photo of your ID. We check it once.'];

  return (
    <AccessContext.Provider value={value}>
      {children}
      {title && !sendingId && (
        <GigModal
          title={title}
          onClose={close}
          maxWidth="460px"
          footer={user ? (
            <>
              <button type="button" className={`btn ${button ? 'btn-secondary' : 'btn-primary'}`} onClick={close}>{button ? 'Not now' : 'OK'}</button>
              {button && <button type="button" className="btn btn-primary" onClick={verify}>{button}</button>}
            </>
          ) : (
            <>
              <button type="button" className="btn btn-secondary" onClick={() => goTo('/register')}>Create account</button>
              <button type="button" className="btn btn-primary" onClick={() => goTo('/login')}>Sign in</button>
            </>
          )}
        >
          <p style={{ lineHeight: 1.6, color: 'var(--text-secondary)', overflowWrap: 'anywhere' }}>{body}</p>
        </GigModal>
      )}
      {sendingId && user && (
        <CustomerIdModal user={user} onClose={() => { setSendingId(false); close(); }} onSuccess={updateUser} />
      )}
    </AccessContext.Provider>
  );
}
