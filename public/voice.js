// Voice mode: a spoken conversation. The microphone stays open, JaskAi answers with a voice, and it can be interrupted.
// Two engines: live (Google's Live API, voice to voice) and private (speech to text, an answer, a voice of this device).
// Private is used for chats with private data, and when live is not available.
import { $, cfg, opt, save, post, api, allowed, hooks, say, stopMic, listenTo, isPrivate, pastTurns, spokenTurn, converse, pill } from './app.js';
import { openAudio, segmenter, loadVoiceDetector, RATE } from './hear.js';
import { orb } from './orb.js';
import { scene } from './avatar.js';
import { pick, count, none, show, original, named, video, close as shut, playing } from './player.js';
import { crowd } from './voices.js';
import { net, onNet, back, isLost, steady } from './net.js';
import { record, name } from './song.js';
const box = $('voice'), send = async (o, signal) => (await api('transcribe', { method: 'PUT', signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify(o) })).json();
const TEXT = { wait: 'Connecting…', listen: 'Listening', think: 'Thinking…', speak: 'Tap the picture to interrupt', sing: 'Singing 🎶', mute: 'Microphone is off' };
let call = null; // the running conversation

const b64 = f => { const b = new Uint8Array(f.length * 2), v = new DataView(b.buffer); for (let i = 0; i < f.length; i++) v.setInt16(i * 2, Math.max(-1, Math.min(1, f[i])) * 32767, true); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return btoa(s); };
const pcm = s => { const t = atob(s), n = t.length >> 1, f = new Float32Array(n); for (let i = 0; i < n; i++) { let x = t.charCodeAt(i * 2) | t.charCodeAt(i * 2 + 1) << 8; if (x > 32767) x -= 65536; f[i] = x / 32768; } return f; };

