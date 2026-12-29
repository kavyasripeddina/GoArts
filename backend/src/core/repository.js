// GoArts AI - Base Repository (Native MongoDB Queries + In-Memory Sync Compatibility)
import { getMongoDb, isMongoConnected } from '../db/mongo.js';
import { db, newId, now, saveItem, updateById, deleteById } from '../db/inMemoryDb.js';

function matchesFilter(doc, filter = {}) {
  for (const [key, val] of Object.entries(filter)) {
    if (val === undefined) continue;
    if (key === '$or' && Array.isArray(val)) {
      if (!val.some((sub) => matchesFilter(doc, sub))) return false;
      continue;
    }
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      if ('$in' in val && Array.isArray(val.$in)) {
        if (!val.$in.includes(doc[key])) return false;
      } else if ('$ne' in val) {
        if (doc[key] === val.$ne) return false;
      } else if ('$regex' in val) {
        const rx = new RegExp(val.$regex, val.$options || '');
        if (!rx.test(String(doc[key] || ''))) return false;
      }
      continue;
    }
    if (doc[key] !== val) return false;
  }
  return true;
}

export class BaseRepository {
  constructor(collectionName) {
    this.collectionName = collectionName;
  }

  get collection() {
    const mongo = getMongoDb();
    return mongo ? mongo.collection(this.collectionName) : null;
  }

  async findById(id) {
    if (!id) return null;
    if (isMongoConnected() && this.collection) {
      const doc = await this.collection.findOne({ $or: [{ _id: id }, { id }] });
      if (doc) return { ...doc, id: doc.id || String(doc._id) };
    }
    return (db[this.collectionName] || []).find((d) => d.id === id) || null;
  }

  async findOne(filter = {}) {
    if (isMongoConnected() && this.collection) {
      const doc = await this.collection.findOne(filter);
      if (doc) return { ...doc, id: doc.id || String(doc._id) };
    }
    return (db[this.collectionName] || []).find((d) => matchesFilter(d, filter)) || null;
  }

  async findMany(filter = {}, { sort = { createdAt: -1 }, page = 1, limit = 20 } = {}) {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(200, Math.max(1, Number(limit) || 20));
    const skip = (safePage - 1) * safeLimit;

    if (isMongoConnected() && this.collection) {
      const [items, total] = await Promise.all([
        this.collection.find(filter).sort(sort).skip(skip).limit(safeLimit).toArray(),
        this.collection.countDocuments(filter),
      ]);
      return {
        items: items.map((d) => ({ ...d, id: d.id || String(d._id) })),
        pagination: {
          total,
          page: safePage,
          limit: safeLimit,
          pages: Math.max(1, Math.ceil(total / safeLimit)),
        },
      };
    }

    const filtered = (db[this.collectionName] || []).filter((d) => matchesFilter(d, filter));
    const sortEntries = Object.entries(sort);
    if (sortEntries.length > 0) {
      const [field, dir] = sortEntries[0];
      filtered.sort((a, b) => {
        const av = a[field] ?? '';
        const bv = b[field] ?? '';
        if (av < bv) return dir >= 0 ? -1 : 1;
        if (av > bv) return dir >= 0 ? 1 : -1;
        return 0;
      });
    }
    const total = filtered.length;
    return {
      items: filtered.slice(skip, skip + safeLimit),
      pagination: {
        total,
        page: safePage,
        limit: safeLimit,
        pages: Math.max(1, Math.ceil(total / safeLimit)),
      },
    };
  }

  async count(filter = {}) {
    if (isMongoConnected() && this.collection) {
      return this.collection.countDocuments(filter);
    }
    return (db[this.collectionName] || []).filter((d) => matchesFilter(d, filter)).length;
  }

  async create(payload) {
    const doc = {
      id: payload.id || newId(),
      ...payload,
      createdAt: payload.createdAt || now(),
      updatedAt: payload.updatedAt || now(),
    };
    await saveItem(this.collectionName, doc);
    return doc;
  }

  async update(id, updates) {
    return updateById(this.collectionName, id, updates);
  }

  async delete(id) {
    return deleteById(this.collectionName, id);
  }
}

export const repos = {
  users: new BaseRepository('users'),
  artists: new BaseRepository('artists'),
  bookings: new BaseRepository('bookings'),
  organizations: new BaseRepository('organizations'),
  members: new BaseRepository('members'),
  sessions: new BaseRepository('sessions'),
  workflows: new BaseRepository('workflows'),
  workflowTasks: new BaseRepository('workflowTasks'),
  aiExecutions: new BaseRepository('aiExecutions'),
  aiApprovals: new BaseRepository('aiApprovals'),
  documents: new BaseRepository('documents'),
  documentVersions: new BaseRepository('documentVersions'),
  shares: new BaseRepository('shares'),
  comments: new BaseRepository('comments'),
  webhooks: new BaseRepository('webhooks'),
  webhookDeliveries: new BaseRepository('webhookDeliveries'),
  apiKeys: new BaseRepository('apiKeys'),
  systemSettings: new BaseRepository('systemSettings'),
  notificationPreferences: new BaseRepository('notificationPreferences'),
  auditLogs: new BaseRepository('auditLogs'),
  notifications: new BaseRepository('notifications'),
};
