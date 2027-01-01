// GoArts AI - Enterprise Authentication, Session & RBAC Middleware
import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import { getPermissionsForRole, getWorkspacePermissions } from '../config/permissions.js';
import { ID_NEEDED, accountIdStatus } from '../core/verification.js';
import { findUserById, findUserByEmail, db } from '../db/inMemoryDb.js';

export const authenticate = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required.' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, env.jwt.secret);

    if (decoded.jti) {
      const session = (db.sessions || []).find((s) => s.id === decoded.jti);
      if (session && session.revokedAt) {
        return res.status(401).json({ error: 'Session has been revoked. Please sign in again.' });
      }
    }

    let user = await findUserById(decoded.id);
    if (!user && decoded.email) {
      user = await findUserByEmail(decoded.email);
    }
    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'User account not found or deactivated.' });
    }

    const requestedWorkspaceId = req.headers['x-workspace-id'] || decoded.orgId || user.defaultOrgId || null;
    let workspaceRole = user.role;
    if (requestedWorkspaceId) {
      const membership = (db.members || []).find(
        (m) => m.orgId === requestedWorkspaceId && m.userId === user.id && m.status !== 'removed'
      );
      if (membership?.role) {
        workspaceRole = membership.role;
      }
    }

    // Authoritative user & enterprise RBAC context
    req.user = user;
    req.sessionId = decoded.jti || null;
    req.workspaceId = requestedWorkspaceId;
    req.workspaceRole = workspaceRole;
    req.permissions = Array.from(
      new Set([...getPermissionsForRole(user.role), ...getWorkspacePermissions(workspaceRole)])
    );
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token.' });
  }
};

export const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'Authentication required.' });
  if (!roles.includes(req.user.role)) {
    return res.status(403).json({ error: 'Access denied. Insufficient permissions.' });
  }
  next();
};

/**
 * Anyone may look around, but using a feature needs an account with an approved ID. Goes after authenticate.
 * Not for signing up, the profile, the ID check itself, support, or bookings that already exist.
 */
export const requireVerified = (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'Authentication required.' });
  const idStatus = accountIdStatus(req.user);
  if (idStatus === 'verified') return next();
  return res.status(403).json({ error: ID_NEEDED[idStatus], code: 'ID_VERIFICATION_REQUIRED', idStatus });
};

export const requirePermission = (...requiredPerms) => (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'Authentication required.' });
  const ok = requiredPerms.every((p) => req.permissions.includes(p));
  if (!ok) {
    return res.status(403).json({
      error: 'Access denied. Missing required enterprise permission.',
      requiredPermissions: requiredPerms,
    });
  }
  next();
};

export const requireAdmin = requireRole('admin', 'super_admin');
export const requireManager = requireRole('manager', 'admin', 'super_admin');
export const requireArtist = requireRole('artist', 'admin', 'super_admin');
export const requireCustomer = requireRole('customer', 'admin', 'super_admin');