const CLEAN = { audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } };
async function ear(c) { // the microphone again, after it listened to music
  const m = await navigator.mediaDevices.getUserMedia(CLEAN); if (call !== c) return m.getTracks().forEach(t => t.stop()); c.mic = m; m.getAudioTracks()[0].onended = () => { if (call === c && c.mic === m) end('The microphone was disconnected.'); }; if (c.mute) m.getAudioTracks()[0].enabled = false;
  const shut = await openAudio(m, c.ear, false); if (call !== c) return shut(); c.shut = shut;
}
// What stands for the voice: a person in a scene, or the circle of light if that is chosen, there is no scene, or the internet is slow.
function look(c) {
  c.orb?.(); const now = () => ({ level: c.level, an: c.play.size ? c.an : null, lag: Math.min(400, 60 + (c.out.outputLatency || 0) * 1000 - 32), speak: c.state === 'speak', think: c.state === 'think' || c.state === 'wait' }), light = () => { if (call === c) c.orb = orb($('orb'), now); };
  if (opt.face === 'light' || net.slow) light(); else c.orb = scene(box, opt.vg === 'male' ? 'male' : 'female', now, light);
}
async function begin() {
  if (call) return; if (!cfg) return; if (!allowed('ask')) return say('Asking is locked for your account. The app owner can switch it on.', 1);
  if (cfg.user?.guest && !(cfg.user.left?.voice > 0)) return hooks.onTrial('You have used your free voice questions. Sign in to continue.');
  stopMic(); window.speechSynthesis?.cancel(); const c = call = { state: '', mute: false, level: 0, live: null, early: [], you: '', me: '', links: [], ac: new AbortController(), fails: 0, rich: cfg.live && !isPrivate() && !net.slow, song: false };
  c.out = new AudioContext(); c.out.resume(); c.an = c.out.createAnalyser(); c.an.fftSize = 1024; c.an.smoothingTimeConstant = 0; c.hold = c.out.createDelay(.2); c.hold.delayTime.value = .06; c.an.connect(c.hold); c.hold.connect(c.out.destination); c.play = new Set(); c.at = 0;
  if (window.speechSynthesis) speechSynthesis.speak(new SpeechSynthesisUtterance('')); // lets a phone speak later without another tap
  who(); $('vYou').textContent = $('vMe').textContent = $('vText').value = ''; $('vMute').setAttribute('aria-pressed', false); $('vAll').hidden = true; shut(); delete box.dataset.song; hooks.status = 'voice on'; document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })); box.showModal(); set(c, 'wait');
  look(c); const wave = new Uint8Array(1024); (function beat() { if (call !== c) return; if (c.play.size) { c.an.getByteTimeDomainData(wave); let s = 0; for (const v of wave) s += (v - 128) ** 2; c.level = Math.min(1, Math.sqrt(s / 1024) / 30); } else if (c.state === 'speak') c.level = .35 + .25 * Math.sin(performance.now() / 130); else if (c.state !== 'listen') c.level = 0; requestAnimationFrame(beat); })();
  navigator.wakeLock?.request('screen').then(w => { if (call === c) c.lock = w; else w.release(); }).catch(() => {});
  if (c.rich) { c.pre = start(c); c.pre.catch(() => {}); } // the line is prepared while the microphone opens
  let mic; try { mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } }); } catch (e) { end(); return say(e.name === 'NotFoundError' ? 'No microphone was found.' : 'Microphone is blocked. Allow it for this site in your browser settings, then try again.', 1); }
  if (call !== c) return mic.getTracks().forEach(t => t.stop()); c.mic = mic; mic.getAudioTracks()[0].onended = () => { if (call === c) end('The microphone was disconnected.'); };
  c.ear = { cut() {}, push: (b, speech) => sound(c, b, speech) }; try { c.shut = await openAudio(mic, c.ear, !c.rich); } catch { mic.getTracks().forEach(t => t.stop()); end('This browser cannot process live sound. Use Chrome, Edge or Safari.'); return; }
  if (call !== c) return c.shut(); c.rich ? live(c) : plain(c); if (net.slow && !c.rich && !isPrivate() && c.state === 'listen') $('vState').textContent = 'Light call for slow internet. Speak now';
}
function set(c, s, note) { if (call !== c) return; c.state = s; box.dataset.s = s; $('vState').textContent = note || (c.song ? (c.song === 'play' ? 'Playing 🎵' : TEXT.sing) : c.mute && s === 'listen' ? TEXT.mute : TEXT[s]); $('vState').className = note ? 'bad' : ''; if (c.mute && s === 'listen') box.dataset.s = 'mute'; }
const words = (you, me) => { if (you != null) $('vYou').textContent = you; if (me != null) $('vMe').textContent = me; const b = $('vCap'); b.scrollTop = b.scrollHeight; };
function sound(c, b, speech) { // every 0.1 s of microphone sound
  if (call !== c) return; let s = 0; for (const v of b) s += v * v; if (c.state === 'listen') c.level = c.mute ? 0 : Math.min(1, Math.sqrt(s / b.length) * 9);
  if (c.mute) return; if (c.seg) { if (c.state === 'listen') c.seg.push(b, speech); return; }
  if (c.song) b = new Float32Array(b.length); // the song from the loudspeaker is not taken for speech
  else listenWho(c, b, Math.sqrt(s / b.length));
  if (c.ready && c.ws.readyState === 1) c.ws.send(JSON.stringify({ realtimeInput: { audio: { data: b64(b), mimeType: `audio/pcm;rate=${RATE}` } } })); else { c.early.push(b.slice()); if (c.early.length > (c.holding ? 300 : 80)) c.early.shift(); } // words said while connecting are not lost
}
export function end(why) {
  const c = call; if (!c) return; if (c.you || c.me) keep(c); call = null; if (c.song) shut(); delete box.dataset.song; c.ac.abort(); c.orb?.(); quiet(c); c.shut?.(); if (!c.shut) c.mic?.getTracks().forEach(t => t.stop()); if (c.ws) { c.ws.onclose = c.ws.onmessage = null; c.ws.close(); } clearInterval(c.watch); window.speechSynthesis?.cancel(); c.out.close().catch(() => {}); c.lock?.release().catch(() => {}); hooks.status = ''; pill(); if (box.open) box.close(); say(why || '', !!why); hooks.onDone?.();
}

