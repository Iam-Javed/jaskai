// JaskAi's own engine: an open-weight model on the owner's own computer, behind engine/jask-engine.mjs. This file only knows
// how to reach it. Without JASK_ENGINE_URL and JASK_ENGINE_KEY nothing here is used and JaskAi works as before.
const E = process.env, URL_ = (E.JASK_ENGINE_URL || '').trim().replace(/\/+$/, ''), KEY = (E.JASK_ENGINE_KEY || '').trim();
export const engineSet = KEY.length >= 32 && (/^https:\/\/[^/@]+$/.test(URL_) || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(URL_)); // the key never travels without encryption
export const MODES = ['spare', 'first', 'only'];
let seen = { at: 0, v: null, why: '' }, asking = null;
// Is it there, and how busy is it? Asked at most every 15 seconds, and one question at a time.
export async function engineHealth(fresh) {
  if (!engineSet) return null; if (!fresh && Date.now() - seen.at < 15_000) return seen.v?.ok ? seen.v : null;
  asking ??= (async () => { try { const t = Date.now(), r = await fetch(URL_ + '/health', { headers: { authorization: 'Bearer ' + KEY }, signal: AbortSignal.timeout(4000), redirect: 'error' }); if (!r.ok) throw new Error(r.status === 401 ? 'The key does not match.' : `It answered ${r.status}.`); const v = await r.json(); seen = { at: Date.now(), v: { ...v, trip: Date.now() - t }, why: v.ok ? '' : String(v.why || 'It is not ready.') }; } catch (e) { seen = { at: Date.now(), v: null, why: /^(The key|It answered)/.test(e.message) ? e.message : 'It cannot be reached. The computer, the engine or the tunnel is off.' }; } })().finally(() => { asking = null; });
  await asking; return seen.v?.ok ? seen.v : null;
}
export const engineWhy = () => seen.why;
export const engineLost = () => { seen.at = 0; };
export const engineCall = (body, signal) => fetch(URL_ + '/v1/chat/completions', { method: 'POST', signal, redirect: 'error', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + KEY }, body: JSON.stringify(body) });
