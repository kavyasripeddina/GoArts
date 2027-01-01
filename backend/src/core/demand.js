// GoArts AI - How busy a date is, counted from real bookings, gigs and artists on GoArts
// The only thing that is not counted is the usual season in India, and the answer says so.
import { db } from '../db/inMemoryDb.js';
import { publicBookings } from './demoPayments.js';
import { isPastDate, todayInIndia } from './gigs.js';

const DAY = 86400000;
const LIVE = ['requested', 'quoted', 'confirmed', 'completed'];
const LEVELS = ['Quiet', 'Normal', 'Busy', 'Very busy'];
// January to December, as an index into LEVELS
const SEASONS = {
  wedding: [2, 2, 1, 2, 2, 1, 0, 0, 0, 1, 3, 3],
  college: [3, 3, 2, 1, 0, 0, 0, 1, 2, 2, 1, 1],
  corporate: [2, 1, 2, 1, 1, 1, 1, 1, 1, 2, 2, 3],
  other: [2, 2, 1, 1, 1, 0, 1, 2, 2, 3, 3, 3],
};
const seasonOf = (eventType = '') => {
  if (/wedding|sangeet|reception|haldi|mehendi|engagement|anniversary/i.test(eventType)) return 'wedding';
  if (/college|campus|fest/i.test(eventType)) return 'college';
  return /corporate|brand|office|launch/i.test(eventType) ? 'corporate' : 'other';
};
const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
const iso = (time) => new Date(time).toISOString().slice(0, 10);
const rupees = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

const isFree = (artist, date, bookings) =>
  !artist.unavailableDates?.includes(date)
  && !bookings.some((b) => b.artistId === artist.id && b.eventDate === date && b.status === 'confirmed');

function priceRange(prices) {
  const sorted = prices.filter((p) => p > 0).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const at = (q) => sorted[Math.floor((sorted.length - 1) * q)];
  return { min: rupees(at(0.25)), max: rupees(at(0.75)), from: sorted.length };
}

export function checkDemand({ city = '', eventType = '', category = '', date = '' }, { role, artist }) {
  const bookings = publicBookings();
  const day = date && !isPastDate(date) ? date : '';
  const centre = new Date(day || iso(new Date(todayInIndia()).getTime() + 45 * DAY)).getTime();
  const near = (d) => d && Math.abs(new Date(d).getTime() - centre) <= 45 * DAY;
  const kind = role === 'artist' ? artist?.category || category : category;

  const approved = db.artists.filter((a) => a.status === 'approved' && (!kind || same(a.category, kind)));
  const inCity = city ? approved.filter((a) => same(a.city, city)) : approved;
  const pool = inCity.length ? inCity : approved;
  const gigs = db.events.filter((e) => e.status === 'open' && !isPastDate(e.eventDate)
    && (!city || same(e.city, city)) && (!kind || same(e.category, kind)));
  const gigsNear = gigs.filter((e) => near(e.eventDate));
  const booked = bookings.filter((b) => LIVE.includes(b.status) && near(b.eventDate)
    && (!city || same(b.eventLocation?.city, city))
    && (!kind || approved.some((a) => a.id === b.artistId)));
  const free = day ? pool.filter((a) => isFree(a, day, bookings)) : pool;

  // Start from the season, then move one step when GoArts itself is clearly busier
  const season = SEASONS[seasonOf(eventType)][new Date(centre).getUTCMonth()];
  const busyShare = pool.length ? (booked.length + gigsNear.length) / pool.length : 0;
  const level = LEVELS[Math.min(3, season + (busyShare >= 0.5 ? 1 : 0))];

  const quotes = booked.map((b) => Number(b.quotedPrice) || 0).filter(Boolean);
  const price = quotes.length >= 5 ? priceRange(quotes) : priceRange(pool.map((a) => Number(a.startingPrice) || 0));

  // Fridays to Sundays in the six weeks around the date, with how many artists are free
  const days = [];
  for (let t = centre - 21 * DAY; t <= centre + 21 * DAY; t += DAY) {
    const d = iso(t);
    if (isPastDate(d) || ![0, 5, 6].includes(new Date(d).getUTCDay())) continue;
    const gigCount = gigs.filter((e) => e.eventDate === d).length;
    days.push({
      date: d,
      day: new Date(d).toLocaleDateString('en-IN', { weekday: 'long', timeZone: 'UTC' }),
      free: pool.filter((a) => isFree(a, d, bookings)).length,
      gigs: gigCount,
      mine: role === 'artist' && artist ? isFree(artist, d, bookings) : true,
      distance: Math.abs(t - centre),
    });
  }
  const bestDates = days.filter((d) => d.mine && (role === 'artist' || d.free > 0))
    .sort((a, b) => (role === 'artist' ? b.gigs - a.gigs : b.free - a.free) || a.distance - b.distance)
    .slice(0, 4)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => ({
      date: d.date,
      day: d.day,
      note: role === 'artist'
        ? (d.gigs ? `${plural(d.gigs, 'open gig')}, and you are free` : 'You are free')
        : `${d.free} of ${plural(pool.length, 'artist')} free`,
    }));

  const busy = level === 'Busy' || level === 'Very busy';
  const acts = kind ? `${kind.toLowerCase()} artists` : 'artists';
  const recommendations = {
    customer: [
      busy ? 'Book 8 to 10 weeks ahead, because good artists fill up first.' : 'Booking 4 to 6 weeks ahead is usually enough.',
      free.length === 0 && 'No artist in this group is free that day. Try one of the dates shown, or another kind of artist.',
      city && !inCity.length && `No ${acts} are based in ${city} on GoArts yet, so plan for travel costs.`,
      price && `Plan for ${price.min} to ${price.max}. Artists send their own price.`,
    ],
    artist: [
      busy ? 'Keep these weeks open and answer requests the same day.' : 'A smaller package or a weekday price can help you fill these weeks.',
      gigsNear.length > 0 ? `${plural(gigsNear.length, 'open gig')} near this date. Send a pitch today.` : 'No open gigs match right now. Keep your profile fresh so customers find you.',
      price && artist?.startingPrice > 0 && `Your starting price is ${rupees(artist.startingPrice)}. Most similar artists start from ${price.min} to ${price.max}.`,
    ],
    admin: [
      pool.length < 5 && `Only ${plural(pool.length, 'artist')} here. Invite more ${acts}${city ? ` in ${city}` : ''}.`,
      city && !inCity.length && `${city} has no approved ${acts} of its own.`,
      gigsNear.length > free.length && 'There are more open gigs than free artists.',
      busy ? 'Promote these dates to customers early.' : 'A quiet time is good for signing up and checking new artists.',
    ],
  }[role].filter(Boolean);

  return {
    city: city || 'All cities',
    eventType: eventType || 'Any event',
    demandLabel: level,
    seasonalDemand: LEVELS[season],
    artistsFree: free.length,
    artistsTotal: pool.length,
    bookingsNear: booked.length,
    gigsNear: gigsNear.length,
    priceRange: price,
    bestDates,
    recommendations,
    basis: `Counted from ${plural(pool.length, 'artist')}, ${plural(booked.length, 'booking')} and ${plural(gigsNear.length, 'open gig')} on GoArts within 45 days of ${day || iso(centre)}. The season is the usual pattern in India.`,
  };
}
