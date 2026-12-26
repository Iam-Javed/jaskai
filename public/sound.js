// Festival sound, made by the browser itself: no audio files. Loaded only when it is needed.
// Two layers on one clock: a short tune, and the sounds of what is on the screen (a rocket, a lamp, a wood fire), each at its
// own moment and from its own side. Strings are modelled as real strings, bells as real bells, all in the echo of one hall.
// Jingle Bells (1857) and Auld Lang Syne are old public tunes. The others are JaskAi's own short phrases in the scale and
// with the instruments of each tradition. No prayers and not the national anthem, out of respect.
const f = n => 440 * 2 ** ((n - 69) / 12), R = (a, b) => a + Math.random() * (b - a); // midi note to hertz, and a random number

/* ---------- recordings made once, before the show, so nothing heavy happens while it plays ---------- */
const kits = new WeakMap();
function kit(x) {
  let k = kits.get(x); if (k) return k; const sr = x.sampleRate, make = (sec, ch, fill) => { const b = x.createBuffer(ch, Math.ceil(sec * sr), sr); for (let c = 0; c < ch; c++) fill(b.getChannelData(c), c); return b; };
  const white = make(2.5, 1, d => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; });
  const hall = make(2.6, 2, d => { let l = 0; for (let i = 0; i < d.length; i++) { const t = i / sr, a = Math.min(.9, .25 + t * .4); l = l * a + (Math.random() * 2 - 1) * (1 - a); d[i] = l * Math.exp(-t * 2.5) * Math.min(1, t * 90); } for (const [t, v] of [[.013, .3], [.029, .22], [.047, .16]]) d[(t + Math.random() * .004) * sr | 0] += v; });
  const crackle = make(5, 2, d => { for (let n = 0; n < 230; n++) { const at = Math.random() * (d.length - 2000) | 0, v = Math.random() ** 3, len = R(40, 420), q = R(.2, .95); let l = 0; for (let i = 0; i < len * 4; i++) { l = l * (1 - q) + (Math.random() * 2 - 1) * q; d[at + i] += l * v * Math.exp(-i / len); } } });
  k = { x, white, hall, crackle, strings: new Map() }; kits.set(x, k); return k;
}
function string(k, n, bright = .5, long = 1) { // a plucked string: a burst of noise going round and round in a loop as long as the note
  const id = n + '/' + bright; if (k.strings.has(id)) return k.strings.get(id); const sr = k.x.sampleRate, b = k.x.createBuffer(1, sr * 2.4 * long | 0, sr), d = b.getChannelData(0), P = sr / f(n), L = Math.floor(P - .5) + 1, frac = P + .5 - L, loop = new Float32Array(L + 1), keep = .9965 ** (110 / f(n) * 1.6 + .4) * (long > 1 ? 1 : .9992); let l = 0;
  for (let i = 0; i <= L; i++) { l = l * (1 - bright) + (Math.random() * 2 - 1) * bright; loop[i] = l; } const hit = Math.floor(L * .18); for (let i = L; i >= hit; i--) loop[i] -= loop[i - hit] * .85; let p = 0, prev = 0, peak = 0;
  for (let i = 0; i < d.length; i++) { const a = loop[p], c = loop[(p + 1) % L], y = a * frac + c * (1 - frac); d[i] = y; loop[p] = (y * .5 + prev * .5) * keep; prev = y; p = (p + 1) % L; peak = Math.max(peak, Math.abs(y)); }
  for (let i = 0; i < d.length; i++) d[i] *= Math.min(1, (d.length - i) / 3000) / (peak || 1); k.strings.set(id, b); return b;
}

