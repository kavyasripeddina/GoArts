// Ready-made designs. Each suits certain accounts and occasions and has three sets of colours.
// They hold no words: the person's own words, photo and logo go in.
import { random } from './art.js';

export const OCCASIONS = {
  customer: [['birthday', 'Birthday'], ['party', 'House party'], ['college', 'College fest'], ['company', 'Company event'], ['concert', 'Concert or music night'], ['festival', 'Festival or puja'], ['wedding', 'Wedding or sangeet'], ['kids', 'Kids or baby'], ['comedy', 'Comedy night'], ['fair', 'Fair or community event']],
  artist: [['concert', 'Concert'], ['club', 'Club or DJ night'], ['acoustic', 'Small or acoustic show'], ['classical', 'Classical or devotional'], ['dance', 'Dance'], ['comedy', 'Comedy'], ['folk', 'Folk'], ['wedding', 'Weddings'], ['college', 'College shows'], ['release', 'New song or video']],
  admin: [['join', 'Invite artists'], ['customers', 'Bring in customers'], ['festival', 'Festival greeting'], ['spotlight', 'Artist spotlight'], ['news', 'News or notice'], ['college', 'College season'], ['wedding', 'Wedding season']],
};

// [id, name, accounts, occasions, look, colours as background text accent extra extra]
const T = (id, label, roles, fits, look, ...colours) => ({ id, label, roles: roles.split(' '), fits: fits.split(' '), look, colours: colours.map((c) => c.split(' ')) });
const ALL = [
  T('balloons', 'Balloons', 'customer', 'birthday kids party', { shape: 'circle', layout: 'low', art: 'balloons', font: 'round' },
    '#FFF6E9 #3B2A4A #E8574A #F5B83D #5BB5A2', '#DDF0F7 #1F3552 #F26B5B #FFC94D #7C8FE0', '#3A2E6E #FFFFFF #FFCF56 #FF7D6B #6FD0C5'),
  T('gifts', 'Gift boxes', 'customer', 'birthday kids', { shape: 'circle', layout: 'high', art: 'gifts', font: 'sign', effect: 'shadow', pattern: 'confetti' },
    '#FFE3DA #4A1F3D #E5484D #2F8F83 #F4B942', '#FFF3C9 #2D2A55 #EF6A4C #4C7BD9 #F7A8B8', '#153B50 #FFF8EC #FFB238 #EF6351 #65B891'),
  T('string-lights', 'String lights', 'customer artist', 'party acoustic concert', { shape: 'tilt', layout: 'low', art: 'lights', font: 'casual', paper: true },
    '#22303C #FFF3DC #FFC65C #FF9A6B #4A6572', '#3C2438 #FFEFE6 #FFB562 #F48A8A #6C4A63', '#21382F #F7F3E3 #F6C453 #E98A5B #47705E'),
  T('bunting', 'Flags', 'customer artist', 'college fair festival party', { shape: 'tilt', layout: 'low', art: 'bunting', font: 'heavy', paper: true },
    '#FBF1DC #2C2A4A #D8432F #1F7A8C #F2A93B', '#E6F2EC #1E3D36 #E4572E #F3A712 #2E86AB', '#26355D #FFF7E3 #FFB200 #EB5B5B #7BC6C0'),
  T('cutouts', 'Paper cut-outs', 'customer artist admin', 'party release news company fair', { shape: 'blob', layout: 'open', art: 'cutouts', font: 'friendly', paper: true },
    '#F7EFE0 #26324B #E4683E #3D7E73 #F0B94D', '#F3E4E1 #3A2440 #C94A5C #4B6CB0 #EFB366', '#23395B #FDF6E6 #F2A65A #E4585A #58A397'),
  T('garden', 'Garden', 'customer', 'wedding kids party', { shape: 'arch', layout: 'open', art: 'leaves', font: 'brush', paper: true },
    '#FBF8EF #2F3E34 #B5654A #7E9C76 #4F7259', '#EEF3EA #26402F #C07A3E #93AF7F #5E8467', '#20342B #F4F1E4 #E3B778 #7FA287 #4D7563'),
  T('blossom', 'Blossom', 'customer', 'wedding birthday kids', { shape: 'circle', layout: 'open', art: 'flowers', font: 'heavy' },
    '#FFF4EE #4B2138 #DF6A6A #F4A58A #6C9A7B', '#F1F0FA #2E2A5A #9A6AC9 #F08FA6 #6A9C8C', '#4A1733 #FFEFE4 #FF9A86 #F4C27A #8FAE7B'),
  T('hills', 'Hills and sun', 'customer artist', 'fair folk festival acoustic', { shape: 'round', layout: 'high', art: 'hills', font: 'retro', paper: true },
    '#FCE9C9 #4A2A25 #E8663D #E9A15B #5F8A72', '#CFE6EA #1E3A4C #F2A541 #7DB3A7 #3C7379', '#3E2A56 #FFEBD2 #FF8D5C #A85A7A #5B3B70'),
  T('marigold', 'Marigolds', 'customer admin artist', 'festival wedding classical', { shape: 'arch', layout: 'low', art: 'marigold', font: 'desi' },
    '#FFF5DF #6B1D2A #F08A1D #D9452B #4D7B45', '#8A1C3C #FFF1D6 #FFAE34 #FF7B3A #6FA05B', '#0F4C4A #FFF4DA #FFB52E #F0702F #7DB069'),
  T('lamps', 'Lamps', 'customer admin artist', 'festival classical', { shape: 'arch', layout: 'high', art: 'lamps', font: 'royal' },
    '#2A1745 #FFF0D3 #FFC14A #C4472E #8E3B5E', '#4B1420 #FFF0DC #FFC65A #E0662F #9E3A3A', '#0E2E3E #FFF2D5 #FFBE4D #D2573A #2F7D7A'),
  T('splash', 'Colour splash', 'customer admin artist', 'festival college dance', { shape: 'blob', layout: 'open', art: 'splash', font: 'marker' },
    '#FFFFFF #2B2140 #E8368F #FFB800 #19A7B8', '#FFF8E6 #1F2A55 #F0532D #2FA866 #7A4FD0', '#221B36 #FFFFFF #FF4F8B #FFC93C #2EC4B6'),
  T('kites', 'Kites', 'customer admin', 'festival fair kids', { shape: 'round', layout: 'low', art: 'kites', font: 'round' },
    '#BFE3F2 #17345A #E8453C #F7B32B #2D7DD2', '#FFF1D2 #43244F #E4572E #2BA69E #F5B93A', '#2E6FB7 #FFFFFF #FFD23F #FF6B57 #8CE0D0'),
  T('dhol', 'Dhol', 'artist customer admin', 'folk wedding festival dance', { shape: 'round', layout: 'high', art: 'drums', font: 'desi', paper: true },
    '#FCE7C4 #4C1D1D #D3402B #F2A12E #2D7F78', '#F7D046 #3A1630 #C2303A #2F8C7C #8D3F7A', '#611E34 #FFF1D9 #F6A32B #3EA095 #E5563F'),
  T('printed', 'Printed cloth', 'artist customer', 'folk classical festival wedding', { shape: 'arch', layout: 'open', art: 'border', font: 'desi', paper: true },
    '#F8EBD5 #37241E #B23A2C #2E5E73 #D99A32', '#223A5E #FBF0DA #E9A23B #D95D3F #7FB2A6', '#8C2F2B #FFF2DC #F3B24A #F7DBA7 #2F6B66'),
  T('crowd', 'Front row', 'artist customer admin', 'concert college club', { shape: 'round', layout: 'high', art: 'crowd', font: 'tall', pattern: 'lights', caps: true },
    '#1A1438 #FFFFFF #FF5C7A #5A3E9B #35256E', '#F6B62C #231630 #C4302B #D9682A #7E2A3E', '#06343F #F3FFFA #FFB627 #1F7C80 #0F4F59'),
  T('record', 'Record', 'artist customer', 'concert club release acoustic party', { shape: 'circle', layout: 'high', art: 'record', font: 'retro', paper: true },
    '#F3E3C3 #2A2023 #D9482B #E9A23B #2F7F86', '#F1B7A8 #2B1E3E #C7362F #F7E2B0 #5B7FA6', '#1F5C5A #FBF0D9 #F08A3C #F4C95D #D2553F'),
  T('mic', 'Open mic', 'artist customer admin', 'comedy acoustic spotlight', { layout: 'high', art: 'mic', font: 'marker', align: 'left' },
    '#B92B27 #FFF6E6 #FFC83D #F2784B #6E1717', '#22252E #FFFFFF #FFD447 #4B5568 #E4572E', '#F4C531 #241C2C #D1382C #FBE28B #3C6E8F'),
  T('piano', 'Piano', 'artist', 'acoustic classical concert release', { shape: 'round', layout: 'high', art: 'piano', font: 'heavy' },
    '#16222E #F7F1E6 #D9A441 #3D5467 #8C6A3A', '#7C1F2D #FFF2E2 #F0B65A #A94A4A #4A101B', '#E9E4D8 #23232B #A93F2F #8DA2A8 #5C6B73'),
  T('rays', 'Sunburst', 'artist customer admin', 'concert college join festival fair', { shape: 'circle', layout: 'open', art: 'rays', font: 'sign', effect: 'shadow', paper: true },
    '#F7C948 #3B1C32 #D7263D #F2885A #FFFFFF', '#E8503A #FFF7E8 #FFCB47 #FFB199 #8C1F28', '#17646A #FFF6DF #FFB545 #5FB7A8 #0B3F44'),
  T('dots', 'Gig poster', 'artist customer', 'club concert college dance', { layout: 'grid', art: 'halftone', font: 'tall', caps: true, artStrength: 70 },
    '#F23D5E #FFF5E8 #FFD84A #C41F45 #FFFFFF', '#F2EDE2 #1E1B2A #E6402E #F4A62A #2F6E8E', '#2440D6 #FFFFFF #FFE14D #5C77FF #0F2390'),
  T('city', 'City evening', 'customer admin artist', 'company club party customers', { shape: 'round', layout: 'high', art: 'city', font: 'modern' },
    '#F5D9C6 #2B2547 #D5573B #A98BB0 #4A3F73', '#DCE9F2 #16324F #E0662F #8FB1C9 #2B5A80', '#17183B #FFFFFF #FFC857 #3E3F7A #2A2B5B'),
  T('shapes', 'Shapes', 'customer admin artist', 'company college news join release', { shape: 'round', layout: 'high', art: 'blocks', font: 'modern', align: 'left' },
    '#F4EFE6 #1E2B3C #E4572E #2F7F86 #F0B43C', '#FFFFFF #20205A #5B5BD6 #F2A541 #E86A6A', '#152A38 #F8F4EA #F26B4E #3FA796 #F6C453'),
  T('waves', 'Waves', 'artist admin customer', 'concert dance release acoustic company', { shape: 'round', layout: 'high', art: 'waves', font: 'clean' },
    '#FDF0E0 #22304A #EE7B4F #F3B562 #2E8C93', '#1C2541 #FFFFFF #FF8C61 #CE6A85 #5C6BC0', '#E4F1EE #173F45 #E2725B #6BB3A8 #2B7A78'),
  T('night', 'Night sky', 'customer artist', 'concert acoustic festival party', { shape: 'circle', layout: 'open', art: 'night', font: 'brush' },
    '#14213D #FDF7E4 #F7D488 #5C7AA8 #22375F', '#2B1B3D #FFF1EA #F9C784 #A06B9A #45305C', '#0F3A3F #F4FBF2 #FFD97D #4E9C94 #1D5559'),
  T('ticket', 'Ticket', 'customer artist', 'concert comedy college fair', { layout: 'ticket', art: 'halftone', font: 'tall', caps: true },
    '#FFF6E4 #2A2035 #E2542F #F7A35C #B93A22', '#FFFDF6 #18324A #F2B632 #F8D57E #D18B12', '#1F1B33 #FFFFFF #7CC6B8 #A8DDD2 #4C9A8C'),
  T('pass', 'Entry pass', 'customer admin', 'company college kids news', { layout: 'ticket', art: 'cutouts', font: 'modern' },
    '#FFFFFF #232046 #6C7BE0 #A9B3F5 #F0A24B', '#FDF8EF #22372B #7FB069 #B5D39A #E6823C', '#FFF7F0 #4A2036 #EE8A9A #F7BFC6 #8A5FA8'),
  T('note', 'Taped photo', 'customer artist', 'party birthday acoustic kids release', { layout: 'collage', art: 'none', font: 'marker', paper: true, effect: 'marker' },
    '#EFE6D5 #2C2A33 #F2C14E #D96C4F #5A8F8B', '#DDE7E1 #24383B #F08A6B #F3C969 #4D7D74', '#3A4450 #FAF6EC #F4B860 #E2776A #7FA8A3'),
  T('card', 'Card on leaves', 'customer admin', 'wedding company kids customers', { layout: 'card', art: 'leaves', font: 'heavy' },
    '#FFFBF2 #2B3A30 #C9D8BB #8FAF86 #5B8163', '#FFFFFF #4A2634 #F0C7BE #D98F8A #9C5B66', '#FDF7EA #1F3A52 #A9CCD6 #6FA3B5 #3E7390'),
  T('card-party', 'Card and confetti', 'customer admin', 'birthday college news join', { layout: 'card', art: 'splash', font: 'friendly' },
    '#FFFFFF #2A2250 #FFC53D #F2665B #4DA8A0', '#FFF9EC #37203F #F58A7C #FFD166 #6C8AE4', '#2B2A4C #FFFFFF #66C6B9 #FFD166 #F2665B'),
  T('two-colour', 'Two colours', 'customer artist admin', 'company concert dance college spotlight', { layout: 'split', art: 'rays', font: 'tall', caps: true },
    '#FBF3E3 #221F3B #E5533D #F2B34C #7C9CA6', '#1F2A52 #FFFFFF #F7B538 #5F78B8 #E4684E', '#F6D9CF #42203A #2F7F79 #EBA48E #C65B5B'),
  T('notice', 'Clear heading', 'admin customer artist', 'news company join classical customers', { layout: 'grid', art: 'none', font: 'modern' },
    '#F6F2EA #1F2430 #D24B32 #E8B04B #3F7C85', '#2F1F86 #FFFFFF #FF9B85 #8F82D8 #F4C95D', '#F4C9B5 #2B1D33 #B5352E #F8E3C8 #5A7A8C'),
  T('slant', 'Slant', 'artist admin customer', 'dance club spotlight college concert', { layout: 'diagonal', art: 'waves', font: 'tall', caps: true },
    '#1D1B2E #FFFFFF #FF6A4D #FFB84D #7A4FB5', '#F8F3E8 #24243A #1E8C8A #8FD0C4 #F2A541', '#7B1E3A #FFF3E6 #F7B23B #F0714C #4A1024'),
  T('stage-photo', 'Full photo', 'artist admin customer', 'concert club spotlight dance comedy classical', { layout: 'full', art: 'none', font: 'tall', pattern: 'lights', shade: 65 },
    '#17132B #FFFFFF #FF7A59 #F2B34C #7A5FC0', '#10302F #F7FFF8 #F4C152 #6CC2B2 #2E7D74', '#3A1220 #FFF3EA #FFB36B #F2795E #8C3B4C'),
  T('spotlight', 'Portrait', 'admin artist', 'spotlight classical release acoustic', { layout: 'low', art: 'cutouts', font: 'heavy', shape: 'blob', paper: true },
    '#FBEFE3 #33213F #D9583B #EFB55A #6F9E93', '#DFE9F0 #1B3148 #E4733F #8BB2C6 #F2C363', '#2C2344 #FFF4E4 #F6A94A #E1626A #5FA59B'),
  T('festive-border', 'Golden border', 'customer', 'wedding festival', { layout: 'invite', art: 'none', font: 'classic', pattern: 'rangoli' },
    '#5B1A2E #FFF4E3 #E9B44C #C97B3A #7C9A6B', '#FBF3E7 #3A1D2B #B4455A #D9A05B #6F8F72', '#123B3A #F8F1E0 #F0A868 #D9CBA0 #4C8A80'),
];

