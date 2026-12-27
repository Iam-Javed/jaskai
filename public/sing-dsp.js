// The singing engine, free and on this device. A talking voice comes in, a sung line goes out: every syllable is found, put on a
// beat, held, and moved to a note (sa re ga ma) without changing whose voice it is. Tanpura, tabla and flute are made here too.
// How: pitch and the shape of the mouth (the spectrum without its pitch) are measured every 5 ms. The voice is then built again
// from that shape with a new pitch and new timing. Breath and consonants stay the original sound at their original speed.
export const SR = 24000; const HOP = 120, N = 1024, H = N / 2;

/* ---------- Fourier transform ---------- */
const COS = new Float64Array(H), SIN = new Float64Array(H), REV = new Uint16Array(N); for (let i = 0; i < H; i++) { COS[i] = Math.cos(2 * Math.PI * i / N); SIN[i] = Math.sin(2 * Math.PI * i / N); } for (let i = 0; i < N; i++) { let r = 0; for (let b = 0; b < 10; b++) r |= (i >> b & 1) << 9 - b; REV[i] = r; }
function fft(re, im) { // forward; the inverse is the same with re and im exchanged, divided by N
  for (let i = 0; i < N; i++) { const j = REV[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let s = 1, w = H; s < N; s <<= 1, w >>= 1) for (let k = 0; k < N; k += s << 1) for (let j = 0, q = 0; j < s; j++, q += w) { const a = k + j, b = a + s, c = COS[q], d = SIN[q], x = re[b] * c + im[b] * d, y = im[b] * c - re[b] * d; re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y; }
}
const rms = (x, a = 0, b = x.length) => { let s = 0; a = Math.max(0, a | 0); b = Math.min(x.length, b | 0); for (let i = a; i < b; i++) s += x[i] * x[i]; return Math.sqrt(s / Math.max(1, b - a)); };
const median = a => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1] || 0; };

