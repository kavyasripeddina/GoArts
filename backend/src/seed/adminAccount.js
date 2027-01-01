// GoArts AI - Admin account setup from ADMIN_EMAIL and ADMIN_PASSWORD
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import env from '../config/env.js';
import { findDocInMongo } from '../db/mongo.js';
import { db, newId, now, saveItem, updateById } from '../db/inMemoryDb.js';

const HASH_ROUNDS = 10;

// Same rule as registration and the dashboard's password form.
const STRONG_PASSWORD = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&#_\-+=~^()[\]{}|:;,.<>]).{8,}$/;

// SHA-256 of the admin password that older versions of the README published.
const PUBLISHED_PASSWORD_SHA256 = 'cf3ed40be8f6a05395abac57d5c59d494bf830de44b110712fea2724dbc85076';

const generatePassword = () => `Dev_${crypto.randomBytes(12).toString('hex')}A1`;

/**
 * The configured admin password. Production must have one; development
 * falls back to a random password that is printed once.
 */
export function resolveAdminPassword({ required = env.isProd } = {}) {
  const { password } = env.admin;
  if (!password) {
    if (required) throw new Error('ADMIN_PASSWORD is not set. Set it in the environment and run the seed again.');
    const generated = generatePassword();
    console.log(`🔑 ADMIN_PASSWORD is not set. Development admin login: ${env.admin.email} / ${generated}`);
    return generated;
  }
  if (crypto.createHash('sha256').update(password).digest('hex') === PUBLISHED_PASSWORD_SHA256) {
    throw new Error('ADMIN_PASSWORD is the password that was published in the README. Choose a different one.');
  }
  if (!STRONG_PASSWORD.test(password)) {
    throw new Error('ADMIN_PASSWORD needs at least 8 characters with uppercase, lowercase, a number and a symbol.');
  }
  return password;
}

/** Shared password for the demo customers and artists. Demo data never exists in production. */
export function resolveDemoPassword() {
  if (env.demoPassword) return env.demoPassword;
  const generated = generatePassword();
  console.log(`🔑 DEMO_PASSWORD is not set. Password for the demo customers and artists: ${generated}`);
  return generated;
}

export const createAdminUser = (id, passwordHash) => ({
  id,
  email: env.admin.email,
  password: passwordHash,
  role: 'admin',
  name: 'GoArts Admin',
  phone: '+91-9000000000',
  isActive: true,
  isVerified: true,
  createdAt: now(),
  updatedAt: now(),
});

/**
 * Create the admin account if it is missing. An existing account keeps its
 * password unless resetPassword is set, so a restart never undoes a change
 * made in the dashboard.
 */
export async function ensureAdminAccount({ resetPassword = false } = {}) {
  const { email } = env.admin;
  const existing = db.users.find((u) => u.email === email);

  if (existing && existing.role !== 'admin') {
    throw new Error(`${email} already belongs to a ${existing.role} account. Set ADMIN_EMAIL to another address.`);
  }

  if (existing && !resetPassword) {
    console.log(`🔒 Admin account ${email} already exists. Its password was not changed.`);
  } else {
    const password = resolveAdminPassword({ required: true });
    const passwordHash = await bcrypt.hash(password, HASH_ROUNDS);
    if (existing) {
      await updateById('users', existing.id, { password: passwordHash });
    } else {
      await saveItem('users', createAdminUser(newId(), passwordHash));
    }

    // Database writes log their errors instead of throwing, so read the account back.
    const stored = await findDocInMongo('users', { email });
    if (!stored || !(await bcrypt.compare(password, stored.password))) {
      throw new Error(`The admin account ${email} could not be saved to MongoDB.`);
    }
    console.log(`✅ Admin account ${email} ${existing ? 'now uses' : 'was created with'} the password from ADMIN_PASSWORD.`);
  }

  const others = db.users.filter((u) => ['admin', 'super_admin'].includes(u.role) && u.email !== email);
  if (others.length) {
    console.warn(`⚠️ Other admin accounts exist and were not changed: ${others.map((u) => u.email).join(', ')}`);
  }
}
