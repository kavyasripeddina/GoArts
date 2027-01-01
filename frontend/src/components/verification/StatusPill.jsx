import './verification.css';
import { statusOf } from './status';

export default function StatusPill({ status, label }) {
  const s = statusOf(status);
  return <span className={`vf-pill vf-pill--${s.tone}`}>{label || s.label}</span>;
}
