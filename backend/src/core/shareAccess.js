// GoArts AI - Who may share a record, and whether an existing share still counts
import { db } from '../db/inMemoryDb.js';
import { repos } from './repository.js';
import { activeMembership, hasDirectAccess } from './documentAccess.js';

const isAdmin = (user) => user?.role === 'admin' || user?.role === 'super_admin';

// Checks real membership of the record's workspace, not the X-Workspace-Id header.
const managesWorkspace = (user, orgId) => {
  const member = activeMembership(user, orgId);
  return Boolean(member) && (['manager', 'admin'].includes(member.role) || user.role === 'manager');
};

// Each rule matches who can already see the record elsewhere in the app.
const SHAREABLE = {
  document: { repo: repos.documents, allows: hasDirectAccess },
  booking: {
    repo: repos.bookings,
    allows: (b, user) =>
      isAdmin(user) ||
      b.customerId === user.id ||
      (db.artists || []).some((a) => a.id === b.artistId && a.userId === user.id),
  },
  workflow: {
    repo: repos.workflows,
    allows: (w, user) =>
      isAdmin(user) || [w.createdBy, w.assigneeId, w.approverId].includes(user.id) || managesWorkspace(user, w.orgId),
  },
  ai_execution: {
    repo: repos.aiExecutions,
    allows: (e, user) => isAdmin(user) || e.userId === user.id || managesWorkspace(user, e.orgId),
  },
};

export const isShareableType = (type) => Object.hasOwn(SHAREABLE, type);

export async function findShareable(type, id) {
  const record = isShareableType(type) ? await SHAREABLE[type].repo.findById(String(id)) : null;
  return record && !record.isDeleted ? record : null;
}

export function canShare(type, record, user) {
  return Boolean(record && user && isShareableType(type) && SHAREABLE[type].allows(record, user));
}

/** Live shares of a record made to this user, by someone who has access themselves. */
function grantsTo(type, record, user) {
  const current = new Date();
  return (db.shares || []).filter(
    (s) =>
      s.resourceType === type &&
      s.resourceId === record.id &&
      !s.revokedAt &&
      (!s.expiresAt || new Date(s.expiresAt) > current) &&
      (s.granteeUserId === user.id || (Boolean(user.email) && s.granteeEmail === user.email)) &&
      canShare(type, record, (db.users || []).find((u) => u.id === s.sharedByUserId))
  );
}

/** May see the record, so may read and post comments on it. */
export function canView(type, record, user) {
  return canShare(type, record, user) || Boolean(record && user && grantsTo(type, record, user).length);
}

/** May change a workflow and its tasks. */
export function canEditWorkflow(workflow, user) {
  return (
    canShare('workflow', workflow, user) ||
    Boolean(workflow && user && grantsTo('workflow', workflow, user).some((s) => ['editor', 'admin'].includes(s.permission)))
  );
}

/** May approve or reject a workflow: its approver, an admin, or a manager of its own workspace. */
export function canApproveWorkflow(workflow, user) {
  return Boolean(workflow && user) && (isAdmin(user) || workflow.approverId === user.id || managesWorkspace(user, workflow.orgId));
}
