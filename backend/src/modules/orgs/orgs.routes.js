// GoArts AI - Multi-Tenant Organizations, Workspaces, Team RBAC & Session Management
import express from 'express';
import { authenticate, requirePermission, requireVerified } from '../../middleware/auth.js';
import { PERMISSIONS, ROLES, getQuotaForPlan, getWorkspacePermissions } from '../../config/permissions.js';
import { asyncHandler, sendSuccess, sendCreated } from '../../core/response.js';
import { BadRequestError, ForbiddenError, NotFoundError, QuotaExceededError } from '../../core/errors.js';
import { repos } from '../../core/repository.js';
import { db, findUserByEmail, newId, now } from '../../db/inMemoryDb.js';

const router = express.Router();

// Only a platform admin may hand out the workspace admin role
const assertAssignableRole = (role, isAdmin) => {
  const allowedRoles = [ROLES.MANAGER, ROLES.ARTIST, ROLES.CUSTOMER];
  if (isAdmin) allowedRoles.push(ROLES.ADMIN);
  if (!allowedRoles.includes(role)) {
    throw new BadRequestError(`Invalid workspace role. Allowed: ${allowedRoles.join(', ')}`);
  }
};

/**
 * Ensure user always has at least one personal/agency workspace seamlessly
 */
export async function ensureDefaultWorkspace(user, options = {}) {
  let memberships = (db.members || []).filter((m) => m.userId === user.id && m.status !== 'removed');
  if (memberships.length > 0) {
    const orgIds = memberships.map((m) => m.orgId);
    const orgs = (db.organizations || []).filter((o) => orgIds.includes(o.id));
    if (!user.defaultOrgId && orgs[0]?.id) {
      user.defaultOrgId = orgs[0].id;
      await repos.users.update(user.id, { defaultOrgId: orgs[0].id });
    }
    return { orgs, memberships };
  }

  const customOrgName = options.orgName && String(options.orgName).trim();
  const defaultName = customOrgName
    || (user.role === 'manager'
      ? `${user.name || 'Agency'} Agency Workspace`
      : user.role === 'artist'
      ? `${user.name || 'Artist'} Studio`
      : `${user.name || 'GoArts'} Workspace`);

  const slugBase = defaultName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || 'workspace';
  const orgId = newId();
  const orgType = options.orgType
    || (user.role === 'artist' ? 'artist_studio' : user.role === 'admin' ? 'platform_ops' : 'event_agency');
  const org = await repos.organizations.create({
    id: orgId,
    name: defaultName,
    slug: `${slugBase}-${orgId.slice(0, 6)}`,
    ownerId: user.id,
    plan: user.role === 'admin' ? 'enterprise' : 'pro',
    type: orgType,
    settings: {
      allowExternalShareLinks: true,
      requireAiApproval: false,
      defaultCurrency: 'INR',
    },
  });

  const member = await repos.members.create({
    orgId,
    userId: user.id,
    role: user.role === 'admin' ? ROLES.ADMIN : user.role || ROLES.CUSTOMER,
    status: 'active',
    joinedAt: now(),
  });

  user.defaultOrgId = orgId;
  await repos.users.update(user.id, { defaultOrgId: orgId });
  return { orgs: [org], memberships: [member] };
}

// ── Workspaces / Organizations ────────────────────────────────
router.get(
  '/orgs',
  authenticate,
  asyncHandler(async (req, res) => {
    const { orgs, memberships } = await ensureDefaultWorkspace(req.user);
    const enriched = orgs.map((o) => {
      const m = memberships.find((mem) => mem.orgId === o.id);
      const memberCount = (db.members || []).filter((mem) => mem.orgId === o.id && mem.status !== 'removed').length;
      return {
        ...o,
        myRole: m?.role || req.user.role,
        memberCount,
        quotas: getQuotaForPlan(o.plan),
      };
    });
    sendSuccess(res, { organizations: enriched, activeWorkspaceId: req.workspaceId || enriched[0]?.id });
  })
);

router.post(
  '/orgs',
  authenticate,
  requireVerified,
  asyncHandler(async (req, res) => {
    const { name, type = 'event_agency', plan = 'pro' } = req.body;
    if (!name || !String(name).trim()) {
      throw new BadRequestError('Workspace name is required.');
    }
    const orgId = newId();
    const slugBase = String(name)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const org = await repos.organizations.create({
      id: orgId,
      name: String(name).trim(),
      slug: `${slugBase || 'org'}-${orgId.slice(0, 6)}`,
      ownerId: req.user.id,
      plan: ['free', 'pro', 'elite', 'enterprise'].includes(plan) ? plan : 'pro',
      type,
      settings: {
        allowExternalShareLinks: true,
        requireAiApproval: true,
        defaultCurrency: 'INR',
      },
    });

    await repos.members.create({
      orgId,
      userId: req.user.id,
      role: req.user.role === 'admin' ? ROLES.ADMIN : ROLES.MANAGER,
      status: 'active',
      joinedAt: now(),
    });

    await repos.auditLogs.create({
      adminId: req.user.id,
      action: 'workspace_created',
      targetType: 'organization',
      targetId: orgId,
      details: { name: org.name, plan: org.plan },
    });

    sendCreated(res, { organization: { ...org, quotas: getQuotaForPlan(org.plan) } });
  })
);

