// GoArts AI - Idempotent Enterprise Database Migration Runner
import 'dotenv/config';
import { connectMongo, closeMongo, getMongoDb } from './mongo.js';
import { loadAllFromMongo, db, newId, now } from './inMemoryDb.js';
import { ensureDefaultWorkspace } from '../modules/orgs/orgs.routes.js';
import { repos } from '../core/repository.js';

async function runMigrations() {
  console.log('🚀 Starting GoArts AI Enterprise Database Migration...');
  const mongo = await connectMongo();
  if (!mongo) {
    throw new Error('Cannot run migrations: MongoDB connection failed.');
  }

  await loadAllFromMongo();

  // 1. Ensure global system settings document exists
  const existingSettings = await repos.systemSettings.findById('global_system_settings');
  if (!existingSettings) {
    await repos.systemSettings.create({
      id: 'global_system_settings',
      platformName: 'GoArts AI',
      maintenanceMode: false,
      escrowAdvancePercent: 50,
      requireAdminKycApproval: true,
      enforceMutualChatConsent: true,
      modules: {
        aiEcosystem: true,
        aiPosterCreator: true,
        aiVideoReel: true,
        aiSocialManager: true,
        workflowsEngine: true,
        documentVault: true,
        shareCollaboration: true,
        webhooksAndApi: true,
        openGigsBoard: true,
        escrowMilestones: true,
      },
      updatedBy: 'migration-runner',
    });
    console.log('✅ Created default global_system_settings document.');
  }

  // 2. Backfill default workspaces for all existing users
  let workspacesProvisioned = 0;
  for (const user of db.users || []) {
    const hasMember = (db.members || []).some((m) => m.userId === user.id && m.status !== 'removed');
    if (!hasMember) {
      await ensureDefaultWorkspace(user);
      workspacesProvisioned += 1;
    }
  }
  console.log(`✅ Workspace backfill complete (${workspacesProvisioned} users provisioned).`);

  // 3. Record migration audit entry
  const mongoDb = getMongoDb();
  await mongoDb.collection('auditLogs').insertOne({
    id: newId(),
    _id: newId(),
    adminId: 'migration-runner',
    action: 'enterprise_migration_applied',
    targetType: 'database',
    targetId: mongoDb.databaseName,
    details: { workspacesProvisioned, version: '2.0.0' },
    createdAt: now(),
  });

  console.log('🎉 Migration finished cleanly.');
  await closeMongo();
}

runMigrations().catch((err) => {
  console.error('❌ Migration failed:', err.message);
  process.exit(1);
});
