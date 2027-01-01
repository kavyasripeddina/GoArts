// GoArts AI - Enterprise Share & Collaboration Engine (ACLs, Expiring Links, Comments)
import express from 'express';
import crypto from 'node:crypto';
import { authenticate, requireVerified } from '../../middleware/auth.js';
import { asyncHandler, sendSuccess, sendCreated } from '../../core/response.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../core/errors.js';
import { repos } from '../../core/repository.js';
import { hasPermission, PERMISSIONS } from '../../config/permissions.js';
import { canShare, canView, findShareable, isShareableType } from '../../core/shareAccess.js';
import { db, findUserByEmail, findUserById, newId, now } from '../../db/inMemoryDb.js';
import { dispatchEnterpriseNotification } from '../notifications/notifications.routes.js';

const router = express.Router();

const ALLOWED_ROLES = ['viewer', 'editor', 'admin'];

function hashShareToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

// Create Direct User Share or Secure Shareable Link
router.post(
  '/',
  authenticate,
  requireVerified,
  asyncHandler(async (req, res) => {
    const {
      resourceType,
      resourceId,
      resourceTitle = 'Shared Resource',
      granteeEmail = null,
      granteeTeam = null,
      permission = 'viewer',
      createPublicLink = false,
      expiresInHours = 168,
    } = req.body;

    if (!resourceType || !resourceId) {
      throw new BadRequestError('resourceType and resourceId are required.');
    }
    if (!ALLOWED_ROLES.includes(permission)) {
      throw new BadRequestError(`Permission must be one of: ${ALLOWED_ROLES.join(', ')}`);
    }

    if (!isShareableType(resourceType)) throw new BadRequestError('This type of record cannot be shared.');
    // Without this, anyone could publish a record they cannot open themselves.
    const record = await findShareable(resourceType, resourceId);
    if (!record) throw new NotFoundError('The record to share was not found.');
    const mayShare =
      canShare(resourceType, record, req.user) &&
      (resourceType !== 'document' || hasPermission(req.user.role, PERMISSIONS.DOCS_SHARE));
    if (!mayShare) throw new ForbiddenError('You do not have permission to share this.');

    let granteeUser = null;
    if (granteeEmail) {
      granteeUser = await findUserByEmail(granteeEmail);
      if (!granteeUser) {
        throw new NotFoundError(`No GoArts user found with email ${granteeEmail}.`);
      }
    }

    let rawToken = null;
    let tokenHash = null;
    if (createPublicLink) {
      rawToken = crypto.randomBytes(24).toString('hex');
      tokenHash = hashShareToken(rawToken);
    }

    const expiresAt = expiresInHours
      ? new Date(Date.now() + Number(expiresInHours) * 3600 * 1000).toISOString()
      : null;

    const share = await repos.shares.create({
      id: newId(),
      orgId: req.workspaceId || null,
      resourceType,
      resourceId,
      resourceTitle,
      sharedByUserId: req.user.id,
      sharedByName: req.user.name,
      granteeUserId: granteeUser?.id || null,
      granteeEmail: granteeUser?.email || granteeEmail || null,
      granteeTeam: granteeTeam || null,
      permission,
      isLink: Boolean(createPublicLink),
      tokenHash,
      expiresAt,
      revokedAt: null,
    });

    await repos.auditLogs.create({
      adminId: req.user.id,
      action: 'resource_shared',
      targetType: resourceType,
      targetId: resourceId,
      details: { shareId: share.id, permission, isLink: share.isLink, granteeEmail: share.granteeEmail },
    });

    if (granteeUser) {
      await dispatchEnterpriseNotification({
        userId: granteeUser.id,
        type: 'resource_shared',
        title: `${req.user.name} shared "${resourceTitle}" with you`,
        message: `Access level: ${permission.toUpperCase()} (${resourceType}).`,
        entityType: resourceType,
        entityId: resourceId,
        sendEmail: true,
      });
    }

    sendCreated(res, {
      share: {
        ...share,
        ...(rawToken ? { shareUrl: `/shared/${rawToken}`, rawToken } : {}),
      },
    });
  })
);