router.put(
  '/orgs/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const org = await repos.organizations.findById(req.params.id);
    if (!org) throw new NotFoundError('Workspace not found.');

    const myMember = (db.members || []).find(
      (m) => m.orgId === org.id && m.userId === req.user.id && m.status !== 'removed'
    );
    const isAdmin = req.user.role === 'admin' || req.user.role === 'super_admin';
    if (!isAdmin && org.ownerId !== req.user.id && myMember?.role !== ROLES.MANAGER && myMember?.role !== ROLES.ADMIN) {
      throw new ForbiddenError('Only Workspace Managers or Admins can modify workspace settings.');
    }

    const { name, settings, plan } = req.body;
    const updates = {};
    if (name && String(name).trim()) updates.name = String(name).trim();
    if (settings && typeof settings === 'object') updates.settings = { ...(org.settings || {}), ...settings };
    if (plan && isAdmin && ['free', 'pro', 'elite', 'enterprise'].includes(plan)) updates.plan = plan;

    const updated = await repos.organizations.update(org.id, updates);
    sendSuccess(res, { organization: { ...updated, quotas: getQuotaForPlan(updated.plan) } });
  })
);

// ── Team Members & Role Assignment ────────────────────────────
router.get(
  '/orgs/:id/members',
  authenticate,
  asyncHandler(async (req, res) => {
    const org = await repos.organizations.findById(req.params.id);
    if (!org) throw new NotFoundError('Workspace not found.');

    const isAdmin = req.user.role === 'admin' || req.user.role === 'super_admin';
    const isMember = (db.members || []).some((m) => m.orgId === org.id && m.userId === req.user.id && m.status !== 'removed');
    if (!isAdmin && !isMember) throw new ForbiddenError('Not a member of this workspace.');

    const members = (db.members || [])
      .filter((m) => m.orgId === org.id && m.status !== 'removed')
      .map((m) => {
        const u = (db.users || []).find((usr) => usr.id === m.userId);
        return {
          ...m,
          user: u
            ? { id: u.id, name: u.name, email: u.email, avatar: u.avatar, role: u.role, aadhaarVerified: Boolean(u.aadhaarVerified) }
            : null,
          permissions: getWorkspacePermissions(m.role),
        };
      });

    sendSuccess(res, { members });
  })
);

router.post(
  '/orgs/:id/members',
  authenticate,
  requireVerified,
  asyncHandler(async (req, res) => {
    const org = await repos.organizations.findById(req.params.id);
    if (!org) throw new NotFoundError('Workspace not found.');

    const myMember = (db.members || []).find(
      (m) => m.orgId === org.id && m.userId === req.user.id && m.status !== 'removed'
    );
    const isAdmin = req.user.role === 'admin' || req.user.role === 'super_admin';
    if (!isAdmin && org.ownerId !== req.user.id && myMember?.role !== ROLES.MANAGER && myMember?.role !== ROLES.ADMIN) {
      throw new ForbiddenError('Only Managers or Admins can invite workspace members.');
    }

    const activeMembers = (db.members || []).filter((m) => m.orgId === org.id && m.status !== 'removed');
    const quotas = getQuotaForPlan(org.plan);
    if (activeMembers.length >= quotas.maxTeamMembers) {
      throw new QuotaExceededError(
        `Team member limit (${quotas.maxTeamMembers}) reached for ${quotas.label} plan.`
      );
    }

    const { email, role = ROLES.CUSTOMER } = req.body;
    if (!email) throw new BadRequestError('Member email is required.');
    const targetUser = await findUserByEmail(email);
    if (!targetUser) {
      throw new NotFoundError('No registered GoArts account found with that email.');
    }

    assertAssignableRole(role, isAdmin);

    const existing = activeMembers.find((m) => m.userId === targetUser.id);
    if (existing) {
      const updated = await repos.members.update(existing.id, { role, status: 'active' });
      return sendSuccess(res, { member: updated });
    }

    const member = await repos.members.create({
      orgId: org.id,
      userId: targetUser.id,
      role,
      status: 'active',
      invitedBy: req.user.id,
      joinedAt: now(),
    });

    await repos.notifications.create({
      userId: targetUser.id,
      type: 'workspace_invite',
      title: `Added to ${org.name}`,
      message: `${req.user.name} added you as ${role.toUpperCase()} in workspace "${org.name}".`,
      isRead: false,
    });

    sendCreated(res, { member });
  })
);

