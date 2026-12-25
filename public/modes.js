// Version 2: Meeting (captions + simple English) and Practice (US/UK voices). Ask mode lives in app.js.
import { $, el, hooks, opt, save, cfg, pill, say, api, post, inline, wav, RATE, stopMic } from './app.js';

const near = o => o.scrollHeight - o.scrollTop - o.clientHeight < 120;
function print(out, node) { const s = near(out); out.querySelector('.hello')?.remove(); out.append(node); if (s) out.scrollTop = out.scrollHeight; }
const button = (t, f) => { const b = el('button', '', t); b.type = 'button'; b.onclick = () => f(b); return b; };
const copy = text => async b => { const t = b.textContent; try { await navigator.clipboard.writeText(text()); b.textContent = 'Copied'; } catch { b.textContent = 'Copy blocked'; } setTimeout(() => { b.textContent = t; }, 1500); };
const str = x => typeof x === 'string' ? x : '';
const idioms = (a, list) => { for (const i of Array.isArray(list) ? list : []) if (str(i?.phrase)) a.append(el('p', 'idiom', `“${i.phrase}” = ${str(i.meaning)}`)); };
const coach = async (kind, data) => (await post('coach', { kind, provider: opt.prov, data })).json();

/* ---------- mode switch ---------- */
function mode(m) {
  opt.mode = ['ask', 'meet', 'prac'].includes(m) ? m : 'ask'; stopMic(); if (opt.mode !== 'meet') stopCapture(); speechSynthesis?.cancel();
  document.body.dataset.mode = opt.mode; say('');
  hooks.onText = opt.mode === 'prac' ? reply : null; hooks.hold = opt.mode === 'prac';
  $('text').placeholder = opt.mode === 'prac' ? 'Your reply' : 'Type a question';
  for (const b of $('modes').children) b.setAttribute('aria-pressed', b.dataset.v === opt.mode); save();
}
$('modes').onclick = e => { if (e.target.dataset.v) mode(e.target.dataset.v); };

