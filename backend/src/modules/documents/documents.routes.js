// GoArts AI - Enterprise Document & File Management System (DMS)
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import multer from 'multer';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { PERMISSIONS } from '../../config/permissions.js';
import { asyncHandler, sendSuccess, sendCreated } from '../../core/response.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../core/errors.js';
import { repos } from '../../core/repository.js';
import { db, newId, now } from '../../db/inMemoryDb.js';
import env from '../../config/env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirnameSafe(__filename);

function dirnameSafe(p) {
  return path.dirname(p);
}

const VAULT_DIR = path.resolve(__dirname, '../../../uploads/vault');
if (!fs.existsSync(VAULT_DIR)) {
  fs.mkdirSync(VAULT_DIR, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, VAULT_DIR),
  filename: (_req, file, cb) => {
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${Date.now()}_${newId().slice(0, 8)}_${safeName}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: env.storage.maxFileSizeBytes },
});

const router = express.Router();

const FOLDERS = ['Contracts', 'Technical Riders', 'KYC Dossiers', 'Invoices', 'Promotional Media', 'General'];

function canAccessDocument(doc, user, workspaceId) {
  if (!doc || !user) return false;
  if (user.role === 'admin' || user.role === 'super_admin') return true;
  if (doc.uploadedBy === user.id) return true;
  if (workspaceId && doc.orgId === workspaceId) return true;
  // Check explicit sharing ACL
  const hasShare = (db.shares || []).some(
    (s) =>
      s.resourceType === 'document' &&
      s.resourceId === doc.id &&
      !s.revokedAt &&
      (!s.expiresAt || new Date(s.expiresAt) > new Date()) &&
      (s.granteeUserId === user.id || s.granteeEmail === user.email)
  );
  return hasShare;
}

// List Documents with Folder, Search & Pagination
router.get(
  '/',
  authenticate,
  asyncHandler(async (req, res) => {
    const { folder, q, entityType, entityId, page = 1, limit = 25 } = req.query;
    let docs = (db.documents || []).filter((d) => !d.isDeleted && canAccessDocument(d, req.user, req.workspaceId));

    if (folder && folder !== 'All') docs = docs.filter((d) => d.folder === folder);
    if (entityType) docs = docs.filter((d) => d.entityType === entityType);
    if (entityId) docs = docs.filter((d) => d.entityId === entityId);
    if (q) {
      const needle = String(q).toLowerCase();
      docs = docs.filter(
        (d) =>
          (d.title || '').toLowerCase().includes(needle) ||
          (d.originalName || '').toLowerCase().includes(needle) ||
          (d.tags || []).some((t) => t.toLowerCase().includes(needle))
      );
    }

    docs.sort((a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt));
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 25));
    const total = docs.length;
    const paged = docs.slice((safePage - 1) * safeLimit, safePage * safeLimit);

    sendSuccess(res, {
      documents: paged,
      folders: FOLDERS,
      pagination: { total, page: safePage, limit: safeLimit, pages: Math.max(1, Math.ceil(total / safeLimit)) },
    });
  })
);

