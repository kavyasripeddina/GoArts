// GoArts AI - The UPI ID and bank account members may pay into, entered by an admin.
// Nothing is shown and no transfer is accepted until an admin has saved them.
import { db, now, saveItem } from '../db/inMemoryDb.js';

const DOC_ID = 'transfer_details';
const clean = (value) => (typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '');

export function getTransferDetails() {
  const doc = (db.systemSettings || []).find((s) => s.id === DOC_ID);
  if (!doc) return null;
  const { upiId, accountName, accountNumber, ifsc } = doc;
  return upiId || accountNumber ? { upiId, accountName, accountNumber, ifsc } : null;
}

/** Ways to transfer that are set up now: 'UPI', 'NetBanking', both or none. */
export function transferMethods() {
  const details = getTransferDetails();
  return [details?.upiId && 'UPI', details?.accountNumber && 'NetBanking'].filter(Boolean);
}

/** Returns { error } or { details }. All fields empty turns transfers off. */
export function parseTransferDetails(body) {
  const details = {
    upiId: clean(body.upiId),
    accountName: clean(body.accountName).slice(0, 120),
    accountNumber: clean(body.accountNumber).replace(/\s/g, ''),
    ifsc: clean(body.ifsc).toUpperCase(),
  };
  if (details.upiId && !/^[\w.-]{2,}@[a-z][a-z0-9]+$/i.test(details.upiId)) {
    return { error: 'Enter a valid UPI ID, such as name@bank.' };
  }
  if (details.accountNumber || details.ifsc) {
    if (!/^\d{9,18}$/.test(details.accountNumber)) return { error: 'Enter a valid bank account number, 9 to 18 digits.' };
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(details.ifsc)) return { error: 'Enter a valid IFSC, such as ABCD0123456.' };
  }
  if ((details.upiId || details.accountNumber) && !details.accountName) {
    return { error: 'Enter the account holder name, so members can check who they are paying.' };
  }
  return { details };
}

export async function saveTransferDetails(details, adminId) {
  await saveItem('systemSettings', { id: DOC_ID, ...details, updatedBy: adminId, updatedAt: now() });
  return getTransferDetails();
}
