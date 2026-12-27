// JaskAi's own songs, played inside JaskAi. They are files in public/songs, described in list.json:
// [{ "file": "name.mp3", "title": "", "language": "Telugu", "mood": "happy" }]. Nothing is taken from other sites.
import { $, el, cfg, opt, save, api, allowed, hooks, say, stopMic, note } from './app.js';
import { asksSong } from './hear.js';
const heard = []; let now = null, all = null;
const SAYS = { Telugu: /telugu|\bpa+ta\b|పాట|తెలుగు/i, Hindi: /hindi|ga+na\b|geet|गाना|गीत/i, Tamil: /tamil|pa+ttu|பாட்டு/i, English: /english/i }, MOOD = { sad: /sad|cry|breakup|heart ?broken|emotional/i, romantic: /love|romantic/i, happy: /happy|party|dance|fun|birthday/i, calm: /calm|sleep|lullaby|soft|peace/i, devotional: /devotional|god|bhakti|prayer/i };
const find = (map, q) => Object.keys(map).find(k => map[k].test(q)) || '';
export const none = 'I do not have a song of my own to sing yet. My first ones are on the way. 🎶';
export async function pick({ q = '', language, mood } = {}) { // the best fit that was not heard lately; null: there is no song yet
  if (!all?.length) try { const l = await (await fetch('/songs/list.json', { cache: 'no-cache' })).json(); all = (Array.isArray(l) ? l : []).filter(s => /^[\w-]+\.(mp3|m4a|ogg|wav)$/.test(s?.file) && s.title); } catch { all = null; } if (!all?.length) return null;
  const asked = find(SAYS, `${q} ${language || ''}`), l = asked || opt.songLang, m = find(MOOD, `${q} ${mood || ''}`); if (asked) { opt.songLang = asked; save(); }
  const score = s => (l && s.language === l ? 4 : 0) + (m && s.mood === m ? 2 : 0) + (q && q.toLowerCase().includes(s.title.toLowerCase()) ? 20 : 0) - (heard.includes(s.file) ? 8 + heard.indexOf(s.file) / 100 : 0) + Math.random(); const s = [...all].sort((a, b) => score(b) - score(a))[0]; heard.splice(0, heard.length, ...heard.filter(x => x !== s.file), s.file); if (heard.length >= all.length) heard.shift(); return s;
}
export const count = signal => api('transcribe', { method: 'PUT', signal, headers: { 'content-type': 'application/json' }, body: '{"do":"song"}' }); // against the daily number of calls and songs
export function show(host, song, { onDone, onNext } = {}) {
  close(); const me = now = { onDone }, card = me.card = el('section', 'player'), head = card.appendChild(el('div', 'pHead')), a = me.audio = card.appendChild(el('audio')), tip = card.appendChild(el('p', 'fine')); card.setAttribute('aria-label', 'Song'); head.append(el('p', '', song.title)); const bt = (t, f) => { const b = head.appendChild(el('button', 'btn', t)); b.type = 'button'; b.onclick = f; }; bt('Next song', onNext); bt('Close', () => close(true));
  a.controls = true; a.src = '/songs/' + song.file; a.onended = () => close(true); a.onerror = () => { if (now === me) { close(true); say('That song could not be loaded. Please try again.', 1); } }; host.append(card); a.play().catch(() => { if (now === me) tip.textContent = 'Tap ▶ to start.'; }); a.onplay = () => { tip.textContent = ''; };
}
export function close(told) { const me = now; if (!me) return; now = null; me.audio.onerror = null; me.audio.pause(); me.card.remove(); if (told) me.onDone?.(); }
export const playing = () => now;
let busy = false; async function song(q) {
  if (busy) return; busy = true; stopMic(); window.speechSynthesis?.cancel(); try { const s = await pick({ q }); if (!s) note(q, none); else { await count(); note(q, `🎶 Singing **${s.title}**`); show($('dock'), s, { onNext: () => song('another song') }); hooks.onDone?.(); } } catch (e) { say(e.message, 1); } busy = false;
}
hooks.onSing = q => !!cfg && allowed('ask') && asksSong(q) && (song(q), true);
