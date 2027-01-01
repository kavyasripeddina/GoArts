// GoArts AI - Reads an event out of a few typed words, and makes a basic plan without AI
const EVENT_WORDS = [
  ['Wedding', /wedding|marriage|reception|sangeet|haldi|mehendi|shaadi/],
  ['College Festival', /college|university|campus|\bfest\b/],
  ['Corporate Event', /corporate|company|office|annual day|conference/],
  ['Birthday Party', /birthday/],
  ['Anniversary', /anniversary/],
  ['Brand Launch', /launch|brand|product/],
  ['Concert', /concert|music festival/],
  ['Cultural Event', /cultural|temple|navratri|dandiya|garba|ganesh|diwali|onam|pongal|ugadi/],
];
const ACT_WORDS = [
  ['Singer', /singer|vocalist|singing|ghazal|playback/],
  ['Band', /\bbands?\b|live music/],
  ['DJ', /\bdjs?\b|disc jockey|\bedm\b/],
  ['Dancer', /\bdanc(?:e|er|ers|ing)\b|bharatanatyam|kuchipudi|kathak/],
  ['Comedian', /comed|stand-?up/],
  ['Magician', /magic|illusion/],
  ['Instrumentalist', /sitar|veena|flute|violin|saxophone|tabla|instrumental/],
  ['Cultural Troupe', /folk|troupe|dhol/],
];
const USUAL_ACTS = {
  Wedding: ['Singer', 'DJ'],
  'College Festival': ['Band', 'DJ', 'Comedian'],
  'Corporate Event': ['Singer', 'Comedian'],
  'Cultural Event': ['Dancer', 'Cultural Troupe'],
  Concert: ['Band', 'Singer'],
};
const CITIES = ['Hyderabad', 'Bengaluru', 'Chennai', 'Mumbai', 'Delhi', 'Pune', 'Kolkata', 'Ahmedabad', 'Jaipur', 'Kochi', 'Goa', 'Vijayawada', 'Visakhapatnam', 'Lucknow', 'Indore', 'Chandigarh', 'Surat', 'Nagpur', 'Coimbatore', 'Mysuru'];
const LANGUAGES = ['Telugu', 'Hindi', 'Tamil', 'Kannada', 'English', 'Gujarati', 'Marathi', 'Punjabi', 'Malayalam', 'Bengali'];
const SCALE = { crore: 1e7, cr: 1e7, lakh: 1e5, lakhs: 1e5, lac: 1e5, lacs: 1e5, l: 1e5, k: 1e3, thousand: 1e3 };
const toNumber = (digits) => Number(String(digits).replace(/,/g, ''));

/** "₹5 lakh", "Rs 50,000", "budget of 80k". A bare number counts only after the word budget or a rupee sign. */
export function readBudget(text) {
  const scaled = text.match(/(\d[\d,]*(?:\.\d+)?)\s*(crore|cr|lakhs?|lacs?|k|thousand)\b/i);
  if (scaled) return Math.round(toNumber(scaled[1]) * SCALE[scaled[2].toLowerCase()]);
  const marked = text.match(/(?:₹|\brs\.?|\binr|budget(?:\s+(?:is|of|around|about))*)\s*:?\s*(\d[\d,]*)/i);
  return marked ? toNumber(marked[1]) : 0;
}

/** Fills the gaps in a form from its free-text description. */
export function readEvent({ description = '', eventType, city, budget, date, audienceSize, language }) {
  const text = String(description).toLowerCase();
  const guests = text.match(/(\d[\d,]*)\s*(?:\+\s*)?(?:people|students|guests|audience|attendees|members|persons|pax)/);
  const acts = ACT_WORDS.filter(([, re]) => re.test(text)).map(([act]) => act);
  const type = eventType || EVENT_WORDS.find(([, re]) => re.test(text))?.[0] || 'Celebration';
  return {
    eventType: type,
    city: city || (/bangalore/.test(text) ? 'Bengaluru' : CITIES.find((c) => text.includes(c.toLowerCase()))) || '',
    budget: Number(budget) || readBudget(text),
    audienceSize: Number(audienceSize) || (guests ? toNumber(guests[1]) : 0),
    language: language || LANGUAGES.find((l) => text.includes(l.toLowerCase())) || '',
    date: date || '',
    acts: (acts.length ? acts : USUAL_ACTS[type] || ['Singer']).slice(0, 3),
  };
}

/** Makes the parts of a budget add up to the total exactly. */
export function splitBudget(parts, total) {
  const sum = parts.reduce((s, p) => s + (Number(p.allocated) || 0), 0);
  if (!sum || !total) return parts;
  const scaled = parts.map((p) => ({ ...p, allocated: Math.round(((Number(p.allocated) || 0) / sum) * total / 100) * 100 }));
  scaled[0].allocated += total - scaled.reduce((s, p) => s + p.allocated, 0);
  return scaled;
}

/** A plain plan from fixed rules, for when AI is not available. */
export function basicPlan(event) {
  const total = event.budget || 100000;
  return {
    suggestedCategories: event.acts,
    budgetAllocation: splitBudget([
      ...event.acts.map((category) => ({ category, allocated: 70 / event.acts.length, note: 'Artist fee' })),
      { category: 'Sound and lights', allocated: 15, note: 'Speakers, microphones and stage lights' },
      { category: 'Stage and spare money', allocated: 15, note: 'Stage, power backup and last-minute costs' },
    ], total),
    timeline: [
      { time: '8 weeks before', task: 'Fix the date and venue, and book your main artist.' },
      { time: '6 weeks before', task: 'Book the other artists and ask each one what they need on stage.' },
      { time: '4 weeks before', task: 'Share your song requests and special moments with the artists.' },
      { time: '2 weeks before', task: 'Agree travel, arrival and sound check times.' },
      { time: '1 week before', task: 'Send the running order to the artists and the venue.' },
      { time: 'On the day', task: 'Artists arrive, sound check, then the show.' },
    ],
    technicalRequirements: [
      event.audienceSize ? `Speakers and microphones for ${event.audienceSize.toLocaleString('en-IN')} guests` : 'Speakers and microphones to suit your crowd',
      'Stage lights',
      event.acts.includes('DJ') ? 'DJ console and a steady table' : 'A monitor speaker for each performer',
      'Power backup',
      'A private room where artists can get ready',
    ],
    assumptions: [
      ...(event.budget ? [] : ['You gave no budget, so this uses ₹1,00,000 as an example.']),
      'The split is a starting point. Artists send their own price.',
      'GoArts commission comes out of the artist’s price, so you pay nothing extra for it.',
    ],
  };
}