// Shared By Me
router.get(
  '/by-me',
  authenticate,
  asyncHandler(async (req, res) => {
    const shares = (db.shares || [])
      .filter((s) => s.sharedByUserId === req.user.id)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    sendSuccess(res, { shares });
  })
);

// Shared With Me
router.get(
  '/with-me',
  authenticate,
  asyncHandler(async (req, res) => {
    const current = new Date();
    const shares = (db.shares || [])
      .filter(
        (s) =>
          !s.revokedAt &&
          (!s.expiresAt || new Date(s.expiresAt) > current) &&
          (s.granteeUserId === req.user.id || s.granteeEmail === req.user.email)
      )
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    sendSuccess(res, { shares });
  })
);

// Public / Tokenized Share Link Resolution (Validates Expiration & Revocation)
router.get(
  '/link/:token',
  asyncHandler(async (req, res) => {
    const tokenHash = hashShareToken(req.params.token);
    const share = (db.shares || []).find((s) => s.tokenHash === tokenHash && s.isLink);
    if (!share) throw new NotFoundError('Shared link does not exist.');
    if (share.revokedAt) throw new ForbiddenError('This shareable link has been revoked by the owner.');
    if (share.expiresAt && new Date(share.expiresAt) <= new Date()) {
      throw new ForbiddenError('This shareable link has expired.');
    }

    const record = await findShareable(share.resourceType, share.resourceId);
    if (!record) throw new NotFoundError('This shared item is no longer available.');
    // A link counts only while the person who made it has access themselves.
    const sharer = await findUserById(share.sharedByUserId);
    if (!canShare(share.resourceType, record, sharer)) {
      throw new ForbiddenError('This shareable link is no longer valid.');
    }
    // Never reveal where a document's file is stored.
    const { storageKey: _storageKey, _id, ...resource } = record;

    const comments = (db.comments || []).filter(
      (c) => c.resourceType === share.resourceType && c.resourceId === share.resourceId
    );

    sendSuccess(res, { share, resource, comments });
  })
);

// Revoke Share or Update Permission
router.put(
  '/:id/revoke',
  authenticate,
  asyncHandler(async (req, res) => {
    const share = await repos.shares.findById(req.params.id);
    if (!share) throw new NotFoundError('Share record not found.');
    if (share.sharedByUserId !== req.user.id && req.user.role !== 'admin') {
      throw new ForbiddenError('Only the share creator or Admin can revoke access.');
    }
    const updated = await repos.shares.update(share.id, { revokedAt: now(), revokedBy: req.user.id });

    await repos.auditLogs.create({
      adminId: req.user.id,
      action: 'share_revoked',
      targetType: share.resourceType,
      targetId: share.resourceId,
      details: { shareId: share.id },
    });

    sendSuccess(res, { share: updated });
  })
);

// Only people who can open a record may read or post its comments.
async function requireCommentAccess(req) {
  const { resourceType, resourceId } = req.params;
  const record = await findShareable(resourceType, resourceId);
  if (!record) throw new NotFoundError('The record was not found.');
  if (!canView(resourceType, record, req.user)) throw new ForbiddenError('You do not have access to these comments.');
}

// Threaded Comments on Shared Resources
router.get(
  '/comments/:resourceType/:resourceId',
  authenticate,
  asyncHandler(async (req, res) => {
    await requireCommentAccess(req);
    const { resourceType, resourceId } = req.params;
    const comments = (db.comments || [])
      .filter((c) => c.resourceType === resourceType && c.resourceId === resourceId)
      .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    sendSuccess(res, { comments });
  })
);

router.post(
  '/comments/:resourceType/:resourceId',
  authenticate,
  requireVerified,
  asyncHandler(async (req, res) => {
    await requireCommentAccess(req);
    const { resourceType, resourceId } = req.params;
    const { body, parentCommentId = null } = req.body;
    if (!body || !String(body).trim()) throw new BadRequestError('Comment text is required.');

    const comment = await repos.comments.create({
      resourceType,
      resourceId,
      parentCommentId,
      authorId: req.user.id,
      authorName: req.user.name,
      authorRole: req.user.role,
      body: String(body).trim(),
    });

    sendCreated(res, { comment });
  })
);

export default router;
