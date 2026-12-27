// Is one person talking, or several? Judged by the height of the voices, on the device. No voice is stored or recognised:
// only the last few heights are remembered, for a minute and a half.
const RATE = 16000;
export function height(x) { // the middle pitch of what was said, in Hz; 0 when there is too little voice
  const D = 2, n = x.length / D | 0, y = new Float32Array(n); for (let i = 0; i < n; i++) y[i] = (x[i * D] + x[i * D + 1]) / 2; const W = 320, L0 = 18, L1 = 125, all = [], d = new Float32Array(L1 + 1); let top = 0; for (const v of y) top = Math.max(top, Math.abs(v));
  for (let at = 0; at + W + L1 < n; at += 240) { let e = 0; for (let i = 0; i < W; i += 4) e += y[at + i] ** 2; if (Math.sqrt(e / (W / 4)) < Math.max(.01, top * .08)) continue; let sum = 0, best = 0; for (let l = 1; l <= L1; l++) { let s = 0; for (let i = 0; i < W; i += 2) s += (y[at + i] - y[at + i + l]) ** 2; sum += s; d[l] = sum ? s * l / sum : 1; } for (let l = L0; l < L1; l++) if (d[l] < .15 && d[l] <= d[l + 1]) { best = l; break; } if (best) all.push(RATE / D / best); }
  if (all.length < 12) return 0; all.sort((a, b) => a - b); return all[all.length >> 1];
}
export function crowd() { // said(pcm, now) after each stretch of speech; true: more than one person, false: one
  let heard = [], many = false, same = 0; const far = (a, b) => Math.abs(12 * Math.log2(a / b));
  return { said(pcm, now = Date.now()) { const h = height(pcm); if (!h) return many; const other = heard.some(v => now - v.at < 90_000 && far(v.h, h) > 6.5), like = heard.at(-1) && far(heard.at(-1).h, h) < 4; heard = [...heard, { h, at: now }].slice(-8); if (other) { if (!like) same = 0; else same++; many = true; } else same++; if (many && same > 4) { many = false; heard = heard.slice(-2); same = 0; } return many; }, set(v) { many = v; same = 0; return many; } };
}