/* ---------- instruments: (k = { x, to, white ... }, time, note or hertz, length, loudness) ---------- */
function out(k, pan) { if (!pan || !k.x.createStereoPanner) return k.to; const p = k.x.createStereoPanner(); p.pan.value = pan; p.connect(k.to); return p; }
function tone(k, t, hz, len, v, { type = 'sine', attack = .005, bend = 1, over = .12, vib = 0, low = 0, open = 0, hold = 0, pan = 0 } = {}) {
  const o = k.x.createOscillator(), a = k.x.createGain(); o.type = type; o.frequency.setValueAtTime(hz * bend, t); if (bend !== 1) o.frequency.exponentialRampToValueAtTime(hz, t + Math.min(over, len * .6));
  if (vib) { const w = k.x.createOscillator(), d = k.x.createGain(); w.frequency.value = R(4.900, 5.600); d.gain.setValueAtTime(0, t); d.gain.linearRampToValueAtTime(hz * vib, t + Math.min(.45, len)); w.connect(d).connect(o.frequency); w.start(t); w.stop(t + len + .1); }
  a.gain.setValueAtTime(.0001, t); a.gain.linearRampToValueAtTime(v, t + attack); if (hold) a.gain.setValueAtTime(v, t + Math.max(attack, len * hold)); a.gain.exponentialRampToValueAtTime(.0001, t + len);
  let n = o; if (low) { const q = k.x.createBiquadFilter(); q.type = 'lowpass'; q.frequency.setValueAtTime(open || low, t); if (open) q.frequency.linearRampToValueAtTime(low, t + attack * 2.500); n = o.connect(q); } n.connect(a).connect(out(k, pan)); o.start(t); o.stop(t + len + .05);
}
// air: noise through a filter. shape: [seconds, loudness] points
function air(k, t, len, v, { type = 'bandpass', hz = 1000, to = 0, q = .8, attack = .004, pan = 0, pan2 = null, src = k.white, rate = 1, hold = 0 } = {}) {
  const s = k.x.createBufferSource(), a = k.x.createGain(), b = k.x.createBiquadFilter(); s.buffer = src; s.loop = true; s.playbackRate.value = rate; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(hz, t); if (to) b.frequency.exponentialRampToValueAtTime(to, t + len);
  a.gain.setValueAtTime(.0001, t); a.gain.exponentialRampToValueAtTime(Math.max(v, .0002), t + attack); if (hold) a.gain.setValueAtTime(v, t + len * hold); a.gain.exponentialRampToValueAtTime(.0001, t + len); let end = k.to; if (k.x.createStereoPanner && (pan || pan2 !== null)) { const p = k.x.createStereoPanner(); p.pan.setValueAtTime(pan, t); if (pan2 !== null) p.pan.linearRampToValueAtTime(pan2, t + len); p.connect(k.to); end = p; }
  s.connect(b).connect(a).connect(end); s.start(t, Math.random() * (src.duration - .1)); s.stop(t + len + .02);
}
function pluck(k, t, n, len, v, { bright = .5, pan = 0, low = 0, long = 1 } = {}) { const s = k.x.createBufferSource(), a = k.x.createGain(); s.buffer = string(k, n, bright, long); a.gain.setValueAtTime(v, t); a.gain.setValueAtTime(v, t + len); a.gain.setTargetAtTime(0, t + len, .22); let o = s; if (low) { const q = k.x.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = low; o = s.connect(q); } o.connect(a).connect(out(k, pan)); s.start(t); s.stop(t + len + 1.400); }
// how a struck bell really rings: a hum below, a minor third, and high parts that die first
const BELL = [[.5, .22, 1.500], [1, .6, 1], [1.183, .20, .8], [1.506, .16, .7], [2, .34, .62], [2.514, .10, .4], [3.011, .10, .3], [4.166, .06, .2], [5.433, .035, .12]];
const I = {
  bell(k, t, n, len, v) { const d = Math.max(1.100, len * 3), p = R(-.25, .25); for (const [m, a, q] of [[1, .62, 1], [2.756, .20, .42], [5.404, .07, .18], [1.003, .22, .9], [8.930, .02, .08]]) tone(k, t, f(n) * m, d * q, v * .5 * a, { attack: .002, pan: p }); air(k, t, .012, v * .05, { hz: 5200, q: 1 }); },
  pluck(k, t, n, len, v) { pluck(k, t, n, Math.max(.5, len * 1.300), v * .62, { bright: .62, pan: -.18 }); pluck(k, t + .009, n + 12, len, v * .16, { bright: .4, pan: .25 }); pluck(k, t + .004, n - 12, len * 1.500, v * .16, { bright: .3 }); },
  flute(k, t, n, len, v) { const o = { attack: .07, bend: R(.955, .985), over: .09, vib: .007, hold: .78 }; tone(k, t, f(n), len * 1.120, v * .46, o); tone(k, t, f(n) * 2, len * 1.060, v * .09, o); tone(k, t, f(n) * 3, len, v * .035, o); air(k, t, len, v * .07, { hz: f(n) * 2.020, q: 5, attack: .04, hold: .7 }); air(k, t, .07, v * .06, { hz: 3400, q: .8, attack: .015 }); },
  pipe(k, t, n, len, v) { const o = { type: 'sawtooth', attack: .03, bend: R(.92, .97), over: .08, vib: .011, open: 900, hold: .82 }; tone(k, t, f(n), len * 1.080, v * .20, { ...o, low: 2500 }); tone(k, t + .006, f(n) * 1.004, len * 1.080, v * .15, { ...o, low: 1700, pan: .25 }); tone(k, t, f(n) / 2, len, v * .07, { ...o, low: 900, pan: -.3 }); air(k, t, len * .9, v * .02, { hz: 2800, q: 2, attack: .03, hold: .7 }); },
  brass(k, t, n, len, v) { for (const [m, a, p] of [[1, .22, -.3], [1.004, .18, .3], [.5, .14, 0], [1.500, .05, .1]]) tone(k, t + R(0, .012), f(n) * m, len * 1.040, v * a, { type: 'sawtooth', attack: .045, open: 350, low: 1900, vib: .003, hold: .8, pan: p }); },
  reed(k, t, n, len, v) { for (const [m, a, p] of [[1, .15, -.2], [1.004, .13, .2], [2, .06, 0], [.5, .08, 0]]) tone(k, t, f(n) * m, len * 1.080, v * a, { type: 'sawtooth', attack: .08, open: 600, low: 1500, hold: .85, pan: p }); },
};
const D = { // drums and small percussion
  B(k, t, v) { tone(k, t, 58, .5, v * .95, { bend: 1.900, over: .07, attack: .002 }); tone(k, t, 121, .22, v * .28, { bend: 1.300, attack: .002 }); air(k, t, .05, v * .22, { type: 'lowpass', hz: 1100 }); }, // deep side of a dhol
  t(k, t, v) { for (const [h, a, d] of [[335, .30, .13], [532, .20, .09], [716, .12, .07]]) tone(k, t, h * R(.985, 1.015), d, v * a, { bend: 1.120, over: .02, attack: .001, pan: .2 }); air(k, t, .03, v * .30, { hz: 2900, q: .9, pan: .2 }); }, // stick side
  k(k, t, v) { for (const [h, a] of [[1240, .22], [2090, .16], [3310, .08]]) tone(k, t, h * R(.97, 1.03), .055, v * a, { attack: .001, pan: R(-.5, .5) }); air(k, t, .018, v * .3, { hz: 3600, q: 1.500 }); }, // wooden sticks
  s(k, t, v) { air(k, t, .13, v * .20, { hz: 3400, q: .5 }); tone(k, t, 186, .09, v * .20, { bend: 1.250, over: .03, attack: .001 }); }, // snare
  j(k, t, v) { for (let i = 0; i < 4; i++) { const at = t + R(0, .022); tone(k, at, R(4300, 7600), R(.05, .16), v * .030, { attack: .001, pan: R(-.6, .6) }); } air(k, t, .06, v * .05, { type: 'highpass', hz: 7500 }); }, // sleigh bells
  T(k, t, v) { for (const [m, a, d] of BELL) tone(k, t, 523 * m * R(.999, 1.001), 3.200 * d, v * .32 * a, { attack: .002 }); air(k, t, .02, v * .08, { hz: 4200 }); }, // temple bell
  c(k, t, v) { for (const [m, a] of [[1, .20], [2, .10], [3, .04]]) tone(k, t, 311 * m, 1.900, v * a, { type: m === 1 ? 'triangle' : 'sine', attack: .35, bend: .82, over: .3, low: 1400, vib: .004, hold: .7 }); air(k, t, 1.700, v * .05, { hz: 700, q: 1, attack: .3, hold: .6 }); }, // conch
};

