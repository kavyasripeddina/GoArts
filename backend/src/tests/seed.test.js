// GoArts AI - Admin login setup tests. Runs the real seed script against a scratch database.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { MongoClient } from 'mongodb';

const DB_NAME = 'goarts_seed_test';
const SEED = fileURLToPath(new URL('../seed/seedData.js', import.meta.url));
const EMAIL = 'owner@goartstest.ai';
const FIRST = 'First_Choice#2027$';
const SECOND = 'Second_Choice#2027$';

let client;
let users;

const seed = (vars = {}, args = []) => {
  const run = spawnSync(process.execPath, [SEED, ...args], {
    encoding: 'utf8',
    env: {
      ...process.env,
      NODE_ENV: 'production',
      MONGODB_URI: process.env.MONGODB_URI_TEST,
      DB_NAME,
      ADMIN_EMAIL: EMAIL,
      ADMIN_PASSWORD: '',
      DEMO_PASSWORD: '',
      ...vars,
    },
  });
  return { code: run.status, out: run.stdout + run.stderr };
};
const admin = () => users.findOne({ email: EMAIL });

before(async () => {
  assert.ok(process.env.MONGODB_URI_TEST, 'MONGODB_URI_TEST is required.');
  client = await new MongoClient(process.env.MONGODB_URI_TEST).connect();
  await client.db(DB_NAME).dropDatabase();
  users = client.db(DB_NAME).collection('users');
});

after(async () => {
  await client.db(DB_NAME).dropDatabase();
  await client.close();
});

test('production refuses a missing or weak password and writes nothing', async () => {
  for (const ADMIN_PASSWORD of ['', 'weak']) {
    const run = seed({ ADMIN_PASSWORD });
    assert.equal(run.code, 1, run.out);
    assert.match(run.out, /ADMIN_PASSWORD/);
  }
  assert.equal(await users.countDocuments(), 0);
});

test('production creates only the admin, with the configured password', async () => {
  const run = seed({ ADMIN_PASSWORD: FIRST });
  assert.equal(run.code, 0, run.out);
  assert.ok(!run.out.includes(FIRST), 'the password must not be logged');
  assert.equal(await users.countDocuments(), 1);
  const user = await admin();
  assert.equal(user.role, 'admin');
  assert.ok(await bcrypt.compare(FIRST, user.password));
});

test('a later run keeps the password; --reset-password applies the configured one', async () => {
  assert.equal(seed({ ADMIN_PASSWORD: SECOND }).code, 0);
  assert.ok(await bcrypt.compare(FIRST, (await admin()).password));

  const run = seed({ ADMIN_PASSWORD: SECOND }, ['--reset-password']);
  assert.equal(run.code, 0, run.out);
  assert.ok(await bcrypt.compare(SECOND, (await admin()).password));
  assert.equal(await users.countDocuments(), 1);
});

test('development seeds demo data with the configured passwords', async () => {
  await client.db(DB_NAME).dropDatabase();
  const run = seed({ NODE_ENV: 'development', ADMIN_PASSWORD: FIRST, DEMO_PASSWORD: SECOND });
  assert.equal(run.code, 0, run.out);
  assert.ok(await bcrypt.compare(FIRST, (await admin()).password));
  for (const email of ['priya@example.com', 'arjun@example.com']) {
    assert.ok(await bcrypt.compare(SECOND, (await users.findOne({ email })).password));
  }
});

test('development without passwords prints random ones that work', async () => {
  await client.db(DB_NAME).dropDatabase();
  const run = seed({ NODE_ENV: 'development' });
  assert.equal(run.code, 0, run.out);
  const printed = run.out.match(/Development admin login: \S+ \/ (\S+)/)[1];
  assert.ok(await bcrypt.compare(printed, (await admin()).password));
});
