// GoArts AI - What GoArts earns on a booking. The artist's plan sets the rate, always from 10% to 20%.
import { getArtistSubscriptionState } from './subscriptionAccess.js';

export const MIN_COMMISSION = 0.1;
export const MAX_COMMISSION = 0.2;

/** Splits an agreed price between GoArts and the artist, using the artist's plan today. */
export function splitPrice(price, artist) {
  const planRate = Number(getArtistSubscriptionState(artist).commissionRate ?? MAX_COMMISSION);
  const commissionRate = Math.min(MAX_COMMISSION, Math.max(MIN_COMMISSION, planRate));
  const platformCommission = Math.round(price * commissionRate);
  return { commissionRate, platformCommission, artistEarnings: price - platformCommission };
}
