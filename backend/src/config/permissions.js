// GoArts AI - Enterprise Role-Based Access Control (RBAC) & Subscription Quotas

export const ROLES = {
  SUPER_ADMIN: 'super_admin',
  ADMIN: 'admin',
  MANAGER: 'manager',
  ARTIST: 'artist',
  CUSTOMER: 'customer',
};

export const PERMISSIONS = {
  // Workspace & Users
  ORG_READ: 'org:read',
  ORG_MANAGE: 'org:manage',
  USERS_READ: 'users:read',
  USERS_MANAGE: 'users:manage',
  // Talent & Bookings
  ARTISTS_MANAGE: 'artists:manage',
  BOOKINGS_READ: 'bookings:read',
  BOOKINGS_CREATE: 'bookings:create',
  BOOKINGS_APPROVE: 'bookings:approve',
  PAYMENTS_EXECUTE: 'payments:execute',
  // Workflows & Approvals
  WORKFLOWS_READ: 'workflows:read',
  WORKFLOWS_CREATE: 'workflows:create',
  WORKFLOWS_APPROVE: 'workflows:approve',
  // AI Agents
  AI_EXECUTE: 'ai:execute',
  AI_APPROVE: 'ai:approve',
  AI_MONITOR: 'ai:monitor',
  // Documents & Sharing
  DOCS_READ: 'docs:read',
  DOCS_WRITE: 'docs:write',
  DOCS_SHARE: 'docs:share',
  // Integrations & Admin
  INTEGRATIONS_MANAGE: 'integrations:manage',
  WEBHOOKS_MANAGE: 'webhooks:manage',
  AUDIT_READ: 'audit:read',
  SYSTEM_MONITOR: 'system:monitor',
  SYSTEM_SETTINGS: 'system:settings',
  KYC_REVIEW: 'kyc:review',
  MEMBERSHIPS_REVIEW: 'memberships:review',
};

const ALL_PERMISSIONS = Object.values(PERMISSIONS);

export const ROLE_PERMISSIONS = {
  [ROLES.SUPER_ADMIN]: ALL_PERMISSIONS,
  [ROLES.ADMIN]: ALL_PERMISSIONS,
  [ROLES.MANAGER]: [
    PERMISSIONS.ORG_READ,
    PERMISSIONS.ORG_MANAGE,
    PERMISSIONS.USERS_READ,
    PERMISSIONS.ARTISTS_MANAGE,
    PERMISSIONS.BOOKINGS_READ,
    PERMISSIONS.BOOKINGS_CREATE,
    PERMISSIONS.BOOKINGS_APPROVE,
    PERMISSIONS.PAYMENTS_EXECUTE,
    PERMISSIONS.WORKFLOWS_READ,
    PERMISSIONS.WORKFLOWS_CREATE,
    PERMISSIONS.WORKFLOWS_APPROVE,
    PERMISSIONS.AI_EXECUTE,
    PERMISSIONS.AI_APPROVE,
    PERMISSIONS.AI_MONITOR,
    PERMISSIONS.DOCS_READ,
    PERMISSIONS.DOCS_WRITE,
    PERMISSIONS.DOCS_SHARE,
    PERMISSIONS.INTEGRATIONS_MANAGE,
    PERMISSIONS.WEBHOOKS_MANAGE,
    PERMISSIONS.AUDIT_READ,
  ],
  [ROLES.ARTIST]: [
    PERMISSIONS.ORG_READ,
    PERMISSIONS.ARTISTS_MANAGE,
    PERMISSIONS.BOOKINGS_READ,
    PERMISSIONS.BOOKINGS_APPROVE,
    PERMISSIONS.WORKFLOWS_READ,
    PERMISSIONS.WORKFLOWS_CREATE,
    PERMISSIONS.AI_EXECUTE,
    PERMISSIONS.DOCS_READ,
    PERMISSIONS.DOCS_WRITE,
    PERMISSIONS.DOCS_SHARE,
  ],
  [ROLES.CUSTOMER]: [
    PERMISSIONS.ORG_READ,
    PERMISSIONS.BOOKINGS_READ,
    PERMISSIONS.BOOKINGS_CREATE,
    PERMISSIONS.BOOKINGS_APPROVE,
    PERMISSIONS.PAYMENTS_EXECUTE,
    PERMISSIONS.WORKFLOWS_READ,
    PERMISSIONS.WORKFLOWS_CREATE,
    PERMISSIONS.AI_EXECUTE,
    PERMISSIONS.DOCS_READ,
    PERMISSIONS.DOCS_WRITE,
    PERMISSIONS.DOCS_SHARE,
  ],
};

export function getPermissionsForRole(role) {
  return ROLE_PERMISSIONS[role] || [];
}

// Permissions over the whole platform. They come only from a user's own account role,
// never from a role held inside a workspace, because workspace owners hand those out.
const PLATFORM_ONLY_PERMISSIONS = new Set([
  PERMISSIONS.SYSTEM_MONITOR,
  PERMISSIONS.SYSTEM_SETTINGS,
  PERMISSIONS.KYC_REVIEW,
  PERMISSIONS.MEMBERSHIPS_REVIEW,
]);

export function getWorkspacePermissions(workspaceRole) {
  return getPermissionsForRole(workspaceRole).filter((p) => !PLATFORM_ONLY_PERMISSIONS.has(p));
}

export function hasPermission(role, permission) {
  if (!role || !permission) return false;
  const perms = getPermissionsForRole(role);
  return perms.includes(permission);
}

export const PLAN_QUOTAS = {
  free: {
    label: 'Starter Free',
    aiExecutionsPerMonth: 25,
    maxTeamMembers: 2,
    maxStorageMb: 100,
    maxWebhooks: 1,
    maxApiKeys: 1,
  },
  pro: {
    label: 'GoArts Pro',
    aiExecutionsPerMonth: 250,
    maxTeamMembers: 10,
    maxStorageMb: 2048,
    maxWebhooks: 10,
    maxApiKeys: 5,
  },
  elite: {
    label: 'GoArts Elite',
    aiExecutionsPerMonth: 2000,
    maxTeamMembers: 50,
    maxStorageMb: 10240,
    maxWebhooks: 50,
    maxApiKeys: 20,
  },
  enterprise: {
    label: 'Enterprise Unlimited',
    aiExecutionsPerMonth: 100000,
    maxTeamMembers: 1000,
    maxStorageMb: 102400,
    maxWebhooks: 250,
    maxApiKeys: 100,
  },
};

export function getQuotaForPlan(plan = 'free') {
  return PLAN_QUOTAS[String(plan).toLowerCase()] || PLAN_QUOTAS.free;
}