/* ---------- listening: pitch, mouth shape, syllables ---------- */
export function pitch(x) { // YIN on a third of the samples; 0 where there is no voice
  const D = 3, n = Math.floor(x.length / D), y = new Float32Array(n); for (let i = 0; i < n; i++) y[i] = (x[i * D] + x[i * D + 1] + x[i * D + 2]) / 3;
  const W = 240, L0 = 16, L1 = 110, F = Math.floor(x.length / HOP) + 1, out = new Float32Array(F), top = Math.max(1e-4, rms(x)), d = new Float32Array(L1 + 1);
  for (let f = 0; f < F; f++) {
    const at = Math.round(f * HOP / D) - W / 2 - L1 / 2 | 0; if (rms(x, f * HOP - 360, f * HOP + 360) < top * .12) continue; let sum = 0, best = 0, low = 1;
    for (let l = 1; l <= L1; l++) { let s = 0; for (let i = 0; i < W; i += 2) { const q = (y[at + i] || 0) - (y[at + i + l] || 0); s += q * q; } sum += s; d[l] = sum ? s * l / sum : 1; }
    for (let l = L0; l < L1; l++) if (d[l] < .18 && d[l] <= d[l + 1]) { best = l; low = d[l]; break; } else if (d[l] < low) { low = d[l]; best = l; }
    if (low > .32 || best <= L0 || best >= L1) continue; const a = d[best - 1], b = d[best], c = d[best + 1], z = a + c - 2 * b; out[f] = SR / D / (best + (z > 0 ? (a - c) / 2 / z : 0));
  }
  const mid = median(out.filter(v => v)), fix = out.map(v => { while (v > mid * 1.7) v /= 2; while (v && v < mid * .58) v *= 2; return v; });
  return fix.map((v, i) => { const near = [...fix.subarray(Math.max(0, i - 3), i + 4)].filter(Boolean); return near.length > 3 ? median(near) : near.length > 1 && v ? v : 0; });
}
const re = new Float64Array(N), im = new Float64Array(N);
export function shapes(x, f0) { // the spectral envelope: what makes the vowel and the person, free of the pitch
  const mid = median(f0.filter(v => v)) || 200, all = [], cum = new Float64Array(N + H + 2);
  for (let f = 0; f < f0.length; f++) {
    const p = f0[f] || mid, half = Math.min(H - 1, Math.round(1.5 * SR / p)), c = f * HOP; re.fill(0); im.fill(0); let g = 0; for (let i = -half; i <= half; i++) { const w = .5 + .5 * Math.cos(Math.PI * i / half); re[i & N - 1] = (x[c + i] || 0) * w; g += w * w; }
    fft(re, im); const P = new Float64Array(H + 1); for (let k = 0; k <= H; k++) P[k] = (re[k] * re[k] + im[k] * im[k]) / g + 1e-12;
    const bin = p * N / SR; for (let k = 0; k < bin * .6; k++) P[k] = Math.max(P[k], P[Math.min(H, Math.round(bin) - k)] || 0); // the space below the first harmonic
    const wide = bin * 2 / 3, at = v => { const k = Math.floor(v), r = v - k; return cum[k] + (cum[k + 1] - cum[k]) * r; }; cum[0] = 0; for (let k = 0; k < N + H + 1; k++) { let q = k - H / 2; q = q < 0 ? -q : q > H ? 2 * H - q : q; cum[k + 1] = cum[k] + P[Math.max(0, Math.min(H, q))]; }
    for (let k = 0; k <= H; k++) { const m = k + H / 2 + .5; re[k] = Math.log((at(m + wide / 2) - at(m - wide / 2)) / wide + 1e-12); im[k] = 0; } for (let k = 1; k < H; k++) { re[N - k] = re[k]; im[N - k] = 0; }
    fft(re, im); for (let q = 0; q < N; q++) { const t = Math.min(q, N - q) * p / SR, s = t ? Math.sin(Math.PI * t) / (Math.PI * t) : 1, w = t > 1 ? 0 : s * (1.18 - .18 * Math.cos(2 * Math.PI * t)); re[q] *= w / N; im[q] = 0; } // ripples left by the pitch are taken out
    fft(re, im); const e = new Float32Array(H + 1); for (let k = 0; k <= H; k++) e[k] = re[k]; all.push(e);
  }
  return all;
}
export function syllables(x, f0, env, want = 0) { // the vowels: loud, voiced hills in the middle of the spectrum
  const F = f0.length, e = new Float32Array(F), a = Math.round(280 * N / SR), b = Math.round(3400 * N / SR); for (let f = 0; f < F; f++) { let s = 0; for (let k = a; k < b; k++) s += Math.exp(env[f][k]); e[f] = 10 * Math.log10(s + 1e-9); }
  const s = e.map((_, i) => { let v = 0, w = 0; for (let j = -9; j <= 9; j++) { const g = Math.exp(-j * j / 32); if (e[i + j] !== undefined) { v += e[i + j] * g; w += g; } } return v / w; }), top = Math.max(...s); let hills = [];
  for (let i = 1; i < F - 1; i++) if (s[i] >= s[i - 1] && s[i] > s[i + 1] && s[i] > top - 26 && f0[i]) hills.push(i);
  const dip = (p, q) => { let m = p; for (let i = p; i <= q; i++) if (s[i] < s[m]) m = i; return m; };
  for (;;) { // the weakest hill goes, until each one stands out or the wanted number is left
    let weak = -1, least = 1e9; for (let i = 0; i < hills.length; i++) { const h = s[hills[i]], l = i ? s[dip(hills[i - 1], hills[i])] : -99, r = i < hills.length - 1 ? s[dip(hills[i], hills[i + 1])] : -99, near = Math.min(i ? hills[i] - hills[i - 1] : 99, i < hills.length - 1 ? hills[i + 1] - hills[i] : 99), up = h - Math.max(l, r) - (near < 18 ? 3 : 0); if (up < least) { least = up; weak = i; } }
    if (weak < 0 || (want && hills.length <= want ? true : least > 1.6 && !(want && hills.length > want))) break; hills.splice(weak, 1); if (hills.length < 2) break;
  }
  return hills.map((h, i) => { const l = i ? dip(hills[i - 1], h) : 0, r = i < hills.length - 1 ? dip(h, hills[i + 1]) : F - 1; let p = h, q = h; while (p > l && f0[p - 1] && s[p - 1] > s[h] - 6) p--; while (q < r && f0[q + 1] && s[q + 1] > s[h] - 5) q++; return { from: p, to: Math.max(q, p + 4), loud: s[h] }; }).filter((v, i, L) => !i || v.from > L[i - 1].to);
}