/* ---------- meeting: capture ---------- */
let cap = null, agreed = false, lines = [], fails = 0;
const canTab = !!navigator.mediaDevices?.getDisplayMedia; $('tab').hidden = !canTab;
if (!canTab) $('room').classList.add('green-btn');
function capUI() {
  hooks.status = cap ? 'captions on' : ''; pill(); $('tab').hidden = !cap && !canTab;
  $('tab').classList.toggle('live', !!cap); $('tab').lastElementChild.textContent = cap ? 'Stop captions' : 'Caption a meeting tab'; $('room').hidden = !!cap;
  $('capTips').hidden = !!lines.length || !!cap; $('capCopy').hidden = $('capClear').hidden = !lines.length;
}
function stopCapture(msg) {
  if (!cap) return; const c = cap; cap = null; c.cut(); c.stream.getTracks().forEach(t => t.stop()); c.ac.close(); capUI(); say(msg || '');
}
async function start(src) {
  if (!cfg?.transcribe) return say('Captions need GROQ_API_KEY or OPENAI_API_KEY in Vercel.', 1);
  let stream;
  try {
    stream = src === 'tab'
      ? await navigator.mediaDevices.getDisplayMedia({ video: true, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, suppressLocalAudioPlayback: false }, systemAudio: 'include', selfBrowserSurface: 'exclude' })
      : await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (e) { return say(e.name === 'NotAllowedError' ? 'Permission was not given, so nothing is being captured.' : 'Could not capture the sound: ' + e.message, 1); }
  if (!stream.getAudioTracks().length) { stream.getTracks().forEach(t => t.stop()); return say('No sound was shared. Try again, pick the meeting’s tab and turn on “Also share tab audio”.', 1); }
  let ac;
  try {
    ac = new AudioContext({ sampleRate: RATE }); await ac.audioWorklet.addModule('/tap.js');
    const node = new AudioWorkletNode(ac, 'tap'), seg = segmenter(); node.port.onmessage = e => seg.push(e.data);
    ac.createMediaStreamSource(new MediaStream(stream.getAudioTracks())).connect(node).connect(ac.destination);
    cap = { stream, ac, cut: seg.cut }; fails = 0; await ac.resume();
  } catch { stream.getTracks().forEach(t => t.stop()); ac?.close(); cap = null; return say('This browser cannot process live sound. Use Chrome or Edge.', 1); }
  stream.getAudioTracks()[0].onended = () => stopCapture('Sharing ended.');
  capUI(); say('Captions are on. They appear a moment after each pause.');
}
// Splits speech at pauses. The threshold follows the background noise.
function segmenter() {
  let buf = [], voiced = 0, quiet = 0, floor = .01;
  const cut = () => { if (voiced >= 4) { const p = new Float32Array(buf.length * 1600); buf.forEach((b, i) => p.set(b, i * 1600)); caption(p); } buf = []; voiced = quiet = 0; };
  return { cut, push(b) {
    let s = 0; for (const v of b) s += v * v; const rms = Math.sqrt(s / b.length);
    floor = Math.min(.02, rms < floor ? rms : floor * 1.01 + 1e-6);
    const loud = rms > Math.max(.006, floor * 2.5); buf.push(b);
    if (loud) { voiced++; quiet = 0; } else quiet++;
    if (!voiced) { if (buf.length > 3) buf.shift(); } else if (cfg.slow ? (quiet >= 7 && buf.length >= 80) || quiet >= 20 || buf.length >= 200 : quiet >= 7 || buf.length >= 120) cut(); // free plans allow few requests
  } };
}
async function caption(pcm) {
  const ln = { text: '', done: false }, li = el('li', 'wait', '…'), s = near($('caps').parentElement); lines.push(ln); $('caps').append(li); capUI();
  const box = $('caps').parentElement; if (s) box.scrollTop = box.scrollHeight;
  try {
    const r = await api('transcribe', { method: 'POST', headers: { 'content-type': 'application/octet-stream', 'x-audio-ext': 'wav' }, body: wav(pcm) });
    ln.text = (await r.json()).text.trim(); fails = 0;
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
async function next() {
  if (working) return; working = true; $('next').disabled = true; say('Preparing the next line…');
  try {
    const r = await coach('line', { type: opt.pType, accent: opt.pAcc === 'en-GB' ? 'UK' : 'US', earlierLines: past.slice(-10), weakTopics: weak(), notes: opt.notes });
    if (!str(r.line)) throw Error('No line came back. Try again.');
    cur = { ...r, answered: false }; past.push(r.line); const me = cur;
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
    const r = await coach('score', { type: opt.pType, line: me.line, reply: text }), n = Math.max(1, Math.min(10, Math.round(+r.score) || 1)); p.remove();
    a.append(el('p', 'score', n + '/10'), el('p', '', r.understood ? 'You understood the line.' : 'You missed the meaning: ' + str(me.means)));
    for (const [k, v] of [['Good', r.good], ['Fix', r.fix], ['Better reply', r.better]]) if (str(v)) inline(a.appendChild(el('p')), `**${k}:** ${v}`);
    a.append(el('p', 'said', 'They said: ' + me.line)); if (str(me.topic)) { delete opt.weak[me.topic]; opt.weak[me.topic] = n; opt.weak = Object.fromEntries(Object.entries(opt.weak).slice(-40)); }
    weak(); save(); $('pout').scrollTop = 1e9;
  } catch (e) { p.textContent = e.message; p.className = 'bad'; me.answered = false; $('text').value = text; $('text').dispatchEvent(new Event('input')); }
}
$('next').onclick = next;
for (const id of ['name', 'notes', 'pType', 'pAcc', 'pRate']) { $(id).value = opt[id]; $(id).addEventListener('input', e => { opt[id] = e.target.value; save(); }); }

weak(); capUI(); mode(opt.mode);
