// GoArts AI - Who may open, change, share or delete a vault document
import { db } from '../db/inMemoryDb.js';

const isAdmin = (user) => user?.role === 'admin' || user?.role === 'super_admin';

/** The user's live membership of a workspace. The X-Workspace-Id header alone proves nothing. */
export function activeMembership(user, orgId) {
  if (!user || !orgId) return null;
  return (
    (db.members || []).find(
      (m) => m.orgId === orgId && m.userId === user.id && !['removed', 'suspended'].includes(m.status)
    ) || null
  );
}

/** Access in the user's own right: admin, uploader, or member of the document's workspace. */
export function hasDirectAccess(doc, user) {
  if (!doc || !user) return false;
  return isAdmin(user) || doc.uploadedBy === user.id || Boolean(activeMembership(user, doc.orgId));
}

/** A share counts only while it is live and the person who made it has direct access themselves. */
export function isShareValid(share, doc) {
  if (!share || !doc || share.revokedAt) return false;
  if (share.expiresAt && new Date(share.expiresAt) <= new Date()) return false;
  const sharer = (db.users || []).find((u) => u.id === share.sharedByUserId);
  return hasDirectAccess(doc, sharer);
}

function grantsFor(doc, user) {
  return (db.shares || []).filter(
    (s) =>
      s.resourceType === 'document' &&
      s.resourceId === doc.id &&
      (s.granteeUserId === user.id || (Boolean(user.email) && s.granteeEmail === user.email)) &&
      isShareValid(s, doc)
  );
}

/** Workspace documents open only while that workspace is the active one, as before. */
export function canReadDocument(doc, user, workspaceId) {
  if (!doc || !user) return false;
  if (isAdmin(user) || doc.uploadedBy === user.id) return true;
  if (workspaceId && doc.orgId === workspaceId && activeMembership(user, workspaceId)) return true;
  return grantsFor(doc, user).length > 0;
}

export function canEditDocument(doc, user) {
  if (!doc || !user) return false;
  return hasDirectAccess(doc, user) || grantsFor(doc, user).some((s) => ['editor', 'admin'].includes(s.permission));
}

export function canDeleteDocument(doc, user) {
  if (!doc || !user) return false;
  if (isAdmin(user) || doc.uploadedBy === user.id) return true;
  return ['manager', 'admin'].includes(activeMembership(user, doc.orgId)?.role);
}

/** The workspace a new document may be filed under, or null. */
export function uploadWorkspace(user, workspaceId) {
  if (!workspaceId) return null;
  return isAdmin(user) || activeMembership(user, workspaceId) ? workspaceId : null;
}
