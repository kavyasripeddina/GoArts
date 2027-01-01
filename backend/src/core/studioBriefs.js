// GoArts AI - What each kind of account makes posters, reels and posts for
// `brief` tells the AI what the piece is for. `starter` gives plain words to start from without AI.
// `d` holds the person's own details: { title, who, date, time, venue, contact }.
const or = (value, other) => value || other;

export const ROLE_BRIEF = {
  customer: 'The maker is hosting an event and wants guests to come. Speak to the guests. Never sell the artist or GoArts.',
  artist: 'The maker is a performer who wants people at their shows and more bookings. Speak for the performer. Never invent awards, views, clients or past shows.',
  admin: 'The maker runs GoArts, a website in India where people book live performers. Speak for GoArts to artists and customers. Never invent numbers, offers or partners.',
};

export const PURPOSES = {
  customer: [
    { id: 'invite', label: 'Invite guests', brief: 'an invitation', starter: (d) => ['You are invited', or(d.title, 'Come and celebrate with us'), 'We would love to see you there'] },
    { id: 'save-date', label: 'Save the date', brief: 'a save-the-date notice', starter: (d) => ['Save the date', or(d.title, 'Our big day is coming'), 'Full invitation to follow'] },
    { id: 'line-up', label: 'Show who is performing', brief: 'an announcement of who will perform at the event', starter: (d) => [or(d.who, 'Live on stage'), or(d.title, 'Live at our event'), 'Come early for a good seat'] },
    { id: 'reminder', label: 'Remind guests', brief: 'a friendly reminder shortly before the event', starter: (d) => ['See you soon', or(d.title, 'Our event is almost here'), 'Please arrive on time'] },
    { id: 'thanks', label: 'Thank guests', brief: 'a thank-you after the event', starter: (d) => ['Thank you', or(d.title, 'For celebrating with us'), 'You made it special'] },
  ],
  artist: [
    { id: 'show', label: 'Announce a show', brief: 'an announcement of an upcoming show', starter: (d) => [or(d.title, 'Live in concert'), or(d.who, 'Live on stage'), 'See you at the show'] },
    { id: 'bookings', label: 'Get bookings', brief: 'a promotion that gets event hosts to book this performer', starter: (d) => ['Now taking bookings', or(d.who, 'Live performer'), 'Weddings, colleges and company events'] },
    { id: 'release', label: 'New song or video', brief: 'an announcement of a new song, video or act', starter: (d) => [or(d.title, 'Something new is here'), or(d.who, 'Out now'), 'Watch and share'] },
    { id: 'package', label: 'Show a package', brief: 'a promotion of one package the performer offers', starter: (d) => [or(d.title, 'A show for your event'), or(d.who, 'Live performer'), 'Ask for a price'] },
    { id: 'thanks', label: 'After a show', brief: 'a thank-you to the audience and host after a show', starter: (d) => ['Thank you', or(d.title, 'What a night'), 'See you at the next one'] },
  ],
  admin: [
    { id: 'artists', label: 'Invite artists to join', brief: 'an advert that gets performers to join GoArts', starter: () => ['Perform more. Get booked.', 'Singers, dancers, bands, DJs and comedians', 'Joining GoArts is free'] },
    { id: 'customers', label: 'Bring in customers', brief: 'an advert that gets event hosts to book performers on GoArts', starter: () => ['Live artists for your event', 'Weddings, colleges, companies and parties', 'Pay half now and half after the show'] },
    { id: 'festival', label: 'Festival greeting', brief: 'a festival greeting from GoArts', starter: (d) => [or(d.title, 'Happy festivities'), 'Warm wishes from GoArts', 'Celebrate with live music and dance'] },
    { id: 'spotlight', label: 'Artist spotlight', brief: 'a spotlight on one artist who is on GoArts', starter: (d) => [or(d.who, 'Artist spotlight'), or(d.title, 'Artist spotlight'), 'Book them on GoArts'] },
    { id: 'notice', label: 'Notice or news', brief: 'a clear notice about a change or news on GoArts', starter: (d) => [or(d.title, 'News from GoArts'), 'Please read', 'Write to support if you need help'] },
  ],
};

export const purposeFor = (role, id) => PURPOSES[role].find((p) => p.id === id) || PURPOSES[role][0];

// Ready-made colours: [background, text, accent]
export const PALETTES = {
  customer: [['#5B1A2E', '#FFF4E3', '#E9B44C'], ['#FBF3E7', '#3A1D2B', '#B4455A'], ['#123B3A', '#F8F1E0', '#F0A868']],
  artist: [['#16132B', '#FFFFFF', '#FF6B4A'], ['#F3C623', '#17132E', '#C4302B'], ['#0F2A43', '#F4F7FA', '#5CC8D7']],
  admin: [['#2F1F86', '#FFFFFF', '#FF8D78'], ['#FFFFFF', '#2F1F86', '#D9503A'], ['#D9503A', '#FFFFFF', '#FFE2B8']],
};
export const LAYOUTS = ['full', 'top', 'framed', 'words', 'invite', 'side'];
export const TUNES = ['dance', 'wedding', 'folk', 'cinema', 'lounge'];