/* ---------- the sounds of the show: (k, time, cue). pan is where it happens, v how big it is ---------- */
const E = {
  light(k, t, { pan, v }) { air(k, t, .26, v * .22, { hz: 1400, to: 480, q: .7, attack: .05, pan }); air(k, t, .35, v * .34, { src: k.crackle, type: 'highpass', hz: 2500, pan }); tone(k, t + .04, f(84 + [0, 4, 7, 11, 12][R(0, 5) | 0]), 1.300, v * .05, { attack: .004, pan }); },
  bell(k, t, { pan, v }) { for (const [m, a, d] of BELL) tone(k, t, 659 * m, 3.600 * d, v * .15 * a, { attack: .002, pan: pan * .6 }); },
  rise(k, t, { pan, v }) { air(k, t, .12, v * .18, { type: 'lowpass', hz: 900, pan }); air(k, t, 1.150, v * .11, { hz: 700, to: 3000, q: 1.100, attack: .06, pan, pan2: pan * .7, hold: .3 }); tone(k, t + .08, 1150, .95, v * .010, { bend: 1.700, over: .9, attack: .1, vib: .012, pan }); },
  boom(k, t, { pan, v }) { t += .10; tone(k, t, 41, .9, v * .75, { bend: 2.500, over: .09, attack: .002, pan: pan * .4 }); air(k, t, .10, v * .42, { type: 'lowpass', hz: 2600, pan }); air(k, t + .01, 1.300, v * .42, { type: 'lowpass', hz: 620, to: 90, q: .3, pan: pan * .6 }); air(k, t + .35, 1.500, v * .10, { src: k.crackle, type: 'highpass', hz: 2200, attack: .3, pan }); },
  crack(k, t, o) { E.boom(k, t, { ...o, v: o.v * .8 }); air(k, t + .45, 1.500, o.v * .75, { src: k.crackle, type: 'highpass', hz: 1500, rate: 1.250, attack: .15, pan: o.pan }); },
  fountain(k, t, { pan, v }) { air(k, t, 4.600, v * .055, { type: 'highpass', hz: 3300, q: .4, attack: 1.200, hold: .7, pan }); air(k, t, 4.600, v * .035, { hz: 900, q: .6, attack: 1.400, hold: .7, pan }); air(k, t + .2, 4.400, v * .26, { src: k.crackle, type: 'highpass', hz: 1800, attack: .8, hold: .8, pan }); },
  fire(k, t, { pan, v, len = 8 }) { air(k, t, len, v * .11, { type: 'lowpass', hz: 340, q: .3, attack: 1.500, hold: .8, pan }); air(k, t, len, v * .025, { hz: 1500, q: .4, attack: 2, hold: .8, pan }); air(k, t, len, v * .42, { src: k.crackle, hz: 1700, q: .4, rate: .8, attack: 1.200, hold: .85, pan }); },
  wind(k, t, { pan, v }) { air(k, t, 2.600, v * .15, { hz: 380, to: 950, q: 1.200, attack: 1, pan, pan2: -pan * .3 }); for (let i = 0; i < 5; i++) air(k, t + .5 + i * R(.07, .11),   .05, v * .07, { hz: 1500, q: .7, attack: .012, pan }); },
  puff(k, t, { pan, v }) { tone(k, t, 70, .28, v * .48, { bend: 1.900, over: .06, pan }); air(k, t, .9, v * .30, { hz: 850, to: 260, q: .5, attack: .02, pan }); air(k, t + .05, 1.700, v * .035, { type: 'highpass', hz: 4200, attack: .25, pan }); },
  jet(k, t, { v }) { air(k, t, 4.600, v * .55, { type: 'lowpass', hz: 1300, to: 220, q: .4, attack: 1.900, pan: -1, pan2: 1 }); air(k, t, 4.200, v * .06, { hz: 2600, to: 800, q: 1.500, attack: 1.600, pan: -1, pan2: 1 }); },
  shimmer(k, t, { v }) { for (let i = 0; i < 34; i++) { const a = i / 34; tone(k, t + a * 3.400 + R(0, .05), f(79 + [0, 2, 4, 7, 9, 12, 14, 16][R(0, 8) | 0]), R(.6, 1.500), v * R(.02, .055), { attack: .002, pan: a * 1.600 - .8 }); } air(k, t, 3.600, v * .03, { type: 'highpass', hz: 6000, attack: .8, hold: .6, pan: -.8, pan2: .8 }); },
  sticks(k, t, { v }) { D.k(k, t, v); D.k(k, t + .2, v * .8); D.k(k, t + .4, v); },
  arrow(k, t, { v }) { pluck(k, t, 38, .5, v * .5, { bright: .3, pan: -.8 }); air(k, t + .05, 1.750, v * .16, { hz: 1500, to: 480, q: .9, attack: .12, pan: -.9, pan2: .6, hold: .5 }); air(k, t + .05, 1.800, v * .4, { src: k.crackle, hz: 1600, q: .4, attack: .1, hold: .7, pan: -.9, pan2: .6 }); },
};

