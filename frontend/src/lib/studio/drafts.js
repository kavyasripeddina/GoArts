// Keeps the poster or reel someone is working on, photos included, in this browser only
const open = () => new Promise((resolve, reject) => {
  const req = indexedDB.open('goarts-studio', 1);
  req.onupgradeneeded = () => req.result.createObjectStore('drafts');
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});
async function run(mode, action) {
  const base = await open();
  try {
    return await new Promise((resolve, reject) => {
      const req = action(base.transaction('drafts', mode).objectStore('drafts'));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    base.close();
  }
}
// Private windows and full disks refuse storage. The makers work without it.
export const loadDraft = (key) => run('readonly', (s) => s.get(key)).catch(() => null);
export const saveDraft = (key, value) => run('readwrite', (s) => s.put(value, key)).then(() => true, () => false);
export const clearDraft = (key) => run('readwrite', (s) => s.delete(key)).catch(() => null);
