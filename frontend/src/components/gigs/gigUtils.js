export const GIG_CATEGORIES = ['Singer', 'Band', 'Dancer', 'DJ', 'Comedian', 'Cultural Troupe', 'Instrumentalist'];

export const todayInIndia = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

/** "50,000" or "₹50000" gives 50000. Anything that is not a positive amount gives null. */
export const parseAmount = (value) => {
  const clean = String(value ?? '').replace(/[₹,\s]/g, '');
  const amount = Number(clean);
  return clean && Number.isFinite(amount) && amount >= 1 ? Math.round(amount) : null;
};

export const gigState = (gig) => {
  if (gig.status === 'booked') return gig.canReopen ? ['Booking cancelled', 'badge-warning'] : ['Booked', 'badge-success'];
  if (gig.adminHold) return ['On hold by GoArts', 'badge-warning'];
  if (gig.isPast) return ['Date passed', 'badge-muted'];
  return {
    open: ['Open', 'badge-success'], paused: ['Paused', 'badge-warning'],
    closed: ['Closed', 'badge-muted'], cancelled: ['Cancelled', 'badge-muted'],
  }[gig.status] || [gig.status, 'badge-muted'];
};

export const PITCH_STATES = {
  pending: ['Waiting for reply', 'badge-warning'],
  accepted: ['Accepted', 'badge-success'],
  declined: ['Not chosen', 'badge-muted'],
  not_selected: ['Booked with another artist', 'badge-muted'],
  withdrawn: ['Withdrawn', 'badge-muted'],
};