/* ---------- live: voice to voice ---------- */
function quiet(c) { for (const s of c.play) { s.onended = null; try { s.stop(); } catch {} } c.play.clear(); c.at = 0; }
// One person or several? Noticed by itself: by the height of the voices here, and by the AI, which hears who talks (several_people).
function listenWho(c, b, loud) { if (c.play.size) { c.said = []; c.calm = 0; return; } c.said ??= []; if (loud > .012) { c.said.push(b.slice()); c.calm = 0; if (c.said.length > 60) c.said.shift(); } else if (c.said.length && ++c.calm > 3) { const l = c.said; c.said = []; if (l.length < 6) return; const x = new Float32Array(l.reduce((n, y) => n + y.length, 0)); let o = 0; for (const y of l) { x.set(y, o); o += y.length; } c.crowd ??= crowd(); group(c, c.crowd.said(x)); } }
function group(c, on) { if (!!c.group === on || c.seg) return; c.group = on; $('vAll').hidden = !on; c.renew = true; } // the line is renewed at the next quiet moment, with a little more time for the next person to join in
function speak(c, part) { const f = pcm(part.data), rate = +part.mimeType?.match(/rate=(\d+)/)?.[1] || 24000; if (!f.length) return; const b = c.out.createBuffer(1, f.length, rate), s = c.out.createBufferSource(); b.copyToChannel(f, 0); s.buffer = b; s.connect(c.an); c.at = Math.max(c.at, c.out.currentTime + .06); s.start(c.at); c.at += b.duration; c.play.add(s); if (c.state !== 'speak') set(c, 'speak'); s.onended = () => { c.play.delete(s); if (!c.play.size && c.over && call === c) { set(c, 'listen'); if (c.renew) again(c); } }; }
function keep(c) { const q = c.you.trim(), a = c.me.trim(), l = c.links; c.you = c.me = ''; c.links = []; if (!a) return; spokenTurn(q, a, l, c.by); send({ do: 'log', q, a, group: c.group || undefined }).catch(() => {}); }
const again = c => { c.renew = false; const w = c.ws; if (w) { w.onclose = w.onmessage = null; w.close(); } live(c); }; // the service ends a line after some minutes, so a new one takes over and knows the conversation
const start = c => send({ do: 'start', group: c.group || undefined, pass: c.pass, basic: c.basic || undefined, gender: opt.vg, accent: c.accent || 'Indian', terms: [opt.name, opt.terms].filter(Boolean).join(', ') || undefined, messages: pastTurns() }, c.ac.signal);
// The network went away during a call: the call stays open, goes on by itself, and nothing that was asked is lost.
async function hold(c) {
  c.holding = true; const show = () => { if (call === c && c.holding && !c.play.size) set(c, 'wait', 'No internet. I am still here and go on when it is back'); }; show(); const t = setInterval(show, 1000), late = AbortSignal.timeout(600_000);
  try { await back(AbortSignal.any([c.ac.signal, late])); } catch { if (call === c) end('The network did not come back, so the call was ended.'); return false; } finally { clearInterval(t); c.holding = false; }
  if (call !== c) return false; if (!c.early.some(b => b.some(v => Math.abs(v) > .03))) c.early = []; if (!c.play.size) set(c, 'wait'); return true;
}
onNet(lost => { const c = call, w = c?.ws; if (!lost || !w) return; w.onclose?.({ code: 0, reason: 'offline' }); w.onmessage = null; try { w.close(); } catch {} });
async function live(c) {
  c.ready = false; c.over = true; let d; try { d = await (c.pre || start(c)); c.pre = null; } catch (e) { c.pre = null; if (call !== c) return; if (isLost(e)) { if (await hold(c)) live(c); return; } if (/sign in|used your|turned off/i.test(e.message)) return end(e.message); return plain(c); }
  if (call !== c) return; const w = c.ws = new WebSocket(d.url), late = setTimeout(() => { if (!c.ready && c.ws === w) w.close(); }, 9000); let line = Promise.resolve();
  w.onopen = () => w.send(JSON.stringify({ setup: { model: d.model } })); c.by = d.name || ''; c.pass = d.pass;
  w.onmessage = e => { line = line.then(async () => { if (call !== c || c.ws !== w) return; let m; try { m = JSON.parse(typeof e.data === 'string' ? e.data : await e.data.text()); } catch { return; } heard(c, w, m); }); };
  w.onclose = e => { clearTimeout(late); if (call !== c || c.ws !== w) return; send({ do: 'note', what: `closed ${e.code} ${e.reason || ''}` }).catch(() => {}); const was = c.ready; c.ready = false; if (c.you && !c.me && !c.typed) { c.typed = c.you; c.you = ''; } /* asked but not answered yet */ if (c.you || c.me) keep(c); if (net.lost) { c.ws = null; c.over = true; return live(c); } if (was ? c.fails++ < 3 : (c.basic || 0) < 2) { if (!was) c.basic = (c.basic || 0) + (c.accent && c.accent !== 'Indian' ? 1 : 2); live(c); } else { quiet(c); plain(c); } };
}
function heard(c, w, m) {
  if (m.setupComplete) { c.ready = true; send({ do: 'note', what: 'connected' + ` level ${c.basic || 0}` }).catch(() => {}); for (const b of c.early) w.send(JSON.stringify({ realtimeInput: { audio: { data: b64(b), mimeType: `audio/pcm;rate=${RATE}` } } })); c.early = []; if (c.typed) { type(c, c.typed); c.typed = ''; } else if (c.hello) { c.hello = false; w.send(JSON.stringify({ realtimeInput: { text: '(Your voice was just changed as they wished. Say one short, happy sentence in it, in the language they were speaking, and ask how it sounds.)' } })); } if (c.state === 'wait' || (c.state === 'think' && c.over && !c.asked)) set(c, 'listen'); return; }
  if (m.goAway) { c.renew = true; if (c.over && !c.play.size) again(c); return; }
  if (m.toolCall) return void tools(c, w, m.toolCall.functionCalls || []);
  const s = m.serverContent; if (!s) return;
  if (s.interrupted) { c.hush = false; quiet(c); if (c.me) keep(c); c.over = true; set(c, 'listen'); }
  if (s.inputTranscription?.text) { if (c.me && c.over) { c.me = ''; } if (!c.you) words('', ''); c.you += s.inputTranscription.text; words(c.you.trim()); }
  if (s.modelTurn || s.outputTranscription) c.over = false;
  if (s.outputTranscription?.text && !c.song) { c.me += s.outputTranscription.text; words(null, c.me.trim()); }
  for (const p of s.modelTurn?.parts || []) if (p.inlineData?.data && !c.hush) { speak(c, p.inlineData); }
  if (c.me) c.asked = false;
  if (s.turnComplete) { c.over = true; c.hush = false; c.fails = 0; if (!c.asked) keep(c); /* the end of an answer that was cut off must not take the new question with it */ if (!c.play.size) { set(c, 'listen'); if (c.renew) again(c); } }
}
// Another voice needs a new line. The conversation goes on where it was.
function voiceTo(c, gender, accent) {
  if (['female', 'male'].includes(gender)) { const other = opt.vg !== gender; opt.vg = gender; save(); if (other) look(c); } if (accent && !/^same$/i.test(accent)) c.accent = String(accent).slice(0, 30); who(); if (c.seg) return; c.hello = true; c.basic = 0; quiet(c); if (c.me) keep(c); c.over = true; c.hush = false; set(c, 'think', ''); again(c);
}
const who = () => { $('vWho').textContent = (opt.vg === 'male' ? 'Male' : 'Female') + ' voice'; };
$('vWho').onclick = () => { if (call) voiceTo(call, opt.vg === 'male' ? 'female' : 'male'); };
// A song during a call. The microphone rests while it plays; closing it, typing or the end of the song brings the talk back.
async function song(c, want, answer) {
  quiet(c); set(c, 'think', ''); let s; try { s = await pick(want); if (!s) return answer(none); await count(c.ac.signal); } catch (e) { return answer('No song now. Say this kindly in one sentence, in their language: ' + e.message); } if (call !== c) return;
  c.me = `🎶 Singing ${s.title}`; c.hush = true; words(null, c.me); keep(c); c.song = true; box.dataset.song = ''; set(c, 'listen');
  const over = () => { if (call !== c) return; c.song = false; delete box.dataset.song; shut(); set(c, 'listen'); if (c.renew) again(c); }; show($('vSong'), s, { onDone: over, onNext: () => { c.song = false; song(c, {}, () => over()); } });
  answer('Your song is playing now. Say nothing at all until the person speaks to you again.');
}
// The original of a song during a call, by its singer.
async function play(c, want, answer) {
  quiet(c); set(c, 'think', ''); $('vState').textContent = 'Finding the song… 🎵'; let r; try { r = await original(want, c.ac.signal); } catch (e) { return answer('No song now. Say this kindly in one sentence, in their language: ' + e.message); } if (call !== c) return;
  if (!r.list.length) return answer(`${r.song.title} was not found. Say so in one sentence and offer another song.`);
  c.me = `🎵 Playing ${named(r)}`; c.hush = true; words(null, c.me); keep(c); c.song = 'play'; box.dataset.song = ''; set(c, 'listen');
  const over = () => { if (call !== c) return; c.song = false; delete box.dataset.song; shut(); set(c, 'listen'); if (c.renew) again(c); }; video($('vSong'), r, { onDone: over, onNext: () => { c.song = false; play(c, { q: 'play another song', language: r.song.language }, () => over()); } });
  answer('The original is playing now. Say nothing at all until the person speaks to you again.');
}
async function tools(c, w, calls) {
  const v = calls.find(f => f.name === 'change_voice'); if (v) return voiceTo(c, String(v.args?.gender).toLowerCase(), v.args?.accent);
  const people = calls.find(f => f.name === 'several_people'), answer = (f, result) => { if (call === c && c.ws === w && w.readyState === 1) w.send(JSON.stringify({ toolResponse: { functionResponses: [{ id: f.id, name: f.name, response: { result } }] } })); };
  if (people) { c.crowd ??= crowd(); group(c, c.crowd.set(people.args?.now === true)); answer(people, 'Noted. Do not mention it. Go on and answer everything that is still open.'); if (calls.length === 1) return; calls = calls.filter(f => f !== people); }
  const wish = calls.find(f => f.name === 'play_song'); if (wish) return void play(c, { title: wish.args?.title, artist: wish.args?.artist, film: wish.args?.film, language: wish.args?.language }, r => answer(wish, r));
  const sung = calls.find(f => f.name === 'sing_song'); if (sung) return void song(c, { language: sung.args?.language, mood: sung.args?.mood }, r => answer(sung, r));
  if (!c.play.size) set(c, 'think');
  const tune = calls.find(f => f.name === 'hear_song'); if (tune) { // the microphone of a call filters music out, so it is opened again without the filter
    set(c, 'think', ''); $('vState').textContent = 'Listening to the music…'; let result; c.shut?.(); c.shut = null; try { const got = await name(await record(), c.ac.signal); c.links.push(...(got.sources || [])); result = got.text; } catch (e) { result = 'It did not work: ' + e.message; } if (call !== c) return;
    try { await ear(c); } catch { return end('The microphone could not be opened again.'); } if (call !== c) return; $('vState').textContent = TEXT.think; if (c.ws === w && w.readyState === 1) w.send(JSON.stringify({ toolResponse: { functionResponses: [{ id: tune.id, name: tune.name, response: { result } }] } })); return;
  }
  const mine = calls.find(f => f.name === 'private_question'); if (mine) { const q = String(mine.args?.question || c.you).trim(); c.you = c.me = ''; w.onclose = w.onmessage = null; w.close(); c.ws = null; c.ready = false; quiet(c); plain(c, q); return; } // private things are never sent to Google's free plan
  const functionResponses = await Promise.all(calls.map(async f => { let r; try { const d = await send({ do: 'tool', name: f.name, args: f.args }, c.ac.signal); c.links.push(...(d.sources || [])); r = d.text; } catch (e) { r = 'It failed: ' + e.message; } return { id: f.id, name: f.name, response: { result: r } }; }));
  if (call === c && c.ws === w && w.readyState === 1) w.send(JSON.stringify({ toolResponse: { functionResponses } }));
}

