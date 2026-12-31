// GoArts AI - Service Category & Price Range Rules (Frontend)
// Matches Section 3 (Music Category & Entertainment Category) strictly.

export const SERVICE_PRICE_RULES = [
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

export function getPriceRuleForSelection({ serviceType, category, artistTier } = {}) {
  const stKey = String(serviceType || '').trim().toLowerCase();
  const catKey = String(category || '').trim().toLowerCase();

  if (stKey && ALIAS_MAP[stKey]) {
    const matched = SERVICE_PRICE_RULES.find((r) => r.serviceType === ALIAS_MAP[stKey]);
    if (matched) return matched;
  }

  if (catKey === 'singer') {
    return SERVICE_PRICE_RULES.find((r) =>
      r.serviceType === (artistTier === 'established' ? 'Celebrity Singer' : 'Solo Singer')
    );
  }

  if (catKey && ALIAS_MAP[catKey]) {
    const matched = SERVICE_PRICE_RULES.find((r) => r.serviceType === ALIAS_MAP[catKey]);
    if (matched) return matched;
  }

  return {
    serviceType: serviceType || category || 'Custom Category',
    canonicalCategory: category || 'Performer',
    group: 'Custom Category',
    min: 5000,
    max: 2500000,
    defaultPrice: 25000,
    rangeLabel: '₹5,000 - ₹25 Lakhs',
  };
}
