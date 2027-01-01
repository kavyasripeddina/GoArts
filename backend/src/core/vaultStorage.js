// GoArts AI - Where vault files are kept: MongoDB GridFS, so they survive a redeploy
import fs from 'node:fs';
import path from 'node:path';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { GridFSBucket } from 'mongodb';
import { getMongoDb, isMongoConnected } from '../db/mongo.js';
import { AppError } from './errors.js';

const BUCKET = 'vaultFiles';
const MB = 1024 * 1024;
// A free Atlas cluster holds 0.5 GB for everything. Stopping uploads early keeps room for
// bookings and payments, which could not be saved if files filled the database.
const maxTotalBytes = () => (Number(process.env.VAULT_MAX_TOTAL_MB) || 300) * MB;

// Used only when developing without MongoDB, and to read files saved by older versions.
const LOCAL_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../uploads/vault');
const localPath = (key) => path.join(LOCAL_DIR, path.basename(key));

const bucket = () => new GridFSBucket(getMongoDb(), { bucketName: BUCKET, writeConcern: { w: 'majority' } });

async function storedBytes() {
  const [row] = await getMongoDb()
    .collection(`${BUCKET}.files`)
    .aggregate([{ $group: { _id: null, total: { $sum: '$length' } } }])
    .toArray();
  return Number(row?.total) || 0;
}

export async function saveVaultFile(key, buffer) {
  if (!isMongoConnected()) {
    fs.mkdirSync(LOCAL_DIR, { recursive: true });
    fs.writeFileSync(localPath(key), buffer);
    return;
  }
  if ((await storedBytes()) + buffer.length > maxTotalBytes()) {
    throw new AppError('The document vault is full. Please contact support.', 413, 'VAULT_FULL');
  }
  const stream = bucket().openUploadStreamWithId(key, key);
  stream.end(buffer);
  await once(stream, 'finish');
}

/** Returns { stream, length }, or null when the file is not stored anywhere. `part(length)` may ask for only { start, end } of it, both included. */
export async function openVaultFile(key, part = () => null) {
  if (!key) return null;
  if (isMongoConnected()) {
    const [file] = await bucket().find({ _id: key }).limit(1).toArray();
    if (file) {
      const length = Number(file.length);
      const range = part(length);
      // GridFS stops before `end`
      return { stream: bucket().openDownloadStream(key, range ? { start: range.start, end: range.end + 1 } : undefined), length };
    }
  }
  const full = localPath(key);
  if (!fs.existsSync(full)) return null;
  const length = fs.statSync(full).size;
  return { stream: fs.createReadStream(full, part(length) || {}), length };
}

/** Removes a stored file for good. Does nothing when it is already gone. */
export async function deleteVaultFile(key) {
  if (!key) return;
  if (isMongoConnected()) {
    const [file] = await bucket().find({ _id: key }).limit(1).toArray();
    if (file) await bucket().delete(key);
  }
  fs.rmSync(localPath(key), { force: true });
}