router.put(
  '/orgs/:id/members/:memberId',
  authenticate,
  asyncHandler(async (req, res) => {
    const org = await repos.organizations.findById(req.params.id);
    if (!org) throw new NotFoundError('Workspace not found.');

    const myMember = (db.members || []).find(
      (m) => m.orgId === org.id && m.userId === req.user.id && m.status !== 'removed'
    );
    const isAdmin = req.user.role === 'admin' || req.user.role === 'super_admin';
    if (!isAdmin && org.ownerId !== req.user.id && myMember?.role !== ROLES.MANAGER && myMember?.role !== ROLES.ADMIN) {
      throw new ForbiddenError('Insufficient permissions to update member.');
    }

    const member = await repos.members.findById(req.params.memberId);
    if (!member || member.orgId !== org.id) throw new NotFoundError('Member not found.');
    if (member.userId === org.ownerId && req.body.status === 'removed') {
      throw new BadRequestError('Workspace owner cannot be removed.');
    }

    const { role, status } = req.body;
    const updates = {};
    if (role) {
      assertAssignableRole(role, isAdmin);
      updates.role = role;
    }
    if (status && ['active', 'suspended', 'removed'].includes(status)) updates.status = status;

    const updated = await repos.members.update(member.id, updates);
    sendSuccess(res, { member: updated });
  })
);

// ── Workspace Usage & Quotas ──────────────────────────────────
router.get(
  '/orgs/:id/usage',
  authenticate,
  asyncHandler(async (req, res) => {
    const org = await repos.organizations.findById(req.params.id);
    if (!org) throw new NotFoundError('Workspace not found.');

    const quotas = getQuotaForPlan(org.plan);
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);

    const aiExecutionsThisMonth = (db.aiExecutions || []).filter(
      (e) => (e.orgId === org.id || e.userId === req.user.id) && new Date(e.createdAt) >= monthStart
    ).length;

    const docs = (db.documents || []).filter((d) => d.orgId === org.id || d.uploadedBy === req.user.id);
    const storageBytes = docs.reduce((sum, d) => sum + (Number(d.sizeBytes) || 0), 0);
    const membersCount = (db.members || []).filter((m) => m.orgId === org.id && m.status !== 'removed').length;
    const webhooksCount = (db.webhooks || []).filter((w) => w.orgId === org.id && w.isActive).length;
    const apiKeysCount = (db.apiKeys || []).filter((k) => k.orgId === org.id && !k.revokedAt).length;

    sendSuccess(res, {
      plan: org.plan,
      quotas,
      usage: {
        aiExecutionsThisMonth,
        teamMembers: membersCount,
        storageMb: Number((storageBytes / (1024 * 1024)).toFixed(2)),
        webhooks: webhooksCount,
        apiKeys: apiKeysCount,
      },
    });
  })
);

// ── RBAC Permissions Introspection ────────────────────────────
router.get(
  '/rbac/me',
  authenticate,
  asyncHandler(async (req, res) => {
    sendSuccess(res, {
      userId: req.user.id,
      globalRole: req.user.role,
      workspaceId: req.workspaceId,
      workspaceRole: req.workspaceRole,
      permissions: req.permissions,
    });
  })
);

// ── User Session Management & Activity Tracking ───────────────
router.get(
  '/sessions',
  authenticate,
  asyncHandler(async (req, res) => {
    const sessions = (db.sessions || [])
      .filter((s) => s.userId === req.user.id)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map((s) => ({
        ...s,
        isCurrent: s.id === req.sessionId,
      }));
    sendSuccess(res, { sessions });
  })
);

router.delete(
  '/sessions/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const session = await repos.sessions.findById(req.params.id);
    if (!session || (session.userId !== req.user.id && req.user.role !== 'admin')) {
      throw new NotFoundError('Session not found.');
    }
    const updated = await repos.sessions.update(session.id, { revokedAt: now(), revokedBy: req.user.id });
    sendSuccess(res, { session: updated });
  })
);

router.post(
  '/sessions/revoke-all',
  authenticate,
  asyncHandler(async (req, res) => {
    const userSessions = (db.sessions || []).filter((s) => s.userId === req.user.id && !s.revokedAt);
    for (const s of userSessions) {
      if (s.id !== req.sessionId) {
        await repos.sessions.update(s.id, { revokedAt: now(), revokedBy: req.user.id });
      }
    }
    sendSuccess(res, { revokedCount: Math.max(0, userSessions.length - (req.sessionId ? 1 : 0)) });
  })
);

export default router;