// Upload New Document or New Version (supports multipart file OR JSON text/blueprint snapshot)
router.post(
  '/upload',
  authenticate,
  requirePermission(PERMISSIONS.DOCS_WRITE),
  upload.single('file'),
  asyncHandler(async (req, res) => {
    const {
      documentId = null,
      title,
      folder = 'General',
      entityType = null,
      entityId = null,
      tags = '',
      contentText = null,
    } = req.body;

    let fileMeta = null;
    if (req.file) {
      fileMeta = {
        originalName: req.file.originalname,
        storageKey: req.file.filename,
        mimeType: req.file.mimetype,
        sizeBytes: req.file.size,
      };
    } else if (contentText !== null) {
      const safeFileName = `${(title || 'document').replace(/[^a-zA-Z0-9._-]/g, '_')}.txt`;
      const storageKey = `${Date.now()}_${newId().slice(0, 8)}_${safeFileName}`;
      fs.writeFileSync(path.join(VAULT_DIR, storageKey), String(contentText), 'utf8');
      fileMeta = {
        originalName: safeFileName,
        storageKey,
        mimeType: 'text/plain',
        sizeBytes: Buffer.byteLength(String(contentText), 'utf8'),
      };
    } else {
      throw new BadRequestError('Either a multipart file or contentText payload is required.');
    }

    const parsedTags = Array.isArray(tags)
      ? tags
      : String(tags || '')
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean);

    // Versioning: append new version if documentId supplied
    if (documentId) {
      const existing = await repos.documents.findById(documentId);
      if (!existing) throw new NotFoundError('Target document for new version not found.');
      if (!canAccessDocument(existing, req.user, req.workspaceId)) {
        throw new ForbiddenError('No permission to upload a new version of this document.');
      }

      const nextVersion = (existing.currentVersion || 1) + 1;
      const ver = await repos.documentVersions.create({
        documentId: existing.id,
        version: nextVersion,
        ...fileMeta,
        uploadedBy: req.user.id,
        uploadedByName: req.user.name,
        changeNote: req.body.changeNote || `Uploaded version v${nextVersion}`,
      });

      const updated = await repos.documents.update(existing.id, {
        currentVersion: nextVersion,
        ...fileMeta,
        updatedBy: req.user.id,
      });

      return sendCreated(res, { document: updated, version: ver });
    }

    const doc = await repos.documents.create({
      orgId: req.workspaceId || null,
      title: title || fileMeta.originalName,
      folder: FOLDERS.includes(folder) ? folder : 'General',
      entityType,
      entityId,
      tags: parsedTags,
      currentVersion: 1,
      ...fileMeta,
      uploadedBy: req.user.id,
      uploadedByName: req.user.name,
      isDeleted: false,
    });

    await repos.documentVersions.create({
      documentId: doc.id,
      version: 1,
      ...fileMeta,
      uploadedBy: req.user.id,
      uploadedByName: req.user.name,
      changeNote: 'Initial upload v1',
    });

    await repos.auditLogs.create({
      adminId: req.user.id,
      action: 'document_uploaded',
      targetType: 'document',
      targetId: doc.id,
      details: { title: doc.title, folder: doc.folder, sizeBytes: doc.sizeBytes },
    });

    sendCreated(res, { document: doc });
  })
);

// Get Document Details + Version History
router.get(
  '/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const doc = await repos.documents.findById(req.params.id);
    if (!doc || doc.isDeleted) throw new NotFoundError('Document not found.');
    if (!canAccessDocument(doc, req.user, req.workspaceId)) {
      throw new ForbiddenError('Access denied to this document.');
    }

    const versions = (db.documentVersions || [])
      .filter((v) => v.documentId === doc.id)
      .sort((a, b) => b.version - a.version);

    sendSuccess(res, { document: doc, versions });
  })
);

// Secure Download / Inline Preview
router.get(
  '/:id/download',
  authenticate,
  asyncHandler(async (req, res) => {
    const doc = await repos.documents.findById(req.params.id);
    if (!doc || doc.isDeleted) throw new NotFoundError('Document not found.');
    if (!canAccessDocument(doc, req.user, req.workspaceId)) {
      throw new ForbiddenError('Access denied to download this document.');
    }

    let storageKey = doc.storageKey;
    let fileName = doc.originalName;
    let mimeType = doc.mimeType || 'application/octet-stream';

    if (req.query.version) {
      const ver = (db.documentVersions || []).find(
        (v) => v.documentId === doc.id && v.version === Number(req.query.version)
      );
      if (ver) {
        storageKey = ver.storageKey;
        fileName = ver.originalName;
        mimeType = ver.mimeType || mimeType;
      }
    }

    const fullPath = path.join(VAULT_DIR, path.basename(storageKey || ''));
    if (!storageKey || !fs.existsSync(fullPath)) {
      throw new NotFoundError('Stored file payload not found on server.');
    }

    const inline = req.query.preview === 'true';
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename="${fileName}"`);
    fs.createReadStream(fullPath).pipe(res);
  })
);

// Soft Delete Document
router.delete(
  '/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const doc = await repos.documents.findById(req.params.id);
    if (!doc || doc.isDeleted) throw new NotFoundError('Document not found.');
    if (doc.uploadedBy !== req.user.id && req.user.role !== 'admin' && req.workspaceRole !== 'manager') {
      throw new ForbiddenError('Only uploader, Workspace Manager, or Admin can delete documents.');
    }
    await repos.documents.update(doc.id, { isDeleted: true, deletedAt: now(), deletedBy: req.user.id });
    sendSuccess(res, { deletedId: doc.id });
  })
);

export default router;
