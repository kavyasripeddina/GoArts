// GoArts AI - Enterprise Document & File Management System (DMS)
import express from 'express';
import { pipeline } from 'node:stream/promises';
import multer from 'multer';
import { authenticate, requirePermission, requireVerified } from '../../middleware/auth.js';
import { PERMISSIONS } from '../../config/permissions.js';
import { asyncHandler, sendSuccess, sendCreated } from '../../core/response.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../core/errors.js';
import { repos } from '../../core/repository.js';
import { canReadDocument, canEditDocument, canDeleteDocument, uploadWorkspace } from '../../core/documentAccess.js';
import { saveVaultFile, openVaultFile } from '../../core/vaultStorage.js';
import { db, newId, now } from '../../db/inMemoryDb.js';
import env from '../../config/env.js';

// Kept in memory only until the permission checks pass, then saved by core/vaultStorage.js.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.storage.maxFileSizeBytes },
});

const storageKeyFor = (fileName) =>
  `${Date.now()}_${newId().slice(0, 8)}_${fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;

const router = express.Router();

const FOLDERS = ['Contracts', 'Technical Riders', 'KYC Dossiers', 'Invoices', 'Promotional Media', 'General'];

// Only these types may open in the browser. Anything else (HTML, SVG, ...) could run scripts
// as the signed-in viewer, so it is always sent as a plain download.
const PREVIEW_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/gif', 'image/webp', 'text/plain'];

// List Documents with Folder, Search & Pagination
router.get(
  '/',
  authenticate,
  requirePermission(PERMISSIONS.DOCS_READ),
  asyncHandler(async (req, res) => {
    const { folder, q, entityType, entityId, page = 1, limit = 25 } = req.query;
    let docs = (db.documents || []).filter((d) => !d.isDeleted && canReadDocument(d, req.user, req.workspaceId));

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
  requireVerified,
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
    let content = null;
    if (req.file) {
      content = req.file.buffer;
      fileMeta = {
        originalName: req.file.originalname,
        storageKey: storageKeyFor(req.file.originalname),
        mimeType: req.file.mimetype,
        sizeBytes: req.file.size,
      };
    } else if (contentText !== null) {
      const safeFileName = `${(title || 'document').replace(/[^a-zA-Z0-9._-]/g, '_')}.txt`;
      content = Buffer.from(String(contentText), 'utf8');
      fileMeta = {
        originalName: safeFileName,
        storageKey: storageKeyFor(safeFileName),
        mimeType: 'text/plain',
        sizeBytes: content.length,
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
      if (!existing || existing.isDeleted) {
        throw new NotFoundError('Target document for new version not found.');
      }
      if (!canEditDocument(existing, req.user)) {
        throw new ForbiddenError('No permission to upload a new version of this document.');
      }

      await saveVaultFile(fileMeta.storageKey, content);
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

    await saveVaultFile(fileMeta.storageKey, content);
    const doc = await repos.documents.create({
      orgId: uploadWorkspace(req.user, req.workspaceId),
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
  requirePermission(PERMISSIONS.DOCS_READ),
  asyncHandler(async (req, res) => {
    const doc = await repos.documents.findById(req.params.id);
    if (!doc || doc.isDeleted) throw new NotFoundError('Document not found.');
    if (!canReadDocument(doc, req.user, req.workspaceId)) {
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
  requirePermission(PERMISSIONS.DOCS_READ),
  asyncHandler(async (req, res) => {
    const doc = await repos.documents.findById(req.params.id);
    if (!doc || doc.isDeleted) throw new NotFoundError('Document not found.');
    if (!canReadDocument(doc, req.user, req.workspaceId)) {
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

    const stored = await openVaultFile(storageKey);
    if (!stored) throw new NotFoundError('Stored file payload not found on server.');

    const previewable = PREVIEW_TYPES.includes(String(mimeType).split(';')[0].trim().toLowerCase());
    const inline = req.query.preview === 'true' && previewable;
    const name = String(fileName || 'document');
    const asciiName = name.replace(/[^\x20-\x7e]|["\\]/g, '_');
    res.setHeader('Content-Type', previewable ? mimeType : 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `${inline ? 'inline' : 'attachment'}; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(name.toWellFormed())}`
    );
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Length', stored.length);
    try {
      await pipeline(stored.stream, res);
    } catch (err) {
      // Once sending has begun, only cutting the connection can tell the browser it failed.
      if (!res.headersSent) throw err;
      res.destroy();
    }
  })
);

// Soft Delete Document
router.delete(
  '/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const doc = await repos.documents.findById(req.params.id);
    if (!doc || doc.isDeleted) throw new NotFoundError('Document not found.');
    if (!canDeleteDocument(doc, req.user)) {
      throw new ForbiddenError('Only uploader, Workspace Manager, or Admin can delete documents.');
    }
    await repos.documents.update(doc.id, { isDeleted: true, deletedAt: now(), deletedBy: req.user.id });
    sendSuccess(res, { deletedId: doc.id });
  })
);

export default router;
