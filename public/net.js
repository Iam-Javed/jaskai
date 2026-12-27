// Slow and broken internet. Knows whether the network is there, waits for it, and makes what is sent small.
export const net = { lost: typeof navigator !== 'undefined' && navigator.onLine === false, slow: false };
const watchers = new Set(), waiting = new Set(); export const onNet = f => watchers.add(f);
const slowNow = () => { const c = navigator.connection; if (c?.saveData || /^(slow-2g|2g|3g)$/.test(c?.effectiveType || '')) return true; if (c?.effectiveType) return false; let trip = 0; for (const e of performance.getEntriesByType('resource').slice(-20)) if (e.connectEnd - e.connectStart > 0) trip = (e.connectEnd - e.connectStart) / 2; return trip > 350; }; // iPhones do not tell, so the time to connect is measured
export function mark(lost) { if (!lost) net.slow = slowNow(); if (net.lost === lost) return; net.lost = lost; if (lost) probe(1500); else { clearTimeout(timer); for (const f of waiting) f(); waiting.clear(); } for (const f of watchers) f(lost); }
let timer = 0; function probe(ms) { clearTimeout(timer); timer = setTimeout(async () => { if (!net.lost) return; try { await fetch('/api/ask', { cache: 'no-store', signal: AbortSignal.timeout(12_000) }); mark(false); } catch { probe(Math.min(10_000, ms * 1.5)); } }, ms); }
if (typeof addEventListener === 'function' && typeof document !== 'undefined') { addEventListener('offline', () => mark(true)); addEventListener('online', () => net.lost && probe(100)); navigator.connection?.addEventListener?.('change', () => { net.slow = slowNow(); }); document.addEventListener('visibilitychange', () => { if (!document.hidden && net.lost) probe(100); }); if (net.lost) probe(1500); }
export const GONE = 'No internet right now.';
export const lostError = () => Object.assign(Error(GONE), { lost: true });
export const isLost = e => !!e?.lost || (e instanceof TypeError && /fetch|network|load failed|connection/i.test(e.message));
export const back = signal => net.lost ? new Promise((ok, no) => { const stop = () => { waiting.delete(go); no(signal.reason || Error('Stopped.')); }, go = () => { signal?.removeEventListener('abort', stop); ok(); }; if (signal?.aborted) return stop(); waiting.add(go); signal?.addEventListener('abort', stop, { once: true }); }) : Promise.resolve();
// Tries, waits for the network, and tries again, as long as only the network is the problem.
export async function steady(work, { signal, onHold, onBack } = {}) { for (let go = 0; ; go++) try { return await work(go); } catch (e) { if (signal?.aborted || !isLost(e)) throw e; if (!net.lost) { if (go > 2) throw e; await new Promise(f => setTimeout(f, 800 * (go + 1))); continue; } if (onHold?.() !== true) await back(signal); onBack?.(); } }

/* ---------- smaller ---------- */
export async function squeeze(text) { // a long chat becomes about a quarter of its size
  if (text.length < 1500 || typeof CompressionStream === 'undefined') return { body: text, headers: {} };
  try { return { body: await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer(), headers: { 'x-gz': '1' } }; } catch { return { body: text, headers: {} }; }
}
const STEP = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767], TURN = [-1, -1, -1, -1, 2, 4, 6, 8];
export function pack(pcm) { // speech in a quarter of the size (IMA ADPCM), which the server unpacks again
  const n = pcm.length, out = new Uint8Array(4 + Math.ceil(n / 2)); new DataView(out.buffer).setUint32(0, n, true); let p = 0, x = 0;
  for (let i = 0; i < n; i++) { const s = Math.max(-1, Math.min(1, pcm[i])) * 32767 | 0; let d = s - p, c = 0, st = STEP[x], v = st >> 3; if (d < 0) { c = 8; d = -d; } if (d >= st) { c |= 4; d -= st; v += st; } st >>= 1; if (d >= st) { c |= 2; d -= st; v += st; } st >>= 1; if (d >= st) { c |= 1; v += st; } p = Math.max(-32768, Math.min(32767, c & 8 ? p - v : p + v)); x = Math.max(0, Math.min(88, x + TURN[c & 7])); out[4 + (i >> 1)] |= i & 1 ? c << 4 : c; }
  return out;
}

/* ---------- without any internet ---------- */
// Sums, percentages, the time and the date need no server.
export function solve(q, now = new Date()) {
  const t = q.toLowerCase().replace(/[?=\s]+$/, '').replace(/^(?:hey |please |can you )*(?:what(?:'s| is)|how much is|calculate|solve|tell me)?\s*/, '').trim();
  if (/^(?:the )?(?:current )?time(?: now| is it| please)?$|^what time|^time /.test(t) && t.length < 25 && !/ in | at /.test(t)) return `It is **${now.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}** on this device.`;
  if (/^(?:the |today'?s )?(?:date|day)(?: today| is it| is it today)?$|^today$/.test(t)) return `Today is **${now.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}**.`;
  const s = t.replace(/(\d),(?=\d{2,3}\b)/g, '$1').replace(/(\d+(?:\.\d+)?)\s*%\s*of\s*/g, '$1/100*').replace(/\bplus\b/g, '+').replace(/\bminus\b/g, '-').replace(/\b(?:times|into|x)\b|×|(?<=\d)x(?=\d)/g, '*').replace(/\bdivided by\b|÷/g, '/').replace(/\s+/g, ''); if (!/^[\d.+\-*/()^]+$/.test(s) || !/\d[+\-*/^(].*\d/.test(s) || s.length > 80 || /^\d{1,4}([-/])\d{1,2}\1\d{1,4}$/.test(s)) return ''; // a date is not a sum
  let i = 0; const num = () => { if (s[i] === '-') { i++; return -num(); } if (s[i] === '(') { i++; const v = add(); if (s[i++] !== ')') throw 0; return v; } const m = /^\d+(?:\.\d+)?|^\.\d+/.exec(s.slice(i)); if (!m) throw 0; i += m[0].length; return +m[0]; }, pow = () => { const a = num(); if (s[i] === '^') { i++; return a ** pow(); } return a; }, mul = () => { let a = pow(); while (s[i] === '*' || s[i] === '/') a = s[i++] === '*' ? a * pow() : a / pow(); return a; }, add = () => { let a = mul(); while (s[i] === '+' || s[i] === '-') a = s[i++] === '+' ? a + mul() : a - mul(); return a; };
  try { const v = add(); return i === s.length && Number.isFinite(v) ? `**${(+v.toPrecision(12)).toLocaleString('en-IN', { maximumFractionDigits: 8 })}**` : ''; } catch { return ''; }
}
const PLAIN = new Set('the a an is are was were am be do does did have has i you he she it we they my your of in on for with from by at as and or but not to what which who when where why how can could should would will me tell please give explain about'.split(' '));
const words = t => new Set((t.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || []).filter(w => !PLAIN.has(w)));
export function remembered(q, items) { // the most similar question answered before on this device
  const a = words(q); if (!a.size) return null; let best = null, top = .6; for (const it of items) { if (it.st !== 'ok' || !it.a) continue; const b = words(it.q); let n = 0; for (const w of a) if (b.has(w)) n++; const s = n / (a.size + b.size - n || 1); if (s >= top) { top = s; best = it; } } return best;
}
