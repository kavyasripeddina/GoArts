// The booking journey in plain words, shared by the home page and the "How it works" page.
// Keep it in step with components/BookingSteps.jsx and the payment rules in the backend.
export const CUSTOMER_STEPS = [
  { title: 'Get your ID approved', short: 'Create a free account and send your ID.', text: 'Create a free account, then send a photo of your government ID from your profile. Our team checks it once, and after that you can book any verified artist and use every feature. You can look around without an account.' },
  { title: 'Ask for an artist', short: 'Send a request, or post a gig.', text: 'Send a request to an artist you like with your date, city and budget. Or post a gig and let artists send you their offers.' },
  { title: 'Get a price', short: 'The artist replies with a quote.', text: 'The artist accepts your budget or sends their own price. You have paid nothing so far, and you can still say no.' },
  { title: 'Pay half to book the date', short: 'A 50% advance confirms the booking.', text: 'Happy with the price? Pay a 50% advance. Your date is now confirmed.' },
  { title: 'Enjoy the show, then pay the rest', short: 'The other 50% comes after the show.', text: 'The artist says the show is done and you confirm it happened. Then you pay the other 50% and can leave a review. You get a receipt for each payment.' },
];

export const ARTIST_STEPS = [
  { title: 'Create your profile', text: 'Add your photo, videos, city and starting price. It is free to join.' },
  { title: 'Get your ID approved', text: 'Send a photo of your government ID from your settings. Customers can book you once our team approves it.' },
  { title: 'Get requests or pitch for gigs', text: 'Customers send you booking requests. You can also open the gigs board and send an offer for any show you like.' },
  { title: 'Agree a price', text: 'Accept the customer’s budget or send your own quote. The date is confirmed when the customer pays the 50% advance.' },
  { title: 'Play the show', text: 'Tell the customer the show is done. Once they confirm it, they pay the other 50% and can leave you a review.' },
];
