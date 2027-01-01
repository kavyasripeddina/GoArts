// One set of words for each verification status, used in the customer, artist and admin accounts
export const STATUS = {
  verified: { label: 'ID verified', tone: 'ok' },
  celebrity_verified: { label: 'Verified established artist', tone: 'ok' },
  approved: { label: 'Approved', tone: 'ok' },
  under_review: { label: 'Being reviewed', tone: 'wait' },
  needs_info: { label: 'Changes needed', tone: 'bad' },
  rejected: { label: 'Not approved', tone: 'bad' },
  unverified: { label: 'Not verified', tone: 'none' },
};
export const statusOf = (key) => STATUS[key] || STATUS.unverified;

export const customerStatus = (user) => (user?.aadhaarVerified ? 'verified' : user?.aadhaarStatus === 'verified' ? 'unverified' : user?.aadhaarStatus || 'unverified');

export const formatWhen = (value) =>
  value ? new Date(value).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
