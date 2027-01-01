// What a new poster and a new reel start with
import { lookFrom, offer } from './templates';

export const line = (kind, text = '') => ({ id: kind === 'extra' ? `extra-${Date.now()}` : kind, kind, text, show: true, scale: 1, turn: 0, font: '', color: '', dx: 0, dy: 0 });
export const STARTER = { customer: 'Come and celebrate', artist: 'Live in concert', admin: 'Live artists for your event' };
export const firstDesign = (studio) => ({
  size: 'post', ...lookFrom(offer(studio.role, '', studio.user.id)[0]), photoAt: { zoom: 1, x: 50, y: 50 }, logoCorner: 'right', logoScale: 1, pictureIdea: '',
  texts: [line('headline', STARTER[studio.role]), line('second', studio.role === 'artist' ? studio.startFrom[0]?.details.who : ''), line('tagline'), line('when'), line('where'), line('action'), line('contact')],
});

export const newId = () => Math.random().toString(36).slice(2, 10);
export const scene = (words = '', small = '', seconds = 4) => ({ id: newId(), words, small, seconds, shot: '', media: null, move: 'in', zoom: 1, x: 50, y: 50, clipStart: 0, clipSound: false, dx: 0, dy: 0 });
export const firstReel = (studio) => ({
  size: 'story', ...lookFrom(offer(studio.role, '', studio.user.id)[0]), entrance: 'rise', change: 'fade', logoCorner: 'right',
  music: { customer: 'wedding', artist: 'dance', admin: 'lounge' }[studio.role], volume: 80, musicFrom: 0, musicName: '',
  scenes: {
    customer: [scene('You are invited', 'Come and celebrate with us'), scene('Music, food and family', 'Add the date here'), scene('See you there', '')],
    artist: [scene(studio.startFrom[0]?.details.who || 'Your name', 'Live on stage'), scene('Weddings, colleges, companies', ''), scene('Book me on GoArts', '')],
    admin: [scene('Perform more. Get booked.', 'GoArts is for live artists'), scene('Singers, dancers, bands, DJs', ''), scene('Joining is free', '')],
  }[studio.role],
});
