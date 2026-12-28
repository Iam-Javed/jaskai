// Version 2: Meeting (captions + simple English) and Practice (US/UK voices). Ask mode lives in app.js.
import { net, steady } from './net.js';
import { openMenu, closeMenu } from './side.js';
import { $, el, hooks, openChat, connect, opt, save, cfg, allowed, pill, say, post, inline, phone, stopMic, listenTo, thumb } from './app.js';
import { segmenter, openAudio } from './hear.js';
import { TINY, soundOnly, redact, redactAll, share } from './privacy.js';

const near = o => o.scrollHeight - o.scrollTop - o.clientHeight < 120;
function print(out, node) { const s = near(out); out.querySelector('.hello')?.remove(); out.append(node); if (s) out.scrollTop = out.scrollHeight; }
const button = (t, f) => { const b = el('button', '', t); b.type = 'button'; b.onclick = () => f(b); return b; };
const copy = text => async b => { const t = b.textContent; try { await navigator.clipboard.writeText(text()); b.textContent = 'Copied'; } catch { b.textContent = 'Copy blocked'; } setTimeout(() => { b.textContent = t; }, 1500); };
const str = x => typeof x === 'string' ? x : '';
const idioms = (a, list) => { for (const i of Array.isArray(list) ? list : []) if (str(i?.phrase)) a.append(el('p', 'idiom', `“${i.phrase}” = ${str(i.meaning)}`)); };
const coach = async (kind, data) => (await post('coach', { kind, provider: opt.prov, data: redactAll(data) })).json();

