// Short festival music, played by the browser itself: no audio files. Loaded only when it is needed.
// Jingle Bells (1857) and Auld Lang Syne are old public tunes. The others are JaskAi's own short phrases in the scale and
// with the instruments of each tradition. No prayers and not the national anthem, out of respect.
const f = n => 440 * 2 ** ((n - 69) / 12); // midi note to hertz

/* ---------- instruments: (k = { x: context, to: output, noise }, time, note or hertz, length, loudness) ---------- */
function tone(k, t, hz, len, v, { type = 'sine', attack = .005, bend = 1, vib = 0, low = 0, hold = 0 } = {}) {
  const o = k.x.createOscillator(), a = k.x.createGain(); o.type = type; o.frequency.setValueAtTime(hz * bend, t); if (bend !== 1) o.frequency.exponentialRampToValueAtTime(hz, t + Math.min(.12, len * .5));
  if (vib) { const w = k.x.createOscillator(), d = k.x.createGain(); w.frequency.value = 5.500; d.gain.setValueAtTime(0, t); d.gain.linearRampToValueAtTime(hz * vib, t + Math.min(.3, len)); w.connect(d).connect(o.frequency); w.start(t); w.stop(t + len + .1); }
  a.gain.setValueAtTime(.0001, t); a.gain.linearRampToValueAtTime(v, t + attack); if (hold) a.gain.setValueAtTime(v, t + Math.max(attack, len * hold)); a.gain.exponentialRampToValueAtTime(.0001, t + len);
  let n = o; if (low) { const q = k.x.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = low; n = o.connect(q); } n.connect(a).connect(k.to); o.start(t); o.stop(t + len + .05);
}
function hiss(k, t, len, v, { type = 'highpass', hz = 6000, q = .7, to = 0 } = {}) {
  const s = k.x.createBufferSource(), a = k.x.createGain(), b = k.x.createBiquadFilter(); s.buffer = k.noise; s.loop = true; b.type = type; b.frequency.setValueAtTime(hz, t); if (to) b.frequency.exponentialRampToValueAtTime(to, t + len); b.Q.value = q;
  a.gain.setValueAtTime(v, t); a.gain.exponentialRampToValueAtTime(.0001, t + len); s.connect(b).connect(a).connect(k.to); s.start(t, Math.random()); s.stop(t + len + .02);
}
const I = {
  bell(k, t, n, len, v) { [[1, 1, 1], [2, .5, .7], [3.010, .28, .45], [4.200, .14, .3]].forEach(([m, a, d]) => tone(k, t, f(n) * m, Math.max(.35, len * 2.200) * d, v * .5 * a)); },
  pluck(k, t, n, len, v) { tone(k, t, f(n), Math.max(.35, len * 1.500), v * .55, { type: 'triangle', bend: .97 }); tone(k, t, f(n) * 2, Math.max(.2, len * .7), v * .2, { type: 'sawtooth', low: 2600 }); },
  flute(k, t, n, len, v) { tone(k, t, f(n), len * 1.080, v * .55, { attack: .05, bend: .985, vib: .008, hold: .75 }); tone(k, t, f(n) * 2, len, v * .09, { attack: .06, hold: .7 }); hiss(k, t, len * .8, v * .03, { type: 'bandpass', hz: f(n) * 2, q: 2 }); },
  pipe(k, t, n, len, v) { tone(k, t, f(n), len * 1.050, v * .3, { type: 'sawtooth', attack: .025, bend: .95, vib: .012, low: 3200, hold: .8 }); tone(k, t, f(n) * 2, len, v * .1, { type: 'square', attack: .03, bend: .96, vib: .012, low: 4200, hold: .8 }); },
  brass(k, t, n, len, v) { tone(k, t, f(n), len * 1.020, v * .34, { type: 'sawtooth', attack: .03, low: 1900, hold: .8 }); tone(k, t, f(n) * 1.004, len, v * .2, { type: 'sawtooth', attack: .04, low: 1500, hold: .8 }); },
  reed(k, t, n, len, v) { for (const m of [1, 1.003, 2]) tone(k, t, f(n) * m, len * 1.050, v * (m === 2 ? .08 : .16), { type: 'square', attack: .06, low: 1800, hold: .85 }); },
};
const D = { // drums
  B(k, t, v) { tone(k, t, 62, .38, v, { bend: 2.300 }); hiss(k, t, .04, v * .2, { type: 'lowpass', hz: 900 }); }, // deep side of a dhol
  t(k, t, v) { tone(k, t, 310, .1, v * .4, { type: 'triangle', bend: 1.300 }); hiss(k, t, .06, v * .28, { type: 'bandpass', hz: 2400 }); }, // stick side
  k(k, t, v) { hiss(k, t, .035, v * .5, { type: 'bandpass', hz: 3200, q: 3 }); tone(k, t, 900, .05, v * .16, { type: 'triangle' }); }, // wooden sticks
  s(k, t, v) { hiss(k, t, .1, v * .3, { type: 'bandpass', hz: 3800, q: .5 }); tone(k, t, 190, .07, v * .16, { type: 'triangle' }); }, // snare
  j(k, t, v) { hiss(k, t, .09, v * .16, { hz: 8500 }); for (const h of [5200, 6700, 7900]) tone(k, t, h, .13, v * .035); }, // sleigh bells
  T(k, t, v) { for (const [h, a, d] of [[523, .3, 2], [1318, .16, 1.300], [2093, .1, .8], [3200, .05, .4]]) tone(k, t, h, d, v * a); }, // temple bell
  c(k, t, v) { tone(k, t, 330, 1.500, v * .3, { type: 'sawtooth', attack: .3, bend: .8, low: 1200, vib: .004, hold: .7 }); }, // conch
  R(k, t, v) { tone(k, t, 1900, .55, v * .07, { bend: .35, attack: .05 }); D.X(k, t + .6, v); }, // a rocket going up, then its burst
  X(k, t, v) { hiss(k, t, .7, v * .5, { type: 'lowpass', hz: 1500, to: 200 }); for (let i = 0; i < 16; i++) hiss(k, t + .08 + Math.random() * .8, .03, v * .14 * Math.random() + .01, { type: 'bandpass', hz: 2500 + Math.random() * 4000, q: 2 }); }, // burst and crackle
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
// Puts a whole tune on the clock. Returns its length in seconds. Also used by the test, which renders it without a speaker.
export function score(x, out, id, at = 0) {
  const s = TUNES[id]; if (!s) return 0; const beat = 60 / s.bpm, n = x.createBuffer(1, x.sampleRate, x.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const dry = x.createGain(), wet = x.createDelay(1), echo = x.createGain(), k = { x, to: dry, noise: n }; wet.delayTime.value = .17; echo.gain.value = .24; dry.connect(out); dry.connect(wet).connect(echo).connect(out); echo.connect(wet); dry.gain.value = s.soft || 1; // evens out how loud the tunes are
  const step = v => { const i = v > 0 ? v - 1 : v; return s.key + s.scale[((i % s.scale.length) + s.scale.length) % s.scale.length] + 12 * Math.floor(i / s.scale.length); };
  let t = at + .05; for (const w of s.play.split(' ')) { const [a, b] = w.split(':'), len = (+b || 1) * beat; if (a !== '-') I[s.with](k, t, step(+a), len, .8); t += len; }
  for (const line of [s.drum, s.extra || '']) [...line].forEach((c, i) => { if (D[c] && at + .05 + i * beat / 2 < t) D[c](k, at + .05 + i * beat / 2, i % 4 ? .5 : .7); });
  return t - at + 1.200;
}
let ctx = null, main = null, ends = 0, waiting = null;
const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
export function hush() { waiting?.(); waiting = null; if (!main) return; const t = ctx.currentTime, m = main; main = null; clearTimeout(ends); m.gain.cancelScheduledValues(t); m.gain.setTargetAtTime(0, t, .06); setTimeout(() => m.disconnect(), 500); setTimeout(() => { if (!main) ctx.suspend().catch(() => {}); }, 600); }
function start(id) {
  main = ctx.createGain(); main.gain.value = .5; const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 6; main.connect(lim).connect(ctx.destination);
  const len = score(ctx, main, id, ctx.currentTime); clearTimeout(ends); ends = setTimeout(hush, len * 1000);
}
// Browsers allow sound only after a touch. If it is not allowed yet, the tune waits for the first tap (up to 2 minutes).
export async function play(id, { skip = '' } = {}) {
  if (!Ctx || !TUNES[id]) return 'none'; hush(); ctx ??= new Ctx(); ctx.resume().catch(() => {}); for (let i = 0; i < 6 && ctx.state !== 'running'; i++) await new Promise(r => setTimeout(r, 50));
  if (ctx.state === 'running') { start(id); return 'playing'; }
  const go = async e => { if (skip && e.target.closest?.(skip)) return off(); off(); await ctx.resume().catch(() => {}); if (ctx.state === 'running') start(id); }, off = () => { for (const n of ['pointerup', 'keydown']) removeEventListener(n, go, true); clearTimeout(late); if (waiting === off) waiting = null; }, late = setTimeout(() => off(), 120_000);
  for (const n of ['pointerup', 'keydown']) addEventListener(n, go, true); waiting = off; return 'waiting';
}