/* ---------- the music: ragas, tunes, rhythm ---------- */
const NOTE = { S: 0, r: 1, R: 2, g: 3, G: 4, M: 5, m: 6, P: 7, d: 8, D: 9, n: 10, N: 11 }; // m: the sharp ma
export const semis = t => t.trim().split(/\s+/).reduce((a, c) => (a.push(c === '-' ? a.at(-1) : NOTE[c[0]] + (c[1] === "'" ? 12 : c[1] === '.' ? -12 : 0)), a), []);
// Four lines of sixteen half beats each: asking, answering, rising, coming home. Written for JaskAi.
const RAGA = {
  mohanam: { sargam: "Sa re ga pa dha pa ga sa", up: "S R G P D P G S", A: "G G R S R G P - D P G R G - - -", B: "G G R S R G P - G R S D. S - - -", C: "P P D P S' - D P D S' R' S' D - P -", D: "S' D P G P D P G R G R D. S - - -" },
  yaman: { sargam: "Sa re ga ma pa dha ni sa", up: "S R G m P D N S'", A: "N. R G - G m G R G - P m G - - -", B: "G m P - P m G R N. R G R S - - -", C: "G m D N S' - S' N D N D m P - - -", D: "P m G R G - m G R N. R - S - - -" },
  shivaranjani: { sargam: "Sa re ga pa dha pa ga sa", up: "S R g P D P g S", A: "P. D. S R g - R S R g P g R - - -", B: "g P D P g R S R g R S D. S - - -", C: "P D S' - S' R' S' D P D P g P - - -", D: "D P g R g - R S D. S R g S - - -" },
  khamaj: { sargam: "Sa re ga ma pa dha ni sa", up: "S R G M P D N S'", A: "S G M P - P D P M G M P G - - -", B: "G M P M G R S R G M G R S - - -", C: "P D n D P D S' - n D P M P - - -", D: "S' n D P M P M G R G R n. S - - -" },
  hamsadhwani: { sargam: "Sa re ga pa ni pa ga sa", up: "S R G P N P G S", A: "P G R S R - G P N P G R G - - -", B: "R G P - N P G R G R N. R S - - -", C: "P N S' - R' S' N P N S' N P P - - -", D: "S' N P G P - G R N. R G R S - - -" },
};
const MOOD = { happy: [['mohanam', 'khamaj', 'hamsadhwani'], 88], romantic: [['yaman', 'khamaj'], 74], sad: [['shivaranjani'], 66], calm: [['yaman', 'mohanam'], 66], energetic: [['khamaj', 'hamsadhwani'], 104], devotional: [['hamsadhwani', 'yaman'], 72] };
export function compose(mood, male, pick = Math.random()) { const [names, bpm] = MOOD[mood] || MOOD.happy, name = names[Math.floor(pick * names.length) % names.length]; return { name, ...RAGA[name], mood, bpm, step: 30 / bpm, sa: male ? 130.81 : 207.65, male }; }
export function rhythm(n, size) { // how many half beats each syllable gets; the last one is held
  const room = size - 2, d = Array(n).fill(1); let sum = n; for (let i = 0; sum > room && i < n - 1; i += 2) { if (d[i + 1] === undefined || i + 1 >= n - 1) break; d[i] = d[i + 1] = .5; sum--; } if (sum > room) return Array(n).fill(room / n);
  while (sum < room && d[n - 1] < 3) { d[n - 1]++; sum++; } const order = []; for (let k = 4; k >= 1; k /= 2) for (let i = 0; i < n - 1; i++) if (i % k === 0 && !order.includes(i)) order.push(i);
  for (let r = 0; sum < room && r < 40; r++) { const i = n > 1 ? order[r % order.length] : 0; d[i]++; sum++; } return d;
}

export const scale = song => { const long = [2, 1, 1, 2, 2, 1, 1, 4], up = semis(song.up); return { size: 16, want: 8, long, tune: [...long.flatMap((l, i) => Array(l).fill(up[i])), up[7], up[7]] }; }; // sa re ga ma, one note for each word