/* ---------- mode switch ---------- */
export const TABS = { ask: () => allowed('ask') || allowed('upload'), meet: () => allowed('meeting'), prac: () => allowed('practice'), admin: () => !!cfg?.user && cfg.user.role === 'super' };
// Everyone sees every section. A locked one opens to a note instead of its tools, and the server refuses its requests too.
const ABOUT = { ask: ['Ask', 'Ask by voice or text and get a direct answer.'], meet: ['Meeting', 'Live captions of a call, explained in simple English, with replies you can use.'], prac: ['Practice', 'Listen to scrum and interview lines in US and UK accents, reply, and get a score.'] };
export function mode(m) {
  opt.mode = TABS[m] && (m !== 'admin' || !cfg || TABS.admin()) ? m : 'ask'; const shut = !!cfg && !TABS[opt.mode](); stopMic(); if (opt.mode !== 'meet') stopCapture(); speechSynthesis?.cancel();
  document.body.dataset.mode = opt.mode; document.body.toggleAttribute('data-locked', shut); $('gate').hidden = !shut; if (shut) { $('gateName').textContent = ABOUT[opt.mode][0] + ' is locked'; $('gateText').textContent = ABOUT[opt.mode][1] + (cfg.user?.guest ? ' Sign in to use it.' : ' Ask the app owner to switch it on for you.'); $('gateAgain').textContent = cfg.user?.guest ? 'Sign in' : 'Check again'; }
  $('barTitle').textContent = { meet: 'Meeting', prac: 'Practice', admin: 'Admin' }[opt.mode] || ''; for (const b of $('modes').children) { const no = !!cfg && !TABS[b.dataset.v](); b.classList.toggle('locked', no); if (no) b.title = cfg.user?.guest ? 'Sign in to use it.' : 'Locked. The app owner can switch it on.'; else b.removeAttribute('title'); } hooks.onMode?.(opt.mode); say('');
  hooks.onText = opt.mode === 'prac' ? reply : null; hooks.hold = opt.mode === 'prac';
  $('text').placeholder = opt.mode === 'prac' ? 'Your reply' : opt.agent ? 'Give me a goal' : 'Ask anything';
  for (const b of $('modes').children) b.setAttribute('aria-pressed', b.dataset.v === opt.mode); thumb(); save();
}
const fresh = () => { closeMenu(); if (opt.mode !== 'ask') mode('ask'); openChat(null); if (!phone()) $('text').focus(); };
$('newChat').onclick = $('newTop').onclick = fresh; hooks.onPick = () => { closeMenu(); if (opt.mode !== 'ask') mode('ask'); };
$('gateAgain').onclick = async e => { if (cfg?.user?.guest) return hooks.onTrial(''); const b = e.target; b.disabled = true; b.textContent = 'Checking…'; await connect(); b.disabled = false; b.textContent = 'Check again'; };
$('modes').onclick = e => { const v = e.target.closest('button')?.dataset.v; if (!v) return; closeMenu(); if (v === opt.mode) return; if (!phone() && document.startViewTransition && !matchMedia('(prefers-reduced-motion:reduce)').matches) document.startViewTransition(() => mode(v)); else { mode(v); glide(); } };
// On a phone the new section glides in while the menu slides away.
function glide() { if (matchMedia('(prefers-reduced-motion:reduce)').matches) return; for (const e of document.querySelectorAll('main.term, section.qs, #comp')) if (e.offsetParent) e.animate([{ opacity: 0, transform: 'translate3d(0,14px,0)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.32,.72,0,1)' }); }

/* ---------- meeting: capture ---------- */
let cap = null, agreed = false, lines = [], fails = 0;
const canTab = !!navigator.mediaDevices?.getDisplayMedia; $('tab').hidden = !canTab;
if (!canTab) $('room').classList.add('green-btn');
function capUI() {
  hooks.status = cap ? 'captions on' : ''; pill(); $('tab').hidden = !cap && !canTab;
  $('tab').classList.toggle('live', !!cap); $('tab').lastElementChild.textContent = cap ? 'Stop captions' : 'Caption a meeting tab'; $('room').hidden = !!cap;
  $('capTips').hidden = !!lines.length || !!cap; $('capCopy').hidden = $('capClear').hidden = !lines.length; $('capNotes').hidden = !lines.some(x => x.done && x.text);
}
function stopCapture(msg) {
  if (!cap) return; const c = cap; cap = null; c.close(); capUI(); say(msg || '');
}
async function start(src) {
  if (!cfg?.transcribe) return say('Captions need GROQ_API_KEY or OPENAI_API_KEY in Vercel.', 1);
  let stream;
  try {
    stream = src === 'tab'
      ? await navigator.mediaDevices.getDisplayMedia({ video: TINY, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, suppressLocalAudioPlayback: false }, systemAudio: 'include', selfBrowserSurface: 'exclude' })
      : await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (e) { return say(e.name === 'NotAllowedError' ? 'Permission was not given, so nothing is being captured.' : 'Could not capture the sound: ' + e.message, 1); }
  if (!stream.getAudioTracks().length) { stream.getTracks().forEach(t => t.stop()); return say('No sound was shared. Try again, pick the meeting’s tab and turn on “Also share tab audio”.', 1); }
  const seg = segmenter(cfg.slow ? { pause: 7, min: 80, hardPause: 20, longest: 200, onClip: caption } : { onClip: caption }); // free plans allow few requests
  const { sound, end } = soundOnly(stream); try { const off = await openAudio(sound, seg); cap = { close: () => { off(); end(); share(false); } }; fails = 0; if (src === 'tab') share(true); } catch { end(); return say('This browser cannot process live sound. Use Chrome or Edge.', 1); }
  stream.getAudioTracks()[0].onended = () => stopCapture('Sharing ended.');
  capUI(); say('Captions are on. They appear a moment after each pause.');
}
async function caption(pcm) {
  const ln = { text: '', done: false }, li = el('li', 'wait', '…'), s = near($('caps').parentElement); lines.push(ln); $('caps').append(li); capUI();
  const box = $('caps').parentElement; if (s) box.scrollTop = box.scrollHeight;
  try {
    ln.text = redact((await listenTo(pcm, 'meeting')).text.trim()); fails = 0;
  } catch (e) { if (++fails >= 3) stopCapture(); say(e.message, 1); }
  ln.done = true;
  if (ln.text) { li.textContent = ln.text; li.className = ''; } else { li.remove(); lines = lines.filter(x => x !== ln); }
  if (s) box.scrollTop = box.scrollHeight; capUI(); plan();
}

/* ---------- meeting: meaning ---------- */
let explaining = false, timer = 0;
const plan = () => { clearTimeout(timer); timer = setTimeout(explain, cfg.slow ? 4000 : 1200); };
async function explain() {
  if (explaining) return;
  const wait = lines.findIndex(x => !x.done), ready = wait < 0 ? lines : lines.slice(0, wait), fresh = ready.filter(x => !x.sent); if (!fresh.length) return;
  const at = lines.indexOf(fresh[0]); explaining = true; fresh.forEach(x => { x.sent = true; });
  try {
    const r = await coach('meeting', { name: opt.name, notes: opt.notes, earlier: lines.slice(Math.max(0, at - 12), at).map(x => x.text), newLines: fresh.map(x => x.text) });
    const a = el('article'), pts = (Array.isArray(r.points) ? r.points : []).slice(0, 3);
    for (const p of pts) if (str(p?.means)) { if (str(p.said)) a.append(el('p', 'said', `“${p.said}”`)); inline(a.appendChild(el('p')), p.means); idioms(a, p.idioms); }
    if (str(r.ask?.reply)) {
      const k = r.ask.fromNotes === true, y = a.appendChild(el('div', k ? 'you' : 'you gap'));
      y.append(el('p', 'lbl', k ? 'Asked to you. Reply from your notes:' : 'Asked to you. Not in your notes, so say:'), el('p', 'said', str(r.ask.question)), el('p', 'rep', r.ask.reply));
      const act = y.appendChild(el('div', 'act')); act.append(button('Copy reply', copy(() => r.ask.reply)));
    }
    if (a.childNodes.length) print($('mout'), a);
  } catch (e) { say('Could not explain that part: ' + e.message, 1); }
  explaining = false; if (lines.some(x => x.done && !x.sent)) plan();
}
let want = 'tab';
const begin = src => { want = src; if (agreed) start(src); else { $('sttName').textContent = cfg?.stt || 'the speech-to-text service'; $('ok').showModal(); } };
$('okGo').onclick = () => { agreed = true; $('ok').close(); start(want); }; $('okNo').onclick = () => $('ok').close();
$('tab').onclick = () => cap ? stopCapture() : begin('tab'); $('room').onclick = () => begin('mic');
$('capCopy').onclick = e => copy(() => lines.map(x => x.text).join('\n'))(e.target);
// Notes of the whole meeting: read in parts, each part added to the notes so far. Nothing is saved on the server.
let writingNotes = false; const pause = ms => new Promise(f => setTimeout(f, ms)), texts = (l, n) => (Array.isArray(l) ? l : []).map(x => str(x).trim()).filter(Boolean).slice(0, n);
$('capNotes').onclick = async e => {
  if (writingNotes) return; const b = e.target, all = lines.filter(x => x.done && x.text).map(x => x.text); if (!all.length) return; writingNotes = true; const parts = ['']; for (const t of all) { if (parts.at(-1).length + t.length > 8500) parts.push(''); parts[parts.length - 1] += t + '\n'; }
  try { let n = null; for (let i = 0; i < parts.length; i++) { b.textContent = parts.length > 1 ? `Writing ${i + 1} of ${parts.length}…` : 'Writing…'; for (let go = 0; ; go++) try { n = await coach('minutes', { name: opt.name, notesSoFar: n || undefined, lines: parts[i] }); break; } catch (x) { if (go > 3 || !/limit|busy|too long|reached/i.test(x.message) || /for today/.test(x.message)) throw x; b.textContent = 'Waiting for the free limit…'; await pause(20_000); } }
    const acts = (Array.isArray(n.actions) ? n.actions : []).filter(x => str(x?.what)).slice(0, 15), title = str(n.title) || 'Meeting notes', secs = [['Summary', texts(n.summary, 8)], ['Decisions', texts(n.decisions, 8)], ['Action items', acts.map(x => `${str(x.who) || 'Not said'}: ${x.what}${str(x.when) ? ` (by ${x.when})` : ''}`)], ['Open questions', texts(n.questions, 8)], ['Risks and blockers', texts(n.risks, 6)]].filter(x => x[1].length);
    const a = el('article', 'minutes'); a.append(el('h3', '', title)); for (const [h, l] of secs) { a.append(el('p', 'lbl', h)); const u = a.appendChild(el('ul')); for (const t of l) inline(u.appendChild(el('li')), t); }
    const act = a.appendChild(el('div', 'act')); act.append(button('Copy notes', copy(() => [title, ...secs.map(([h, l]) => `\n${h}\n${l.map(t => '- ' + t).join('\n')}`)].join('\n')))); if (acts.length) act.append(button('Copy as Jira tasks', copy(() => acts.map(x => `Summary: ${x.what}\nAssignee: ${str(x.who) || 'Not said'}\nDue: ${str(x.when) || 'Not said'}\nSource: ${title}`).join('\n\n')))); print($('mout'), a); a.scrollIntoView({ block: 'start', behavior: 'smooth' });
  } catch (x) { say('The notes could not be written: ' + x.message, 1); } writingNotes = false; b.textContent = 'Write notes';
};
$('capClear').onclick = () => { lines = []; $('caps').replaceChildren(); $('mout').replaceChildren(); capUI(); };

/* ---------- practice ---------- */
let cur = null, past = [], working = false;
function voice(lang) {
  const v = speechSynthesis.getVoices().filter(x => x.lang.replace('_', '-').startsWith(lang));
  return v.find(x => /natural|google/i.test(x.name)) || v[0];
}
function speak(rate) {
  if (!window.speechSynthesis) return say('This browser has no voices. Use Show text, or open the app in Chrome or Edge.', 1);
  stopMic(); speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(cur.line), v = voice(opt.pAcc); u.lang = opt.pAcc; if (v) u.voice = v; u.rate = rate;
  say(v ? '' : `No ${opt.pAcc === 'en-GB' ? 'UK' : 'US'} voice is installed here, so the accent may differ. Chrome and Edge have good ones.`); speechSynthesis.speak(u);
}
window.speechSynthesis?.getVoices();
function weak() { const w = Object.entries(opt.weak).filter(([, s]) => s < 7).map(([t]) => t).slice(-6); $('pWeak').textContent = w.length ? 'Practise more: ' + w.join(', ') : 'Topics you score low on will show here and come back in later rounds.'; return w; }
// Some lines are fetched in advance and kept on the device, so practice goes on while the network is away. A guest's tries are not spent on that.
const line = () => coach('line', { type: opt.pType, accent: opt.pAcc === 'en-GB' ? 'UK' : 'US', earlierLines: [...past, ...ahead().map(x => x.line)].slice(-10), weakTopics: weak(), notes: opt.notes });
const ahead = () => { const k = opt.pType + opt.pAcc; if (opt.ahead?.k !== k) opt.ahead = { k, list: [] }; return opt.ahead.list; };
let filling = false; async function fillUp() { if (filling) return; filling = true; try { while (ahead().length < 3 && !net.lost) { const l = ahead(), r = await line(); if (!str(r.line)) break; l.push({ line: r.line, means: str(r.means), idioms: r.idioms, topic: str(r.topic) }); save(); } } catch {} filling = false; }
async function next() {
  if (working) return; working = true; $('next').disabled = true; say('Preparing the next line…');
  try {
    const r = ahead().shift() || await line(); if (cfg?.user && !cfg.user.guest) fillUp();
    if (!str(r.line)) throw Error('No line came back. Try again.');
    if (cfg?.user?.guest) connect(); cur = { ...r, answered: false }; past.push(r.line); const me = cur;
    const a = el('article'), t = a.appendChild(el('p', 'q', 'Listen first, then reply')), act = a.appendChild(el('div', 'act'));
    const only = f => () => { if (cur === me) f(); };
    act.append(button('Play again', only(() => speak(+opt.pRate))), button('Slower', only(() => speak(.6))), button('Show text', b => { t.textContent = me.line; b.remove(); const m = el('div'); inline(m.appendChild(el('p')), str(me.means)); idioms(m, me.idioms); act.before(m); }));
    print($('pout'), a); $('pout').scrollTop = 1e9; say(''); speak(+opt.pRate);
  } catch (e) { say(e.message, 1); }
  working = false; $('next').disabled = false;
}
async function reply(text) {
  if (!cur || cur.answered) { $('text').value = text; $('text').dispatchEvent(new Event('input')); return say('Press Next line first.', 1); }
  const me = cur; me.answered = true; stopMic(); speechSynthesis?.cancel(); const a = el('article'); a.append(el('p', 'q', text)); const p = a.appendChild(el('p', 'said', 'Checking your reply… ')); print($('pout'), a); $('pout').scrollTop = 1e9;
  try {
    const r = await steady(() => coach('score', { type: opt.pType, line: me.line, reply: text }), { onHold: () => { p.textContent = 'No internet. Your reply is kept and scored when it is back. '; }, onBack: () => { p.textContent = 'Checking your reply… '; } }), n = Math.max(1, Math.min(10, Math.round(+r.score) || 1)); p.remove();
    a.append(el('p', 'score', n + '/10'), el('p', '', r.understood ? 'You understood the line.' : 'You missed the meaning: ' + str(me.means)));
    for (const [k, v] of [['Good', r.good], ['Fix', r.fix], ['Better reply', r.better]]) if (str(v)) inline(a.appendChild(el('p')), `**${k}:** ${v}`);
    a.append(el('p', 'said', 'They said: ' + me.line)); if (str(me.topic)) { delete opt.weak[me.topic]; opt.weak[me.topic] = n; opt.weak = Object.fromEntries(Object.entries(opt.weak).slice(-40)); }
    weak(); save(); $('pout').scrollTop = 1e9;
  } catch (e) { p.textContent = e.message; p.className = 'bad'; me.answered = false; $('text').value = text; $('text').dispatchEvent(new Event('input')); }
}
$('next').onclick = next;
for (const id of ['name', 'notes', 'pType', 'pAcc', 'pRate']) { $(id).value = opt[id]; $(id).addEventListener('input', e => { opt[id] = e.target.value; save(); }); }

weak(); capUI(); mode(opt.mode);
