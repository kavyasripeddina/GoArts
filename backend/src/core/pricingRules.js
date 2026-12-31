// GoArts AI - Canonical Service Category Pricing Rules (Backend)
// Matches Section 3 (Music Category & Entertainment Category) strictly.

export const SERVICE_PRICE_RULES = [
  // Music Category
  {
    serviceType: 'Solo Singer',
    canonicalCategory: 'Singer',
    group: 'Music Category',
    min: 5000,
    max: 25000,
    defaultPrice: 15000,
    rangeLabel: '₹5,000 - ₹25,000',
  },
  {
    serviceType: 'Duo Performers',
    canonicalCategory: 'Singer',
    group: 'Music Category',
    min: 10000,
    max: 50000,
    defaultPrice: 25000,
    rangeLabel: '₹10,000 - ₹50,000',
  },
  {
    serviceType: 'Music Band',
    canonicalCategory: 'Band',
    group: 'Music Category',
    min: 20000,
    max: 200000,
    defaultPrice: 50000,
    rangeLabel: '₹20,000 - ₹2 Lakhs',
  },
  {
    serviceType: 'Celebrity Singer',
    canonicalCategory: 'Singer',
    group: 'Music Category',
    min: 100000,
    max: 2500000,
    defaultPrice: 250000,
    rangeLabel: '₹1 Lakh - ₹25 Lakhs',
    suggestedTier: 'established',
  },
  {
    serviceType: 'DJ Nights',
    canonicalCategory: 'DJ',
    group: 'Music Category',
    min: 10000,
    max: 500000,
    defaultPrice: 35000,
    rangeLabel: '₹10,000 - ₹5 Lakhs',
  },
  // Entertainment Category
  {
    serviceType: 'Stand-up Comedy',
    canonicalCategory: 'Comedian',
    group: 'Entertainment Category',
    min: 10000,
    max: 200000,
    defaultPrice: 35000,
    rangeLabel: '₹10,000 - ₹2 Lakhs',
  },
  {
    serviceType: 'Dance Groups',
    canonicalCategory: 'Dancer',
    group: 'Entertainment Category',
    min: 15000,
    max: 300000,
    defaultPrice: 45000,
    rangeLabel: '₹15,000 - ₹3 Lakhs',
  },
  {
    serviceType: 'Magicians',
    canonicalCategory: 'Magician',
    group: 'Entertainment Category',
    min: 10000,
    max: 100000,
    defaultPrice: 25000,
    rangeLabel: '₹10,000 - ₹1 Lakh',
  },
  {
    serviceType: 'Cultural Acts',
    canonicalCategory: 'Cultural Troupe',
    group: 'Entertainment Category',
    min: 5000,
    max: 200000,
    defaultPrice: 30000,
    rangeLabel: '₹5,000 - ₹2 Lakhs',
  },
  // Classical / Solo Instrumentalist support
  {
    serviceType: 'Instrumentalist',
    canonicalCategory: 'Instrumentalist',
    group: 'Music Category',
    min: 5000,
    max: 200000,
    defaultPrice: 30000,
    rangeLabel: '₹5,000 - ₹2 Lakhs',
  },
];

const ALIAS_MAP = {
  'solo singer': 'Solo Singer',
  'duo performers': 'Duo Performers',
  'duo': 'Duo Performers',
  'music band': 'Music Band',
  'band': 'Music Band',
  'celebrity singer': 'Celebrity Singer',
  'dj nights': 'DJ Nights',
  'dj': 'DJ Nights',
  'stand-up comedy': 'Stand-up Comedy',
  'comedian': 'Stand-up Comedy',
  'dance groups': 'Dance Groups',
  'dancer': 'Dance Groups',
  'magicians': 'Magicians',
  'magician': 'Magicians',
  'cultural acts': 'Cultural Acts',
  'cultural troupe': 'Cultural Acts',
  'instrumentalist': 'Instrumentalist',
};

export function resolvePriceRule({ serviceType, category, artistTier, startingPrice } = {}) {
  const stKey = String(serviceType || '').trim().toLowerCase();
  const catKey = String(category || '').trim().toLowerCase();

  if (stKey && ALIAS_MAP[stKey]) {
    const matched = SERVICE_PRICE_RULES.find((r) => r.serviceType === ALIAS_MAP[stKey]);
    if (matched) return matched;
  }

  // Handle Singer category with tier awareness if explicit serviceType wasn't sent
  if (catKey === 'singer') {
    if (artistTier === 'established') {
      return SERVICE_PRICE_RULES.find((r) => r.serviceType === 'Celebrity Singer');
    }
    const priceNum = Number(startingPrice);
    if (!isNaN(priceNum) && priceNum > 25000 && priceNum <= 50000) {
      return SERVICE_PRICE_RULES.find((r) => r.serviceType === 'Duo Performers');
    }
    return SERVICE_PRICE_RULES.find((r) => r.serviceType === 'Solo Singer');
  }

  if (catKey && ALIAS_MAP[catKey]) {
    const matched = SERVICE_PRICE_RULES.find((r) => r.serviceType === ALIAS_MAP[catKey]);
    if (matched) return matched;
  }

  // Custom category fallback
  return {
    serviceType: serviceType || category || 'Custom Performance',
    canonicalCategory: category || 'Performer',
    group: 'Custom Category',
    min: 5000,
    max: 2500000,
    defaultPrice: 25000,
    rangeLabel: '₹5,000 - ₹25 Lakhs',
  };
}

export function validateArtistStartingPrice({ serviceType, category, artistTier, startingPrice }) {
  const rule = resolvePriceRule({ serviceType, category, artistTier, startingPrice });

  // When explicit serviceType is omitted and generic 'Singer' (emerging) is passed by API callers,
  // allow 5,000 to 50,000 (spanning Solo Singer + Duo Performers); otherwise enforce strict [min, max].
  const explicitService = Boolean(serviceType && ALIAS_MAP[String(serviceType).trim().toLowerCase()]);
  const min = rule.min;
  const max = (!explicitService && String(category || '').trim().toLowerCase() === 'singer' && artistTier !== 'established')
    ? 50000
    : rule.max;

  if (startingPrice === undefined || startingPrice === null || startingPrice === '') {
    return {
      valid: true,
      price: rule.defaultPrice,
      rule,
      min,
      max,
    };
  }

  const num = Number(startingPrice);
  if (!Number.isFinite(num) || isNaN(num)) {
    return {
      valid: false,
      error: `Starting price must be a valid number within ${rule.serviceType} range (${rule.rangeLabel}).`,
      rule,
      min,
      max,
    };
  }

  if (num < min || num > max) {
    return {
      valid: false,
      error: `Starting price for ${rule.serviceType} must be between ₹${min.toLocaleString('en-IN')} and ₹${max.toLocaleString('en-IN')} (${rule.rangeLabel}) — not less or more.`,
      rule,
      min,
      max,
    };
  }

  return {
    valid: true,
    price: Math.round(num),
    rule,
    min,
    max,
  };
}
