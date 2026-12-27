// The original song, in YouTube's own player. It is made only when a song is asked for, so nothing of YouTube loads before.
import { $, el, cfg, opt, save, api, allowed, hooks, say, isPrivate, stopMic, note } from './app.js';
import { asksSong } from './hear.js';
const AT = 'https://www.youtube-nocookie.com', heard = []; let now = null;
export const playing = () => now;
export const pickSong = async (want, signal) => { const r = await (await api('transcribe', { method: 'PUT', signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ do: 'song', language: opt.songLang || undefined, skip: heard.slice(-15), ...want }) })).json(); heard.push(r.song.title); if (r.said) { opt.songLang = r.song.language; save(); } return r; };
// host: where it is shown. onDone: the song ended or was closed.
export function show(host, r, { onDone, onNext } = {}) {
  close(); const me = now = { r, at: 0, onDone, started: false }, card = me.card = el('section', 'player'); card.setAttribute('aria-label', 'Song'); const head = card.appendChild(el('div', 'pHead')), name = head.appendChild(el('p')), box = card.appendChild(el('div', 'pBox')), tip = card.appendChild(el('p', 'fine'));
  name.append(el('b', '', r.song.title), el('span', '', r.song.artist ? ' · ' + r.song.artist : '')); const bt = (t, f) => { const b = head.appendChild(el('button', 'btn', t)); b.type = 'button'; b.onclick = f; return b; }; if (onNext) bt('Next song', onNext); bt('Close', () => close(true));
  const load = () => { const v = r.list[me.at]; clearTimeout(me.late); if (!v) { box.remove(); tip.textContent = ''; const a = tip.appendChild(el('a', '', 'This song cannot be played here. Open it on YouTube')); a.href = r.link; a.target = '_blank'; a.rel = 'noopener noreferrer'; return onDone?.(); }
    const f = me.frame = el('iframe'); f.title = v.title; f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.allowFullscreen = true; f.referrerPolicy = 'strict-origin-when-cross-origin'; f.src = `${AT}/embed/${v.id}?autoplay=1&playsinline=1&rel=0&enablejsapi=1&origin=${encodeURIComponent(location.origin)}`;
    const tell = () => { for (const m of [{ event: 'listening', id: 1, channel: 'widget' }, { event: 'command', func: 'addEventListener', args: ['onError'] }, { event: 'command', func: 'addEventListener', args: ['onStateChange'] }]) f.contentWindow?.postMessage(JSON.stringify(m), AT); }; f.onload = () => { tell(); setTimeout(tell, 700); }; box.replaceChildren(f); me.late = setTimeout(() => { if (now === me && !me.started) tip.textContent = 'Tap ▶ on the video if it did not start by itself.'; }, 4500); };
  me.next = () => { me.at++; load(); }; me.tip = tip; host.append(card); load(); return me;
}
addEventListener('message', e => { const me = now; if (e.origin !== AT || !me || e.source !== me.frame?.contentWindow) return; let m; try { m = JSON.parse(e.data); } catch { return; } const st = m.event === 'onStateChange' ? m.info : m.info?.playerState; if (m.event === 'onError') return me.next(); if (st === 1) { me.started = true; me.tip.textContent = ''; } if (st === 0 && me.started && !me.over) { me.over = true; me.onDone?.(); } }); // an error means: this video may not be shown here, so the next one is tried
export function close(told) { const me = now; if (!me) return; now = null; clearTimeout(me.late); me.card.remove(); if (told) me.onDone?.(); }
let busy = false; async function song(q) {
  if (busy) return; busy = true; stopMic(); window.speechSynthesis?.cancel(); say('Finding the song… 🎵');
  try { const r = await pickSong({ q }); say(''); note(q, r.list.length ? `🎵 Playing the original: **${r.song.title}**${r.song.artist ? ` by ${r.song.artist}` : ''}` : `I could not find a video of **${r.song.title}** that can play here. Open it on YouTube below. 🎵`, [{ title: 'Open on YouTube', url: r.list[0] ? 'https://www.youtube.com/watch?v=' + r.list[0].id : r.link }]); if (r.list.length) show($('dock'), r, { onNext: () => song(/\b(random|any)\b/i.test(q) || asksSong(q) ? q : 'another song') }); hooks.onDone?.(); } catch (e) { say(e.message, 1); } busy = false;
}
hooks.onSing = q => !isPrivate() && !!cfg && allowed('ask') && asksSong(q) && (cfg.user?.guest && !(cfg.user.left?.voice > 0) ? hooks.onTrial('You have used your free voice questions and songs for today. Sign in, or come back after midnight.') : song(q), true);