/* ---------- singing ---------- */
export function sing(x, song, { tune, size, want, long, seed = 7 } = {}) {
  let rnd = seed; const R = () => (rnd = rnd * 16807 % 2147483647) / 2147483647, f0 = pitch(x), env = shapes(x, f0), syl = syllables(x, f0, env, want), n = syl.length; if (!n) return null;
  size ||= n <= 5 ? 8 : n <= 18 ? 16 : 32; let notes = tune; if (size === 8) notes = [...notes.slice(0, 4), ...notes.slice(12)]; while (notes.length < size) notes = [...notes, ...semis(song.D)];
  const len = long && long.length === n ? long : rhythm(n, size), step = song.step * SR, start = []; let at = 0; for (const l of len) { start.push(at * step); at += l; } const stop = at * step;
  const pre = Math.min(syl[0].from * HOP, SR * .25) | 0, last = syl[n - 1], tail = Math.min(x.length - last.to * HOP, SR * .3) | 0, total = Math.ceil(pre + stop + tail) + N, out = new Float32Array(total);
  // Where in the talking voice each moment of the song comes from: vowels stretch, consonants keep their speed.
  const quiet = rms(x) * .12, knots = [[0, syl[0].from * HOP - pre]]; for (let i = 0; i < n; i++) { const a = syl[i].from * HOP, b = syl[i].to * HOP, o = pre + start[i], D = (i < n - 1 ? start[i + 1] : stop) - start[i]; knots.push([o, a]); if (i < n - 1) { const next = syl[i + 1].from * HOP, gap = next - b; let still = 0; for (let f = syl[i].to; f < syl[i + 1].from; f++) if (!f0[f] && rms(x, f * HOP, f * HOP + HOP) < quiet) still++; if (still > 6) { const g = Math.min(gap, D * .4, SR * .15); knots.push([o + D - g - 1, b], [o + D - g, next - g]); } else knots.push([o + D - Math.min(gap, D * .5), b]); } /* a pause between words is dropped, the consonant after it stays */ else knots.push([o + D, b]); } knots.push([pre + stop + tail, last.to * HOP + tail]);
  let kn = 0; const from = t => { while (kn < knots.length - 2 && t >= knots[kn + 1][0]) kn++; while (kn && t < knots[kn][0]) kn--; const [a, p] = knots[kn], [b, q] = knots[kn + 1]; return p + (q - p) * Math.min(1, Math.max(0, (t - a) / Math.max(1, b - a))); };
  const live = new Float32Array(f0.length); for (let f = 0; f < f0.length; f++) live[f] = f0[f] ? 1 : 0; for (const s of syl) live.fill(1, s.from, s.to + 1); const voice = live.map((_, i) => { let v = 0; for (let j = -2; j <= 2; j++) v += live[Math.max(0, Math.min(live.length - 1, i + j))]; return v / 5; });
  // The melody as a curve: glides between notes, a small bend into strong notes, a slow tremble on long ones.
  const C = 48, M = Math.ceil(total / C) + 1, goal = new Float32Array(M), curve = new Float32Array(M), held = new Float32Array(M); let i = 0, was = null, since = 0;
  for (let m = 0; m < M; m++) { const t = m * C - pre + .02 * SR; while (i < n - 1 && t >= start[i + 1]) i++; const inside = Math.max(0, Math.floor((t - start[i]) / step + 1e-6)), slot = Math.floor(start[i] / step + 1e-6) + (len[i] >= 2 ? inside : 0); let v = notes[Math.max(0, Math.min(size - 1, slot))]; if (v !== was) { was = v; since = m; } if (t > start[i] && t - start[i] < .05 * SR && len[i] >= 2) v -= 1.2; goal[m] = v; held[m] = (m - since) * C / SR; }
  let p = goal[0], q = p, wob = 0; const k = 1 - Math.exp(-C / SR / .018); for (let m = 0; m < M; m++) { p += (goal[m] - p) * k; q += (p - q) * k; wob += (R() - .5) * .02 - wob * .02; const h = Math.min(1, Math.max(0, (held[m] - .28) / .35)); curve[m] = song.sa * 2 ** ((q + wob * .6 + h * .32 * Math.sin(2 * Math.PI * 5.3 * m * C / SR)) / 12); }
  const mean = syl.reduce((s, v) => s + v.loud, 0) / n, gain = f => { let j = 0; while (j < n - 1 && f > (syl[j].to + syl[j + 1].from) / 2) j++; return 10 ** (Math.max(-6, Math.min(9, (mean - syl[j].loud) * .7)) / 20); }; // quiet syllables come up
  // Voiced sound: one small pulse per vibration, coloured by the mouth, with breath in the high part.
  const nr = new Float64Array(N), ni = new Float64Array(N), hr = new Float64Array(H + 1), hi = new Float64Array(H + 1), airy = new Float64Array(H + 1); for (let b = 0; b <= H; b++) { const f = b * SR / N; airy[b] = f < 1200 ? .015 : Math.min(.5, .015 + (f - 1200) / 14000); }
  const add = new Float32Array(total); for (let t = 0; t < total - N;) {
    const f = curve[Math.floor(t / C)], T = SR / f, s = from(t) / HOP, g = Math.max(0, Math.min(env.length - 1.001, s)), a = Math.floor(g), r = g - a, v = voice[a] * (1 - r) + voice[Math.min(voice.length - 1, a + 1)] * r;
    if (v > .02) {
      const A = env[a], B = env[Math.min(env.length - 1, a + 1)]; for (let b = 0; b <= H; b++) { re[b] = (A[b] * (1 - r) + B[b] * r) / 2; im[b] = 0; } for (let b = 1; b < H; b++) { re[N - b] = re[b]; im[N - b] = 0; }
      fft(re, im); re[0] /= N; re[H] /= N; im.fill(0); for (let b = 1; b < H; b++) { re[b] *= 2 / N; re[N - b] = 0; } fft(re, im); for (let b = 0; b <= H; b++) { const m = Math.exp(re[b]); hr[b] = m * Math.cos(im[b]); hi[b] = m * Math.sin(im[b]); } // minimum phase, like a real throat
      nr.fill(0); ni.fill(0); const L = Math.round(T); for (let j = 0; j < L; j++) nr[j] = (R() + R() + R() - 1.5) * 2 / Math.sqrt(L); fft(nr, ni); const whole = Math.floor(t), part = t - whole; let y0 = 0;
      for (let b = 0; b <= H; b++) { const w = -2 * Math.PI * b * part / N, e = Math.sqrt(1 - airy[b]), z = Math.sqrt(airy[b]), pr = e * Math.cos(w) + z * nr[b], pi = e * Math.sin(w) + z * ni[b]; re[b] = hr[b] * pr - hi[b] * pi; im[b] = hr[b] * pi + hi[b] * pr; } re[0] = 0; im[0] = im[H] = 0; for (let b = 1; b < H; b++) { re[N - b] = re[b]; im[N - b] = -im[b]; }
      fft(im, re); const u = v * Math.sqrt(T) * gain(g) / N; for (let j = 0; j < N; j++) add[whole + j] += re[j] * u * (j > N - 128 ? (N - j) / 128 : 1);
    } t += T;
  }
  // Consonants and breath: the original sound.
  const win = 240; for (let t = 0; t < total - win; t += win / 2) { const s = from(t + win / 2), f = Math.max(0, Math.min(voice.length - 1, Math.round(s / HOP))), v = 1 - voice[f]; if (v < .02) continue; const o = Math.round(s - win / 2 + (R() - .5) * 60); for (let j = 0; j < win; j++) out[t + j] += (x[o + j] || 0) * v * (.5 - .5 * Math.cos(2 * Math.PI * (j + .5) / win)); }
  const loud = rms(add, pre, pre + stop) || 1e-9, want1 = Math.max(1e-6, median(syl.map(s => rms(x, s.from * HOP, s.to * HOP)))), scale = .13 / want1, up = .13 / loud; const fade = pre + stop - Math.min(.35 * SR, len[n - 1] * step * .35);
  for (let j = 0; j < total; j++) { let v = add[j] * up + out[j] * Math.min(4, scale) * .8; if (j > fade) v *= Math.max(0, 1 - (j - fade) / (pre + stop + tail * .6 - fade)); out[j] = Math.tanh(v * 1.1) / 1.1; }
  return { pcm: out, pre: pre / SR, size, syllables: n, curve, notes: start.map((s, j) => notes[Math.min(size - 1, Math.floor(s / step + 1e-6))]), start: start.map(s => s / SR), len };
}