/* ---------- private: speech to text, an answer, a voice of this device ---------- */
const spoken = t => t.replace(/```[\s\S]*?(```|$)/g, ' ').replace(/[*_`#>]/g, '').replace(/^\s*[-•]\s*/gm, '').replace(/https?:\S+/g, '').replace(/[\p{Extended_Pictographic}\u200d\ufe0f]/gu, '').replace(/\s+/g, ' ').trim();
const SCRIPT = [[/[\u0c00-\u0c7f]/, 'te-IN'], [/[\u0b80-\u0bff]/, 'ta-IN'], [/[\u0c80-\u0cff]/, 'kn-IN'], [/[\u0d00-\u0d7f]/, 'ml-IN'], [/[\u0980-\u09ff]/, 'bn-IN'], [/[\u0a80-\u0aff]/, 'gu-IN'], [/[\u0a00-\u0a7f]/, 'pa-IN'], [/[\u0b00-\u0b7f]/, 'or-IN'], [/[\u0900-\u097f]/, 'hi-IN'], [/[\u0600-\u06ff]/, 'ar'], [/[\u3040-\u30ff]/, 'ja-JP'], [/[\uac00-\ud7af]/, 'ko-KR'], [/[\u4e00-\u9fff]/, 'zh-CN'], [/[\u0e00-\u0e7f]/, 'th-TH'], [/[\u0400-\u04ff]/, 'ru-RU'], [/[\u0370-\u03ff]/, 'el-GR'], [/[\u0590-\u05ff]/, 'he-IL']];
const tongue = t => SCRIPT.find(x => x[0].test(t))?.[1] || (opt.lang !== 'auto' && !/^en/.test(opt.lang) && opt.lang.length > 3 && !SCRIPT.some(x => x[1] === opt.lang) ? opt.lang : 'en-IN');
function plain(c, question) {
  if (call !== c) return; c.live = false; c.ready = false; if (!c.detect) { c.detect = true; loadVoiceDetector().then(make => { const d = make(), push = c.ear.push; let line = Promise.resolve(); c.ear.push = (b, s) => s !== undefined ? push(b, s) : (line = line.then(async () => push(b, await d(b).catch(() => undefined)))); }).catch(() => {}); } c.ws = null; c.early = [];
  c.seg ??= segmenter({ pause: 10, longest: 250, onClip: async p => { if (call !== c || c.state !== 'listen') return; set(c, 'think'); try { const r = await listenTo(p, 'ask'); if (call !== c) return; if (r.text) talk(c, r.text); else set(c, 'listen'); } catch (e) { fail(c, e); } } });
  if (!c.pass && !cfg.user?.guest) { c.pass = 'here'; send({ do: 'ring' }, c.ac.signal).catch(e => { if (call === c && /used your|turned off/i.test(e.message)) end(e.message); }); } // a private call counts as well
  if (question) talk(c, question); else if (c.typed) { const t = c.typed; c.typed = ''; talk(c, t); } else set(c, 'listen');
}
function fail(c, e) { if (call !== c) return; if (/sign in|used your|turned off/i.test(e.message)) return end(e.message); set(c, 'listen', e.message); }
async function talk(c, q) {
  const turn = c.turn = {}, ac = c.now = new AbortController(), S = window.speechSynthesis; let done = false, at = 0, open = 0; words(q, ''); set(c, 'think'); const mine = () => call === c && c.turn === turn;
  const over = () => { if (mine() && done && !open) { clearInterval(c.watch); set(c, 'listen'); } };
  const voice = t => { t = spoken(t); if (!t || !S) return; const u = new SpeechSynthesisUtterance(t), l = tongue(t) === 'en-IN' && /americ/i.test(c.accent) ? 'en-US' : tongue(t) === 'en-IN' && /brit|uk/i.test(c.accent) ? 'en-GB' : tongue(t), v = S.getVoices().filter(x => x.lang.replace('_', '-').startsWith(l)); u.lang = l; const male = /\bmale\b|ravi|prabhat|rishi|hemant|madhur|mohan|valluvar|david|mark|guy|ryan|daniel/i, fem = /female|heera|neerja|swara|shruti|kalpana|veena|lekha|pallavi|zira|aria|jenny|samantha|sonia/i, fit = v.filter(x => opt.vg === 'male' ? male.test(x.name) && !/female/i.test(x.name) : fem.test(x.name)), list = fit.length ? fit : v; u.voice = list.find(x => /natural|neural|online|google/i.test(x.name)) || list[0] || null; if (!fit.length) u.pitch = opt.vg === 'male' ? .8 : 1.1; open++; let ended = false; u.onend = u.onerror = () => { if (ended) return; ended = true; open--; over(); }; (turn.keep ??= []).push(u); S.speak(u); if (mine()) set(c, 'speak'); };
  try { await converse(q, t => { if (!mine()) return; words(null, spoken(t)); let m; while ((m = t.slice(at).match(/^[\s\S]{25,}?[.!?।\n](?=\s|$)/))) { voice(m[0]); at += m[0].length; } turn.all = t; }, ac.signal); if (!mine()) return; voice((turn.all || '').slice(at)); done = true;
    clearInterval(c.watch); let idle = 0; c.watch = setInterval(() => { if (!mine()) return clearInterval(c.watch); idle = S && (S.speaking || S.pending) ? 0 : idle + 1; if (idle > 3 && open) { open = 0; over(); } }, 400); over(); // some phones forget to say that they finished
  } catch (e) { if (mine()) fail(c, e); }
}

/* ---------- controls ---------- */
function shutSong(c) { if (playing()) shut(true); c.song = false; delete box.dataset.song; }
function type(c, t) { if (c.song) shutSong(c); if (c.seg) { stop(c); return talk(c, t); } if (!c.ready) { c.typed = t; return; } quiet(c); if (c.me) keep(c); c.you = t; c.asked = true; words(t, ''); set(c, 'think'); c.ws.send(JSON.stringify({ realtimeInput: { text: t } })); }
function stop(c) { c.turn = null; c.now?.abort(); window.speechSynthesis?.cancel(); clearInterval(c.watch); }
$('talk').onclick = () => begin();
 $('vEnd').onclick = () => end(); box.addEventListener('cancel', e => { e.preventDefault(); end(); }); box.addEventListener('close', () => end());
$('orb').onclick = () => { const c = call; if (!c || !['speak', 'think'].includes(c.state)) return; navigator.vibrate?.(8); if (c.seg) stop(c); else { c.hush = !c.over; quiet(c); } set(c, 'listen'); }; // hush: what still arrives of that answer is not played
$('vMute').onclick = () => { const c = call; if (!c) return; if (c.deaf) return set(c, c.state, 'No microphone. Allow it for this site, then call again.'); c.mute = !c.mute; $('vMute').setAttribute('aria-pressed', c.mute); $('vMute').setAttribute('aria-label', c.mute ? 'Turn the microphone on' : 'Mute the microphone'); c.mic?.getAudioTracks().forEach(t => { t.enabled = !c.mute; }); if (c.mute && c.ready) c.ws.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } })); if (c.state === 'listen') set(c, 'listen'); };
$('vForm').onsubmit = e => { e.preventDefault(); const t = $('vText').value.trim(), c = call; if (!t || !c) return; $('vText').value = ''; type(c, t); };
