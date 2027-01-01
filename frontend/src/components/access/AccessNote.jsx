// Says at the top of a tool what is needed to use it, so nobody fills in a form for nothing
import { useAuth } from '../../context/useAuth';
import { useAccess } from '../../context/accessContextCore';

const TEXT = {
  unverified: ['once your ID is approved.', 'Verify my ID'],
  under_review: ['as soon as your ID is approved. We are checking it now.', null],
  needs_info: ['once your ID is approved. It needs a change first.', 'See what to fix'],
  rejected: ['once your ID is approved. It was not approved last time.', 'See what to fix'],
};

/** `action` finishes the sentence "You can ...". `lead` is an optional sentence before it. */
export default function AccessNote({ action, lead }) {
  const { loading } = useAuth();
  const { allowed, idStatus, requireAccess } = useAccess();
  if (allowed || loading) return null;
  const [when, button] = idStatus ? TEXT[idStatus] : ['after you sign in and your ID is approved.', 'Sign in'];
  return (
    <p className="tool__note" style={{ marginTop: 0, marginBottom: 'clamp(1.25rem, 2vw, 2rem)' }}>
      <span>{lead && `${lead} `}You can {action} {when}</span>
      {button && <button type="button" className="btn btn-hot btn-sm" onClick={() => requireAccess(action)}>{button}</button>}
    </p>
  );
}