/* ---------- tunes. "4:2" is scale step 4 held for 2 beats, "-" is a rest. Beats: one letter per half beat. ---------- */
const MAJOR = [0, 2, 4, 5, 7, 9, 11], MOHANAM = [0, 2, 4, 7, 9], HAMSA = [0, 2, 4, 7, 11], MADHYA = [0, 2, 5, 7, 10], KAFI = [0, 2, 3, 5, 7, 9, 10], HIJAZ = [0, 1, 4, 5, 7, 8, 10], YAMAN = [0, 2, 4, 6, 7, 9, 11];
const FANFARE = { bpm: 126, key: 60, scale: MAJOR, with: 'brass', play: '1:.5 1:.5 3:1 5:1 3:.5 5:.5 8:2 5:.5 5:.5 8:1 5:1 3:.5 5:.5 8:3', drum: 'sssss.s.s.s.B.s.sssss.s.s.s.B...B.....' };
const OUD = { bpm: 92, key: 62, scale: HIJAZ, with: 'pluck', play: '1:.5 2:.5 3:1 4:.5 3:.5 2:1 3:.5 4:.5 5:1 6:.5 5:.5 4:.5 3:.5 2:1 1:2', drum: '', soft: 1.3 };
export const TUNES = {
  christmas: { soft: 1.2, bpm: 208, key: 72, scale: MAJOR, with: 'bell', play: '3 3 3:2 3 3 3:2 3 5 1:1.5 2:.5 3:4 4 4 4:1.5 4:.5 4 3 3 3:.5 3:.5 3 2 2 3 2:2 5:2', drum: 'j.'.repeat(32) },
  newyear: { soft: 1.25, bpm: 104, key: 65, scale: MAJOR, with: 'bell', play: '-2:1 1:1.5 1:.5 1:1 3:1 2:1.5 1:.5 2:1 3:1 1:1.5 1:.5 3:1 5:1 6:3', drum: '......................R......R..' },
  sankranti: { bpm: 132, key: 62, scale: MOHANAM, with: 'pipe', play: '1:.5 2:.5 3:1 5:.5 4:.5 3:1 2:.5 3:.5 4:1 5:.5 6:1.5 5:.5 4:.5 3:.5 2:.5 3:1 1:2', drum: 'B.ttB.t.B.ttBtttB.ttB.t.BtBtB.' },
  republic: FANFARE, independence: FANFARE,
  holi: { soft: 1.2, bpm: 138, key: 62, scale: KAFI, with: 'pluck', play: '5:.5 5:.5 6:.5 5:.5 4:1 3:1 4:.5 5:.5 4:.5 3:.5 2:1 1:1 3:.5 4:.5 5:1 4:.5 3:.5 2:.5 3:.5 1:2', drum: 'B.tBt.BtB.tBt.BtB.tBt.BtB.tBtBB.' },
  ugadi: { bpm: 120, key: 62, scale: MADHYA, with: 'pipe', play: '1:1 2:.5 3:.5 4:1 5:.5 4:.5 6:1.5 5:.5 4:.5 3:.5 2:1 3:.5 4:.5 3:.5 2:.5 1:2', drum: 'B.t.BttB.t.tB.t.BttBttB.B.' },
  ramzan: OUD, eid: { ...OUD, bpm: 104, key: 64, with: 'pluck', drum: 'B..tB.t.B..tB.t.B..tB.t.' }, bakrid: { ...OUD, bpm: 98, key: 63 },
  vishu: { soft: 0.5, bpm: 126, key: 64, scale: MOHANAM, with: 'flute', play: '3:.5 4:.5 5:1 4:.5 3:.5 2:1 3:.5 2:.5 1:1 2:.5 3:.5 5:1.5 6:.5 5:1 4:.5 3:.5 1:2', drum: 'B.ttB.ttB.ttBtttB.ttB.ttBtB.' },
  rakhi: { soft: 1.25, bpm: 108, key: 67, scale: YAMAN, with: 'bell', play: '3:.5 5:.5 6:1 5:.5 4:.5 3:1 2:.5 3:.5 5:1 3:.5 2:.5 1:1 7:.5 8:2.5', drum: '........k...k...k...k...' },
  janmashtami: { soft: 0.52, bpm: 84, key: 69, scale: MOHANAM, with: 'flute', play: '3:.5 2:.5 3:1 4:.5 5:.5 6:1.5 5:.5 4:.5 3:.5 2:.5 3:.5 1:2.5', drum: 'B...t...B...t.t.B...' },
  onam: { soft: 0.5, bpm: 144, key: 62, scale: MOHANAM, with: 'flute', play: '1:.5 1:.5 3:1 3:.5 4:.5 5:1 4:.5 3:.5 2:1 3:.5 2:.5 1:1 3:.5 4:.5 5:.5 6:.5 5:1 3:1 1:2', drum: 'BttBttBtBttBttBtBttBttBtBtBtB.' },
  ganesh: { bpm: 140, key: 62, scale: HAMSA, with: 'pipe', play: '-:2 1:.5 2:.5 3:1 4:.5 3:.5 5:1 6:1.5 5:.5 4:.5 3:.5 2:.5 3:.5 1:2.5', drum: 'BBttBBttB.tBttB.tBttB.tBttBBtttt', extra: 'T.......................T.......' },
  navratri: { soft: 1.3, bpm: 150, key: 64, scale: KAFI, with: 'pluck', play: '5:.5 5:.5 6:.5 5:1 4:.5 3:.5 4:.5 5:.5 4:1 3:.5 2:.5 3:.5 4:.5 3:1 2:.5 1:.5 2:.5 3:.5 1:1.5', drum: 'B.tk.tB.tk.tB.tk.tB.tk.tB.tk.t' },
  dussehra: { soft: 1.1, bpm: 144, key: 57, scale: MADHYA, with: 'pipe', play: '-:4 1:.5 3:.5 4:1 5:.5 4:.5 6:1.5 5:.5 4:.5 3:.5 1:2', drum: 'c.......BttBttBtBttBttBtBBttB.B.', extra: 'T...............T...........T...' },
  diwali: { soft: 1.25, bpm: 112, key: 69, scale: HAMSA, with: 'bell', play: '1:.5 3:.5 4:.5 6:.5 5:1 4:.5 3:.5 2:.5 3:.5 4:.5 5:.5 6:1 8:.5 7:.5 6:3', drum: '....R.......X...R...X.R.' },
  gurpurab: { bpm: 88, key: 62, scale: MAJOR, with: 'reed', play: '1:1 2:.5 3:.5 5:1 4:.5 3:.5 2:1 3:.5 2:.5 1:2.5', drum: 'B.tkB.t.B.tkB.t.', soft: .85 },
};
// one hall for everything: the direct sound and its echo
function room(x, to) { const k = kit(x), dry = x.createGain(), send = x.createGain(), rev = x.createConvolver(), warm = x.createBiquadFilter(); rev.buffer = k.hall; warm.type = 'highshelf'; warm.frequency.value = 5200; warm.gain.value = -4; send.gain.value = .55; dry.connect(warm).connect(to); dry.connect(send).connect(rev).connect(to); return { ...k, to: dry }; }
const LEVEL = { ramzan: 1.500, bakrid: 1.500, christmas: 1.250, republic: 1.200, independence: 1.200, rakhi: 1.200, gurpurab: 1.250, newyear: 1.100, diwali: 1.100, holi: .85, eid: .85 }; // how loud each tune is, so all festivals sound equally loud
// Puts a whole tune on the clock. Returns its length in seconds. Also used by the test, which renders it without a speaker.
export function score(x, to, id, at = 0) {
  const s = TUNES[id]; if (!s) return 0; const beat = 60 / s.bpm, gain = x.createGain(), k = room(x, gain); gain.gain.value = (s.soft || 1) * (LEVEL[id] || 1); gain.connect(to);
  const step = v => { const i = v > 0 ? v - 1 : v; return s.key + s.scale[((i % s.scale.length) + s.scale.length) % s.scale.length] + 12 * Math.floor(i / s.scale.length); };
  let t = at + .05, n = 0; for (const w of s.play.split(' ')) { const [a, b] = w.split(':'), len = (+b || 1) * beat; if (a !== '-') I[s.with](k, t + R(0, .012), step(+a), len, .8 * (n++ % 4 ? R(.78, .92) : 1)); t += len; } // small differences in time and force, like a hand
  for (const line of [s.drum, s.extra || '']) [...line].forEach((c, i) => { if (D[c] && at + .05 + i * beat / 2 < t) D[c](k, at + .05 + i * beat / 2 + R(0, .007), (i % 4 ? .46 : .66) * R(.88, 1.08)); });
  return t - at + 2.200;
}
// The sounds of the show. from: how much of it has already passed
export function effects(x, to, cues, at = 0, from = 0) { const g = x.createGain(), k = room(x, g); g.gain.value = .9; g.connect(to); let end = 0; for (const c of cues) { if (c.t < from - .05 || !E[c.s]) continue; E[c.s](k, at + Math.max(0, c.t - from), c); end = Math.max(end, c.t - from + 3); } return end; }
let ctx = null, main = null, ends = 0, waiting = null;
const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
// Works out the strings and the echo ahead of time.
export function prepare(id) { const s = TUNES[id]; if (!Ctx || !s) return; ctx ??= new Ctx(); const k = kit(ctx); if (s.with === 'pluck') for (const w of s.play.split(' ')) { const v = +w.split(':')[0]; if (!v) continue; const i = v - 1, n = s.key + s.scale[i % s.scale.length] + 12 * Math.floor(i / s.scale.length); string(k, n, .62); string(k, n + 12, .4); string(k, n - 12, .3); } }
export function hush() { waiting?.(); waiting = null; if (!main) return; const t = ctx.currentTime, m = main; main = null; clearTimeout(ends); m.gain.cancelScheduledValues(t); m.gain.setTargetAtTime(0, t, .09); setTimeout(() => m.disconnect(), 700); setTimeout(() => { if (!main) ctx.suspend().catch(() => {}); }, 800); }
export function mix(x, to, id, cues, at, from = 0) { const lim = x.createDynamicsCompressor(); lim.threshold.value = -12; lim.ratio.value = 5; lim.attack.value = .004; lim.release.value = .22; lim.connect(to); const tune = x.createGain(); tune.gain.value = cues.length ? .62 : 1; tune.connect(lim); const a = from < 1.500 ? score(x, tune, id, at) : 0; return Math.max(a, effects(x, lim, cues, at, from)); }
function start(id, show) { main = ctx.createGain(); main.gain.value = 1.150; main.connect(ctx.destination); const len = mix(ctx, main, id, show?.cues || [], ctx.currentTime + .03, show?.at() || 0); clearTimeout(ends); ends = setTimeout(hush, len * 1000 + 300); }
// Browsers allow sound only after a touch. If it is not allowed yet, the sound joins the show at the first tap.
export async function play(id, { skip = '', show = null } = {}) {
  if (!Ctx || !TUNES[id]) return 'none'; hush(); ctx ??= new Ctx(); ctx.resume().catch(() => {}); for (let i = 0; i < 6 && ctx.state !== 'running'; i++) await new Promise(r => setTimeout(r, 50));
  if (ctx.state === 'running') { start(id, show); return 'playing'; }
  const wait = show ? Math.max(0, show.len - 2) * 1000 : 120_000, go = async e => { if (skip && e.target.closest?.(skip)) return off(); off(); await ctx.resume().catch(() => {}); if (ctx.state === 'running') start(id, show); }, off = () => { for (const n of ['pointerup', 'keydown']) removeEventListener(n, go, true); clearTimeout(late); if (waiting === off) waiting = null; }, late = setTimeout(() => off(), wait);
  for (const n of ['pointerup', 'keydown']) addEventListener(n, go, true); waiting = off; return 'waiting';
}
