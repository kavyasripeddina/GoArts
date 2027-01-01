// Background music made by GoArts in the browser, so nobody has to worry about music rights
export const TUNES = [
  { id: 'dance', label: 'Dance' },
  { id: 'wedding', label: 'Wedding' },
  { id: 'folk', label: 'Dhol and folk' },
  { id: 'cinema', label: 'Film trailer' },
  { id: 'lounge', label: 'Calm lounge' },
];
const RATE = 48000;
const hz = (note) => 440 * 2 ** ((note - 69) / 12);

function kit(ctx, out) {
  const noise = ctx.createBuffer(1, RATE, RATE);
  const data = noise.getChannelData(0);
  let seed = 7;
  for (let i = 0; i < RATE; i += 1) { seed = (seed * 16807) % 2147483647; data[i] = (seed / 1073741823.5) - 1; }
  const env = (t, peak, length, attack = 0.004) => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(length, attack + 0.01));
    g.connect(out);
    return g;
  };
  const tone = (type, freq, t, length, to) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.connect(to);
    o.start(t);
    o.stop(t + length + 0.05);
    return o;
  };
  return {
    drum: (t, from, to, peak, length) => tone('sine', from, t, length, env(t, peak, length)).frequency.exponentialRampToValueAtTime(to, t + length * 0.6),
    hiss: (t, freq, peak, length, type = 'highpass') => {
      const s = ctx.createBufferSource();
      const f = ctx.createBiquadFilter();
      s.buffer = noise;
      f.type = type;
      f.frequency.value = freq;
      s.connect(f).connect(env(t, peak, length));
      s.start(t, (t * 0.37) % 0.5);
      s.stop(t + length + 0.05);
    },
    pluck: (t, note, peak, length, type = 'triangle') => {
      const g = env(t, peak, length);
      tone(type, hz(note), t, length, g);
      const soft = ctx.createGain();
      soft.gain.value = 0.3;
      soft.connect(g);
      tone('sine', hz(note + 12), t, length, soft);
    },
    pad: (t, notes, peak, length) => {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(500, t);
      f.frequency.linearRampToValueAtTime(1400, t + length * 0.6);
      f.connect(env(t, peak, length, length * 0.35));
      notes.forEach((n) => [-4, 4].forEach((cents) => { tone('sawtooth', hz(n), t, length, f).detune.value = cents; }));
    },
  };
}

