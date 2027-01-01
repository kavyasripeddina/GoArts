// GoArts AI - Background jobs: plan expiry, unanswered shows and payment reconciliation
import { sweepCompletions } from './completion.js';
import { logger } from './logger.js';
import { sweepMemberships } from './memberships.js';
import { reconcileOpenOrders } from './payments.js';

const run = (name, job) => job().catch((err) => logger.error(`${name} failed`, { error: err.message }));

export function startPaymentJobs() {
  const sweep = () => run('Membership sweep', sweepMemberships);
  const shows = () => run('Show confirmation sweep', sweepCompletions);
  const reconcile = () => run('Payment reconciliation', reconcileOpenOrders);
  sweep();
  shows();
  reconcile();
  setInterval(sweep, 60 * 60 * 1000).unref();
  setInterval(shows, 60 * 60 * 1000).unref();
  setInterval(reconcile, 10 * 60 * 1000).unref();
}