export const templatesFor = (role, occasion) => ALL.filter((x) => x.roles.includes(role) && (!occasion || x.fits.includes(occasion)));
export const templateById = (id) => ALL.find((x) => x.id === id);

/** What a template changes. Anything it does not name goes back to plain, so one never leaks into the next. */
export function lookOf(template, colours = 0, seed = 1) {
  const [background, text, accent, a, b] = template.colours[colours % template.colours.length];
  return {
    template: template.id, pattern: 'none', effect: 'none', shape: '', paper: false, caps: false, align: '', place: null, shade: 70, textScale: 1, artStrength: 100, bodyFont: '',
    ...template.look, seed, palette: { background, text, accent, extra: [a, b] },
  };
}

// ── Not the same one again ─────────────────────────────────
const KEY = 'goarts-recent-designs';
export function recentTemplates(userId) {
  try { return JSON.parse(localStorage.getItem(`${KEY}:${userId}`)) || []; } catch { return []; }
}
export function rememberTemplate(userId, id) {
  try { localStorage.setItem(`${KEY}:${userId}`, JSON.stringify([id, ...recentTemplates(userId).filter((x) => x !== id)].slice(0, 12))); } catch { /* private windows refuse this */ }
}

/** Designs in a new order each time: ones that fit first, and ones this person used lately last. */
export function offer(role, occasion, userId, round = Date.now()) {
  const rnd = random(Math.floor(round) % 1000003);
  const recent = recentTemplates(userId);
  const late = (x) => { const i = recent.indexOf(x.id); return i < 0 ? 0 : 20 - i; };
  const order = templatesFor(role).map((x) => ({ x, key: (occasion && !x.fits.includes(occasion) ? 100 : 0) + late(x) + rnd() }));
  return order.sort((p, q) => p.key - q.key).map(({ x }) => ({ template: x, colours: Math.floor(rnd() * 3), seed: 1 + Math.floor(rnd() * 99999) }));
}
export const lookFrom = ({ template, colours, seed }) => lookOf(template, colours, seed);

