import { db, newId, now, saveItem, updateById } from '../db/inMemoryDb.js';

/** extra.link opens the right screen when the person clicks; extra.bookingId ties it to a booking. */
export async function notify(userId, type, message, extra = {}) {
  if (!userId) return;
  await saveItem('notifications', { id: newId(), userId, type, message, ...extra, isRead: false, createdAt: now() });
}

/** One unread alert per chat: later messages refresh it instead of filling the list. */
export async function notifyChatMessage(userId, booking, message, link) {
  if (!userId) return;
  const unread = (db.notifications || []).find(
    (n) => n.userId === userId && n.type === 'new_chat_message' && n.bookingId === booking.id && !n.isRead
  );
  if (unread) await updateById('notifications', unread.id, { message, createdAt: now() });
  else await notify(userId, 'new_chat_message', message, { bookingId: booking.id, link });
}

export async function notifyAdmins(type, message, extra = {}) {
  for (const admin of (db.users || []).filter((u) => u.role === 'admin' || u.role === 'super_admin')) {
    await notify(admin.id, type, message, extra);
  }
}

export const inr = (amount) => `₹${Number(amount || 0).toLocaleString('en-IN')}`;
