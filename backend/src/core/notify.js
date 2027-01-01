import { db, newId, now, saveItem } from '../db/inMemoryDb.js';

export async function notify(userId, type, message) {
  if (!userId) return;
  await saveItem('notifications', { id: newId(), userId, type, message, isRead: false, createdAt: now() });
}

export async function notifyAdmins(type, message) {
  for (const admin of (db.users || []).filter((u) => u.role === 'admin' || u.role === 'super_admin')) {
    await notify(admin.id, type, message);
  }
}

export const inr = (amount) => `₹${Number(amount || 0).toLocaleString('en-IN')}`;
