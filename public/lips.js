// From the voice to the mouth: how far it is open (0 to 1) and how round, from the sound that is being played at this moment.
// Loud vowels open it, "m b p" and pauses close it, "s sh f" bring the teeth together, "o u" make it round.
const dB = (f, a, b) => { let s = 0; for (let i = a; i < b; i++) s += 10 ** (f[i] / 10); return s; };
// One moment of sound. t: the wave, f: its spectrum in dB, hz: the width of one step of f, m: what is remembered (the loudest so far).
export function shape(t, f, hz, m, dt) {
  let s = 0; for (const v of t) s += v * v; const loud = 10 * Math.log10(s / t.length + 1e-9); m.top = Math.max(loud, (m.top ?? -30) - 5 * dt, -46); if (loud < -58) return { open: 0, round: 0 };
  const at = h => Math.max(1, Math.round(h / hz)), low = dB(f, at(180), at(850)), mid = dB(f, at(850), at(2700)), high = dB(f, at(3600), Math.min(f.length, at(8000)));
  let open = Math.max(0, Math.min(1, (loud - (m.top - 21)) / 19)) ** 1.25, round = 0; if (high > (low + mid) * .7) open = Math.min(open, .26); else { const back = mid / (low + 1e-12); round = back < .1 ? Math.min(1, (.1 - back) / .07) : 0; open *= 1 - .28 * round; }
  return { open, round };
}
export function lips() {
  const m = {}, line = []; let t = null, f = null, open = 0, round = 0, last = 0, goal = 0, next = 0;
  return { step(at, { an, lag = 0, talking }) { // lag: milliseconds until the sound read now is heard
    const dt = last ? Math.min(.06, (at - last) / 1000) : .016; last = at; let now = { open: 0, round: 0 };
    if (an) { if (t?.length !== an.fftSize) { t = new Float32Array(an.fftSize); f = new Float32Array(an.frequencyBinCount); } an.getFloatTimeDomainData(t); an.getFloatFrequencyData(f); now = shape(t, f, an.context.sampleRate / an.fftSize, m, dt); }
    else if (talking) { if (at > next) { goal = goal > .22 ? Math.random() * .12 : .35 + Math.random() * .55; next = at + (goal > .22 ? 95 : 60) + Math.random() * 60; } now = { open: goal, round: 0 }; } // the voice of the device itself cannot be listened to
    line.push([at + lag, now]); while (line.length > 1 && line[1][0] <= at) line.shift(); const g = line[0][0] <= at ? line[0][1] : { open: 0, round: 0 };
    open += (g.open - open) * (1 - Math.exp(-dt / (g.open > open ? .026 : .05))); round += (g.round - round) * (1 - Math.exp(-dt / .07)); if (open < .004) open = 0; return { open, round };
  } };
}