/* ---------- the band ---------- */
export function band(song) { // one round of sixteen half beats that can be repeated without a seam
  const step = song.step * SR, L = Math.round(step * 16), out = new Float32Array(L), put = (at, dur, f) => { for (let i = 0; i < dur * SR; i++) out[(Math.round(at) + i) % L] += f(i / SR); };
  const soft = { sad: .55, calm: .5, romantic: .75, devotional: .8 }[song.mood] || 1, low = song.sa * (song.male ? 1 : .5), fifth = low * 2 ** (-5 / 12);
  const string = (at, f, v) => put(at, 3.4, t => { let s = 0; for (let h = 1; h < 14 && h * f < 9000; h++) s += Math.sin(2 * Math.PI * h * f * (1 + h * h * 2e-6) * t + h) * Math.exp(-t * (.7 + h * .13)) * (.35 + .65 * Math.exp(-((h - 2 - t * 3.2) ** 2) / 7)) / Math.sqrt(h); return s * v * Math.min(1, t * 160); }); // the shimmer that moves through the overtones of a tanpura
  [[0, fifth, .03], [2, low, .024], [4, low, .024], [6, low / 2, .034], [8, fifth, .03], [10, low, .024], [12, low, .024], [14, low / 2, .034]].forEach(([k, f, v]) => string(k * step, f, v));
  const deep = (at, v) => put(at, .5, t => Math.sin(2 * Math.PI * (low / 2 * 1.12 * t + 1.6 * (1 - Math.exp(-t * 22)))) * Math.exp(-t * 8) * v * Math.min(1, t * 500)), ring = (at, v) => put(at, .3, t => (Math.sin(2 * Math.PI * song.sa * (song.male ? 2 : 1) * t) + .6 * Math.sin(2 * Math.PI * song.sa * (song.male ? 4 : 2) * t) + .3 * Math.sin(2 * Math.PI * song.sa * (song.male ? 6 : 3) * t)) * Math.exp(-t * 20) * v * Math.min(1, t * 900)); let hiss = 0; const tap = (at, v) => put(at, .05, t => { const w = Math.random() * 2 - 1, y = w - hiss; hiss = w; return y * Math.exp(-t * 110) * v; });
  for (let r = 0; r < 2; r++) 'DGNTNKHN'.split('').forEach((c, k) => { const at = (r * 8 + k) * step; if ('DGH'.includes(c)) deep(at, (c === 'G' ? .07 : .12) * soft); if ('DNH'.includes(c)) ring(at, (c === 'N' ? .032 : .045) * soft); if ('TKN'.includes(c)) tap(at, .035 * soft); }); // dha ge na ti na ke dhin na
  return out;
}
export function flute(song, text, v = .07) { // a bamboo flute plays the way in
  const notes = semis(text), step = song.step * SR, L = Math.ceil(notes.length * step + SR * .4), out = new Float32Array(L); let ph = 0, f = notes[0], amp = 0, y = 0; for (let i = 0; i < L; i++) { const k = Math.min(notes.length - 1, Math.floor(i / step)); f += (notes[k] - f) * .0016; const t = i / SR, on = i < notes.length * step - SR * .05 ? 1 : 0; amp += (on - amp) * .0009; ph += 2 * Math.PI * song.sa * (song.male ? 4 : 2) * 2 ** ((f + .18 * Math.sin(2 * Math.PI * 5 * t)) / 12) / SR; y += ((Math.random() * 2 - 1) - y) * .35; out[i] = (Math.sin(ph) + .28 * Math.sin(2 * ph) + .1 * Math.sin(3 * ph) + y * .12) * amp * v; } return out;
}

/* ---------- as a worker ---------- */
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) { let song = null; self.onmessage = ({ data: d }) => { try {
  if (d.song) { song = d.song; const loop = band(song), intro = flute(song, song.B.split(' ').slice(8).join(' ')); return self.postMessage({ loop, intro }, [loop.buffer, intro.buffer]); }
  const r = sing(d.pcm, song, { ...(d.swaras ? scale(song) : { tune: semis(song[d.part]) }), seed: d.id * 97 + 11 }); self.postMessage(r ? { id: d.id, pcm: r.pcm, pre: r.pre, size: r.size } : { id: d.id }, r ? [r.pcm.buffer] : []);
} catch (e) { self.postMessage({ id: d.id, error: String(e) }); } }; }
