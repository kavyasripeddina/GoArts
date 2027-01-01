// GoArts AI - Global Enterprise Search & CSV/JSON Data Export
import express from 'express';
import { authenticate } from '../../middleware/auth.js';
import { asyncHandler, sendSuccess } from '../../core/response.js';
import { canReadDocument } from '../../core/documentAccess.js';
import { db } from '../../db/inMemoryDb.js';
import { isPastDate } from '../../core/gigs.js';

const router = express.Router();

// Global Cross-Entity Search (Cmd+K Palette)
router.get(
  '/',
  authenticate,
  asyncHandler(async (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const limit = Math.min(20, Number(req.query.limit) || 6);
    if (!q) {
      return sendSuccess(res, {
        results: { artists: [], bookings: [], events: [], documents: [], workflows: [], aiExecutions: [] },
      });
    }

    const isAdmin = req.user.role === 'admin' || req.user.role === 'super_admin';

    const artists = (db.artists || [])
      .filter(
        (a) =>
          (a.displayName || '').toLowerCase().includes(q) ||
          (a.category || '').toLowerCase().includes(q) ||
          (a.city || '').toLowerCase().includes(q)
      )
      .slice(0, limit)
      .map((a) => ({ id: a.id, title: a.displayName, subtitle: `${a.category} • ${a.city}`, url: `/artists/${a.id}` }));

    const myArtist = (db.artists || []).find((a) => a.userId === req.user.id);
    const bookings = (db.bookings || [])
      .filter((b) => isAdmin || b.customerId === req.user.id || (myArtist && b.artistId === myArtist.id))
      .filter(
        (b) =>
          (b.eventType || '').toLowerCase().includes(q) ||
          (b.status || '').toLowerCase().includes(q) ||
          (b.eventLocation?.city || '').toLowerCase().includes(q)
      )
      .slice(0, limit)
      .map((b) => ({
        id: b.id,
        title: `${b.eventType} (${b.status})`,
        subtitle: `${b.eventLocation?.city || 'Venue'} • ${b.eventDate || ''}`,
        url: isAdmin ? '/admin' : req.user.role === 'artist' ? '/artist/dashboard' : '/dashboard',
      }));

    const events = (db.events || [])
      .filter((e) => isAdmin || e.customerId === req.user.id || (e.status === 'open' && !isPastDate(e.eventDate)))
      .filter((e) => (e.title || '').toLowerCase().includes(q) || (e.city || '').toLowerCase().includes(q))
      .slice(0, limit)
      .map((e) => ({ id: e.id, title: e.title, subtitle: `${e.category} • ${e.city}`, url: '/events' }));

    const documents = (db.documents || [])
      .filter((d) => !d.isDeleted && canReadDocument(d, req.user, req.workspaceId))
      .filter((d) => (d.title || '').toLowerCase().includes(q) || (d.folder || '').toLowerCase().includes(q))
      .slice(0, limit)
      .map((d) => ({ id: d.id, title: d.title, subtitle: `${d.folder} • v${d.currentVersion}`, url: '/enterprise/documents' }));

    const workflows = (db.workflows || [])
      .filter((w) => isAdmin || w.createdBy === req.user.id || w.assigneeId === req.user.id)
      .filter((w) => (w.title || '').toLowerCase().includes(q) || (w.status || '').toLowerCase().includes(q))
      .slice(0, limit)
      .map((w) => ({ id: w.id, title: w.title, subtitle: `${w.category} • ${w.status}`, url: '/enterprise/workflows' }));

    const aiExecutions = (db.aiExecutions || [])
      .filter((e) => isAdmin || e.userId === req.user.id)
      .filter((e) => (e.prompt || '').toLowerCase().includes(q) || (e.agentName || '').toLowerCase().includes(q))
      .slice(0, limit)
      .map((e) => ({ id: e.id, title: e.agentName, subtitle: e.prompt.slice(0, 60), url: '/enterprise/ai-hub' }));

    sendSuccess(res, {
      results: { artists, bookings, events, documents, workflows, aiExecutions },
    });
  })
);

// CSV / JSON Data Export Endpoint
router.get(
  '/export/:entity',
  authenticate,
  asyncHandler(async (req, res) => {
    const { entity } = req.params;
    const format = req.query.format === 'json' ? 'json' : 'csv';
    const isAdmin = req.user.role === 'admin' || req.user.role === 'super_admin';

    let rows = [];
    if (entity === 'bookings') {
      const myArtist = (db.artists || []).find((a) => a.userId === req.user.id);
      rows = (db.bookings || [])
        .filter((b) => isAdmin || b.customerId === req.user.id || (myArtist && b.artistId === myArtist.id))
        .map((b) => ({
          id: b.id,
          eventType: b.eventType,
          eventDate: b.eventDate,
          city: b.eventLocation?.city || '',
          status: b.status,
          paymentStatus: b.paymentStatus || 'unpaid',
          quotedPrice: b.quotedPrice || b.budget || 0,
          paidAmount: b.paidAmount || 0,
          createdAt: b.createdAt,
        }));
    } else if (entity === 'workflows') {
      rows = (db.workflows || [])
        .filter((w) => isAdmin || w.createdBy === req.user.id || w.assigneeId === req.user.id)
        .map((w) => ({
          id: w.id,
          title: w.title,
          category: w.category,
          status: w.status,
          dueAt: w.dueAt,
          createdAt: w.createdAt,
        }));
    } else if (entity === 'audit-logs' && isAdmin) {
      rows = (db.auditLogs || []).map((l) => ({
        id: l.id,
        action: l.action,
        targetType: l.targetType,
        targetId: l.targetId,
        adminId: l.adminId,
        createdAt: l.createdAt,
      }));
    } else {
      rows = [];
    }

    if (format === 'json') {
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', `attachment; filename="goarts_${entity}_export.json"`);
      return res.send(JSON.stringify(rows, null, 2));
    }

    const headers = rows.length > 0 ? Object.keys(rows[0]) : ['id'];
    const csvLines = [
      headers.join(','),
      ...rows.map((r) =>
        headers
          .map((h) => `"${String(r[h] ?? '').replace(/"/g, '""')}"`)
          .join(',')
      ),
    ];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="goarts_${entity}_export.csv"`);
    res.send(csvLines.join('\n'));
  })
);

export default router;