// Each plays one bar of four beats. `b` is the length of a beat in seconds.
const BARS = {
  dance: {
    bpm: 124, play: (k, t, b, bar) => {
      const root = [57, 53, 60, 55][bar % 4];
      const chord = [0, bar % 4 === 0 ? 3 : 4, 7];
      for (let i = 0; i < 4; i += 1) { k.drum(t + i * b, 150, 45, 0.85, 0.28); k.hiss(t + (i + 0.5) * b, 8000, 0.16, 0.07); k.pluck(t + (i + 0.5) * b, root - 24, 0.4, b * 0.45, 'sawtooth'); }
      [1, 3].forEach((i) => k.hiss(t + i * b, 1600, 0.32, 0.16, 'bandpass'));
      if (bar > 1) for (let i = 0; i < 16; i += 1) if ([0, 3, 6, 8, 11, 14].includes(i)) k.pluck(t + (i * b) / 4, root + 12 + chord[i % 3], 0.17, 0.22, 'square');
      k.pad(t, chord.map((c) => root + c), 0.05, b * 4);
    },
  },
  wedding: {
    bpm: 92, play: (k, t, b, bar) => {
      const tune = [[74, 76, 78, 81, 83, 81, 78, 76], [78, 81, 83, 86, 83, 81, 78, 74], [71, 74, 76, 78, 81, 78, 76, 74], [76, 78, 76, 74, 71, 69, 71, 74]][bar % 4];
      tune.forEach((n, i) => { k.pluck(t + (i * b) / 2, n, 0.26, 0.9); if (i % 2 === 0) k.pluck(t + (i * b) / 2 + 0.05, n + 12, 0.07, 0.6); });
      k.pad(t, [[50, 57, 62], [47, 54, 59], [43, 50, 55], [45, 52, 57]][bar % 4], 0.07, b * 4);
      [0, 1.5, 2, 3].forEach((i) => k.drum(t + i * b, 130, 70, 0.4, 0.3));
      [0.5, 1, 2.5, 3.5].forEach((i) => k.drum(t + i * b, 420, 330, 0.16, 0.09));
    },
  },
  folk: {
    bpm: 138, play: (k, t, b, bar) => {
      [0, 1.66, 2, 3.66].forEach((i) => k.drum(t + i * b, 120, 55, 0.85, 0.26));
      [0.66, 1, 1.33, 2.66, 3, 3.33].forEach((i) => { k.drum(t + i * b, 520, 380, 0.3, 0.07); k.hiss(t + i * b, 2800, 0.13, 0.05, 'bandpass'); });
      [0, 1, 2, 3].forEach((i) => k.hiss(t + i * b, 9000, 0.12, 0.05));
      if (bar > 0) [[72, 74, 76, 79], [76, 74, 72, 69], [72, 76, 79, 81], [79, 76, 74, 72]][bar % 4].forEach((n, i) => { k.pluck(t + i * b, n, 0.2, 0.3, 'sawtooth'); k.pluck(t + (i + 0.66) * b, n, 0.12, 0.16, 'sawtooth'); });
    },
  },
  cinema: {
    bpm: 78, play: (k, t, b, bar) => {
      const root = [45, 41, 48, 43][bar % 4];
      k.pad(t, [root, root + 7, root + 12, root + (bar % 4 === 0 ? 15 : 16)], 0.12, b * 4.2);
      k.drum(t, 90, 32, 1, 0.9);
      if (bar % 2) k.drum(t + b * 2.5, 90, 36, 0.7, 0.6);
      for (let i = 0; i < 8; i += 1) k.pluck(t + (i * b) / 2, root + 24 + [0, 7, 12, 7][i % 4], 0.1 + Math.min(bar, 6) * 0.015, 0.35);
    },
  },
  lounge: {
    bpm: 84, play: (k, t, b, bar) => {
      const chord = [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [55, 59, 62, 65]][bar % 4];
      [0, 1.5, 2.75].forEach((i) => chord.forEach((n, j) => k.pluck(t + i * b + j * 0.012, n + 12, 0.1, 1.1, 'sine')));
      k.pluck(t, chord[0] - 12, 0.4, b * 1.4, 'sine');
      k.pluck(t + b * 2, chord[0] - 5, 0.3, b * 1.2, 'sine');
      [0, 2].forEach((i) => k.drum(t + i * b, 110, 50, 0.4, 0.2));
      for (let i = 0; i < 8; i += 1) k.hiss(t + (i * b) / 2, 9000, i % 2 ? 0.07 : 0.035, 0.05);
      [1, 3].forEach((i) => k.hiss(t + i * b, 3000, 0.09, 0.08, 'bandpass'));
    },
  },
};

const made = new Map();
function makeTune(id, seconds) {
  const key = `${id}:${seconds}`;
  if (!made.has(key)) {
    const ctx = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE);
    const squash = ctx.createDynamicsCompressor();
    const level = ctx.createGain();
    level.gain.value = 0.75;
    squash.connect(level).connect(ctx.destination);
    const k = kit(ctx, squash);
    const { bpm, play } = BARS[id];
    const beat = 60 / bpm;
    for (let bar = 0; bar * beat * 4 < seconds; bar += 1) play(k, bar * beat * 4, beat, bar);
    if (made.size > 8) made.clear();
    made.set(key, ctx.startRendering());
  }
  return made.get(key);
}

/**
 * The whole soundtrack of a reel, or null when it is silent.
 * music: { tune } or { buffer, from }, clips: [{ buffer, at, from, seconds }]
 */
export async function makeSoundtrack({ seconds, music, volume = 0.8, clips = [] }) {
  const buffer = music?.tune ? await makeTune(music.tune, seconds) : music?.buffer;
  if (!buffer && !clips.length) return null;
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE);
  if (buffer) {
    const s = ctx.createBufferSource();
    const g = ctx.createGain();
    s.buffer = buffer;
    s.loop = true;
    g.gain.setValueAtTime(volume, 0);
    // Quieter while a clip is heard
    clips.forEach((c) => { g.gain.setTargetAtTime(volume * 0.3, c.at, 0.15); g.gain.setTargetAtTime(volume, c.at + c.seconds, 0.2); });
    const end = ctx.createGain();
    end.gain.setValueAtTime(1, Math.max(0, seconds - 1.2));
    end.gain.linearRampToValueAtTime(0, seconds);
    s.connect(g).connect(end).connect(ctx.destination);
    s.start(0, Math.min(music.from || 0, Math.max(0, buffer.duration - 0.1)));
  }
  clips.forEach((c) => {
    const s = ctx.createBufferSource();
    s.buffer = c.buffer;
    s.connect(ctx.destination);
    s.start(c.at, Math.min(c.from || 0, c.buffer.duration), c.seconds);
  });
  return ctx.startRendering();
}
