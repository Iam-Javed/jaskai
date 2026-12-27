// "Sing a song" plays JaskAi's own songs. They are files in public/songs, described in list.json:
// [{ "file": "name.mp3", "title": "", "language": "Telugu", "mood": "happy" }]. 
// "Play Srivalli" plays the original in YouTube's own player, which must stay visible, uncovered and unchanged. Nothing of it loads before a song is asked for.
import { $, el, cfg, opt, save, api, allowed, hooks, say, stopMic, note, isPrivate } from './app.js';
import { asksSong, asksPlay } from './hear.js';
const AT = 'https://www.youtube.com', heard = [], played = []; let now = null, all = null;
const SAYS = { Telugu: /telugu|\bpa+ta\b|పాట|తెలుగు/i, Hindi: /hindi|ga+na\b|geet|गाना|गीत/i, Tamil: /tamil|pa+ttu|பாட்டு/i, English: /english/i }, MOOD = { sad: /sad|cry|breakup|heart ?broken|emotional/i, romantic: /love|romantic/i, happy: /happy|party|dance|fun|birthday/i, calm: /calm|sleep|lullaby|soft|peace/i, devotional: /devotional|god|bhakti|prayer/i };
const find = (map, q) => Object.keys(map).find(k => map[k].test(q)) || '';
export const none = 'I do not have a song of my own to sing yet. My first ones are on the way. 🎶 Say "play" and the name of a song, and I will play the original.';
export async function pick({ q = '', language, mood } = {}) { // the best fit that was not heard lately; null: there is no song yet
  if (!all?.length) try { const l = await (await fetch('/songs/list.json', { cache: 'no-cache' })).json(); all = (Array.isArray(l) ? l : []).filter(s => /^[\w-]+\.(mp3|m4a|ogg|wav)$/.test(s?.file) && s.title); } catch { all = null; } if (!all?.length) return null;
  const asked = find(SAYS, `${q} ${language || ''}`), l = asked || opt.songLang, m = find(MOOD, `${q} ${mood || ''}`); if (asked) { opt.songLang = asked; save(); }
  const score = s => (l && s.language === l ? 4 : 0) + (m && s.mood === m ? 2 : 0) + (q && q.toLowerCase().includes(s.title.toLowerCase()) ? 20 : 0) - (heard.includes(s.file) ? 8 + heard.indexOf(s.file) / 100 : 0) + Math.random(); const s = [...all].sort((a, b) => score(b) - score(a))[0]; heard.splice(0, heard.length, ...heard.filter(x => x !== s.file), s.file); if (heard.length >= all.length) heard.shift(); return s;
}
export const count = signal => api('transcribe', { method: 'PUT', signal, headers: { 'content-type': 'application/json' }, body: '{"do":"song"}' }); // against the daily number of calls and songs
const ask = async (o, signal) => (await api('transcribe', { method: 'PUT', signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify(o) })).json();
const kept = new Map(), NEXT = 'play another song'; let ahead = null; // songs of this visit, and the next one, are ready at once
const look = (want, more, signal) => ask({ do: 'play', language: opt.songLang || undefined, skip: played.slice(-15), ...want, ...more }, signal);
export async function original(want, signal) {
  const q = (want.q || `${want.title} ${want.artist || ''}`).toLowerCase().trim(), quick = want.q === NEXT ? ahead && await ahead : kept.get(q); ahead = null; let r = quick?.list?.length ? quick : null; if (r) await count(signal); else r = await look(want, {}, signal);
  if (r.list.length && want.q !== NEXT && (want.title || !/\b(?:a|an|any|some|random|another|next)\b|^play (?:song|music)/.test(q))) kept.set(q, r); played.push(r.song.title); if (r.said) { opt.songLang = r.song.language; save(); } ahead = look({ q: NEXT, language: r.song.language }, { ahead: true }).catch(() => null); return r; }