// Words that tell which occasion it is when nobody chose one
const WORDS = {
  birthday: /birth|b'?day|janam|పుట్టిన|जन्म/i, wedding: /wed|sangeet|haldi|mehe?ndi|shaadi|reception|engag|nikah|పెళ్లి|शादी/i, college: /college|campus|fest\b|freshers|farewell|university/i,
  company: /corporate|company|office|annual day|launch|conference|award/i, comedy: /comedy|stand.?up|open mic/i, kids: /baby|naming|kids|school|cradle|first birthday/i,
  festival: /diwali|deepavali|holi|dandiya|garba|navratri|sankranti|pongal|ugadi|onam|ganesh|puja|pooja|christmas|eid|festival/i, party: /party|house|anniversary|reunion|new year/i,
  concert: /concert|music|live|gig|band|night/i, club: /\bdj\b|club|edm/i, dance: /danc/i, classical: /classical|carnatic|hindustani|bhajan|devotional|ghazal/i, folk: /folk|dhol/i, release: /release|new song|out now|video/i,
  join: /join|artists? wanted/i, news: /notice|news|update|change/i, fair: /fair|mela|food|community|flat|society/i,
};
export const guessOccasion = (role, text) => OCCASIONS[role].map(([id]) => id).find((id) => WORDS[id]?.test(text)) || '';
