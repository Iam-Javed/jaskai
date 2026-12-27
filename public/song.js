// Naming a song: about 12 seconds of sound, taken without the noise filter of a call, because that filter removes music.
import { $, cfg, api, allowed, hooks, say, stopMic, job, wav, pill } from './app.js';
import { openAudio } from './hear.js';
export async function record(ms = 12_000, onEnd) {
  const mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } }), all = []; const shut = await openAudio(mic, { cut() {}, push: b => all.push(b.slice()) }, false);
  try { await new Promise(f => { const t = setTimeout(f, ms); onEnd?.(() => { clearTimeout(t); f(); }); }); } finally { shut(); }
  const n = all.reduce((s, b) => s + b.length, 0), pcm = new Float32Array(n); let i = 0, top = 0; for (const b of all) { pcm.set(b, i); i += b.length; } for (const v of pcm) top = Math.max(top, Math.abs(v)); if (top < .004) throw Error('I heard almost nothing. Bring the phone closer to the music and try again.');
  const up = Math.min(12, .9 / top); for (let k = 0; k < n; k++) pcm[k] *= up; return pcm; // quiet music is made louder
}
export const name = async (pcm, signal) => (await api('transcribe', { method: 'POST', signal, headers: { 'content-type': 'application/octet-stream', 'x-audio-ext': 'wav', 'x-use': 'song' }, body: wav(pcm) })).json();
let on = false;
export async function song(q = 'What song is this?') {
  if (on) return; if (!allowed('ask')) return say('Asking is locked for your account. The app owner can switch it on.', 1); if (cfg?.user?.guest && !(cfg.user.left?.voice > 0)) return hooks.onTrial('You have used your free voice questions for today. Sign in, or come back after midnight.');
  on = true; stopMic(); hooks.status = 'listening'; pill(); try { await job(q, 'Listening for 12 seconds. Keep the phone near the music…', async (step, signal) => { let pcm; try { pcm = await record(12_000, stop => signal.addEventListener('abort', stop)); } catch (e) { throw e.name === 'NotAllowedError' ? Error('Microphone is blocked. Allow it for this site, then try again.') : e; } signal.throwIfAborted(); step('Finding out what it is…'); return name(pcm, signal); }); } finally { on = false; hooks.status = ''; pill(); }
}
const ASK = /\b(what|which|name|identify|detect|recogni[sz]e|listen|hear|shazam|find)\b/i, MUSIC = /\b(song|music|tune|track|bgm|melody|raga?m?)\b/i, HERE = /\b(this|playing|hear|listen|detect|identify|recogni[sz]e|shazam|now)\b/i, OTHER = /\b(about|mean|meaning|lyrics|by|write|make|create|compose|best|like|suggest|recommend|why|how|theory|learn)\b/i;
hooks.onSong = q => q.length < 70 && ASK.test(q) && MUSIC.test(q) && HERE.test(q) && !OTHER.test(q) && (song(q), true);
$('pSong').onclick = () => { $('up').click(); song(); };
