// Who may use a feature, and where to send people after they sign in
const isAdmin = (user) => ['admin', 'super_admin'].includes(user?.role);

/** verified, under_review, needs_info, rejected or unverified. Null for a visitor. */
export const idStatusOf = (user) => {
  if (!user) return null;
  if (isAdmin(user) || (user.idStatus ? user.idStatus === 'verified' : user.aadhaarVerified)) return 'verified';
  return user.idStatus || (user.aadhaarStatus === 'verified' ? 'unverified' : user.aadhaarStatus) || 'unverified';
};
export const canUseFeatures = (user) => idStatusOf(user) === 'verified';

export const homeOf = (user) => (isAdmin(user) ? '/admin' : user?.role === 'artist' ? '/artist/dashboard' : '/dashboard');

/** The page someone was on before signing in, when it is a page of this site that their account can open. */
export function returnPath(user, from) {
  const home = homeOf(user);
  if (typeof from !== 'string' || !/^\/(?![/\\])/.test(from)) return home;
  const path = from.split(/[?#]/)[0];
  if (['/login', '/register'].includes(path)) return home;
  if (['/admin', '/artist/dashboard', '/dashboard'].includes(path) || isAdmin(user)) return path === home ? from : home;
  return from;
}