export const named = r => r.song.title + (r.song.artist ? ` by ${r.song.artist}` : '');
// host: where it is shown. onDone: the song ended or was closed.
export function video(host, r, { onDone, onNext } = {}) {
  close(); const me = now = { at: 0, onDone }, card = me.card = el('section', 'player'), head = card.appendChild(el('div', 'pHead')), name = head.appendChild(el('p')), box = card.appendChild(el('div', 'pBox')), tip = me.tip = card.appendChild(el('p', 'fine')); card.setAttribute('aria-label', 'Song');
  name.append(el('b', '', r.song.title), el('span', '', r.song.artist ? ' · ' + r.song.artist : '')); const bt = (t, f) => { const b = head.appendChild(el('button', 'btn', t)); b.type = 'button'; b.onclick = f; }; bt('Next song', onNext); bt('Close', () => close(true));
  const load = () => { const v = r.list[me.at]; clearTimeout(me.late); if (!v) { me.frame = null; box.remove(); tip.textContent = 'This song cannot be played here. Try another one.'; return onDone?.(); }
    const f = me.frame = el('iframe'); f.title = v.title; f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.allowFullscreen = true; f.referrerPolicy = 'strict-origin-when-cross-origin'; f.src = `${AT}/embed/${v.id}?autoplay=1&playsinline=1&rel=0&enablejsapi=1&origin=${encodeURIComponent(location.origin)}`;
    const tell = () => { for (const m of [{ event: 'listening', id: 1, channel: 'widget' }, { event: 'command', func: 'addEventListener', args: ['onError'] }, { event: 'command', func: 'addEventListener', args: ['onStateChange'] }]) f.contentWindow?.postMessage(JSON.stringify(m), AT); }; f.onload = () => { tell(); setTimeout(tell, 700); }; box.replaceChildren(f); me.late = setTimeout(() => { if (now === me && !me.started) tip.textContent = 'Tap ▶ on the video if it did not start by itself.'; }, 5000); };
  me.next = () => { me.at++; load(); }; host.append(card); load();
}
addEventListener('message', e => { const me = now; if (e.origin !== AT || !me?.frame || e.source !== me.frame.contentWindow) return; let m; try { m = JSON.parse(e.data); } catch { return; } const st = m.event === 'onStateChange' ? m.info : m.info?.playerState; if (m.event === 'onError') return me.next(); if (st === 1) { me.started = true; me.tip.textContent = ''; } if (st === 0 && me.started && !me.over) { me.over = true; me.onDone?.(); } }); // an error means: this video may not be shown here, so the next one is tried
export function show(host, song, { onDone, onNext } = {}) {
  close(); const me = now = { onDone }, card = me.card = el('section', 'player'), head = card.appendChild(el('div', 'pHead')), a = me.audio = card.appendChild(el('audio')), tip = card.appendChild(el('p', 'fine')); card.setAttribute('aria-label', 'Song'); head.append(el('p', '', song.title)); const bt = (t, f) => { const b = head.appendChild(el('button', 'btn', t)); b.type = 'button'; b.onclick = f; }; bt('Next song', onNext); bt('Close', () => close(true));
  a.controls = true; a.src = '/songs/' + song.file; a.onended = () => close(true); a.onerror = () => { if (now === me) { close(true); say('That song could not be loaded. Please try again.', 1); } }; host.append(card); a.play().catch(() => { if (now === me) tip.textContent = 'Tap ▶ to start.'; }); a.onplay = () => { tip.textContent = ''; };
}
export function close(told) { const me = now; if (!me) return; now = null; clearTimeout(me.late); if (me.audio) { me.audio.onerror = null; me.audio.pause(); } me.card.remove(); if (told) me.onDone?.(); }
export const playing = () => now;
let busy = false; async function song(q) {
  if (busy) return; busy = true; stopMic(); window.speechSynthesis?.cancel(); try { const s = await pick({ q }); if (!s) note(q, none); else { await count(); note(q, `🎶 Singing **${s.title}**`); show($('dock'), s, { onNext: () => song('another song') }); hooks.onDone?.(); } } catch (e) { say(e.message, 1); } busy = false;
}
async function play(q) {
  if (busy) return; busy = true; stopMic(); window.speechSynthesis?.cancel(); say('Finding the song… 🎵');
  try { const r = await original({ q }); say(''); note(q, r.list.length ? `🎵 Playing **${r.song.title}**${r.song.artist ? ` by ${r.song.artist}` : ''}` : `I could not find an official video of **${r.song.title}** that can play here. Try another song. 🎵`); if (r.list.length) video($('dock'), r, { onNext: () => play(NEXT) }); hooks.onDone?.(); } catch (e) { say(e.message, 1); } busy = false;
}
const spent = () => cfg.user?.guest && !(cfg.user.left?.voice > 0);
hooks.onSing = q => { if (!cfg || !allowed('ask') || !asksSong(q)) return false; if (!asksPlay(q)) song(q); else if (isPrivate()) return false; else if (spent()) hooks.onTrial('You have used your free voice questions and songs for today. Sign in, or come back after midnight.'); else play(q); return true; };
