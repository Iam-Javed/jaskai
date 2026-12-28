// A person in voice calls who is busy with something and talks with you meanwhile, like a friend on a call. The people do not exist: the scenes were made with AI, and the call says so.
// faces/scenes.json: { "male": [{ "talk": "male-desk-talk.mp4", "listen": "male-desk-listen.mp4", "still": "male-desk.webp" }], "female": [] }. Both clips are loops of one take, so one melts into the other.
let all = null; const last = {};
const list = async () => all ||= await (await fetch('/faces/scenes.json', { cache: 'no-cache' })).json();
const good = s => ['talk', 'listen', 'still'].every(k => /^[\w-]+\.(mp4|webp)$/.test(s?.[k]));
// Puts the scene into box. now() gives { speak }. Returns a function that removes it. fail: there is no scene, or this device cannot play it.
export function scene(box, who, now, fail) {
  const stage = document.createElement('div'); stage.id = 'stage'; let on = true, tick = 0, late = 0; const end = () => { on = false; clearInterval(tick); clearTimeout(late); for (const v of stage.querySelectorAll('video')) { v.pause(); v.removeAttribute('src'); v.load(); } stage.remove(); delete box.dataset.scene; }, no = () => { if (on) { end(); fail?.(); } };
  list().then(l => {
    if (!on) return; const fits = (l[who] || []).filter(good); if (!fits.length) return no(); const left = fits.filter(s => s !== last[who]), s = last[who] = (left.length ? left : fits)[Math.random() * (left.length || fits.length) | 0]; // another one than last time
    const clip = k => { const v = document.createElement('video'); v.muted = v.loop = v.playsInline = true; v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.disablePictureInPicture = true; v.preload = 'auto'; v.poster = '/faces/' + s.still; v.src = '/faces/' + s[k]; v.tabIndex = -1; v.setAttribute('aria-hidden', 'true'); v.onerror = no; return v; }, listen = clip('listen'), talk = clip('talk'), tag = document.createElement('span'); tag.textContent = 'AI'; tag.title = 'Made with AI. This is not a real person.';
    stage.append(listen, talk, tag); box.prepend(stage); box.dataset.scene = who; for (const v of [listen, talk]) v.play().catch(() => {}); late = setTimeout(() => { if (listen.readyState < 2) no(); }, 9000);
    let quiet = 0; tick = setInterval(() => { const t = performance.now(); if (now().speak) quiet = t; const say = quiet && t - quiet < 420; if (stage.classList.contains('say') !== !!say) stage.classList.toggle('say', !!say); for (const v of [listen, talk]) if (v.paused && !document.hidden) v.play().catch(() => {}); }, 60); // a short pause between words is not the end of talking
  }).catch(no);
  return end;
}
