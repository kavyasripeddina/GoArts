// GoArts AI - The link from a booking to a complaint about it. On hold, it also says who reported the problem.
import { Flag } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/useAuth';

export default function ReportProblem({ booking }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const isOnHold = booking.dispute?.status === 'open';
  const side = booking.customerId === user?.id ? 'customer' : 'artist';
  const label = !isOnHold ? 'Report a problem' : booking.dispute.openedBy === side ? 'Open my complaint' : 'Tell us your side';
  const open = () => navigate(`${user?.role === 'artist' ? '/artist/dashboard' : '/dashboard'}?tab=support&report=${booking.id}`);
  return (
    <button type="button" className={`btn btn-sm ${isOnHold ? 'btn-primary' : 'btn-secondary'}`} onClick={open}>
      <Flag size={14} /> {label}
    </button>
  );
}
