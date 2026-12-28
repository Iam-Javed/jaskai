// Microphone or tab sound -> clips of speech, cut at pauses.
export const RATE = 16000;

// The voice detector works in a thread of its own (ear.js). Returns make(): a new listener, b (0.1 s of sound) -> true while someone is speaking.
let loading = null;
export const loadVoiceDetector = () => loading ??= new Promise((ok, no) => {
  const w = new Worker('/ear.js', { type: 'module' }), wait = new Map(); let n = 0, ears = 0;
  const lost = m => { w.terminate(); for (const f of wait.values()) f(); wait.clear(); loading = null; no(Error(m || 'The voice detector did not start')); };
  w.onerror = e => lost(e.message); w.onmessage = ({ data: d }) => {
    if (d.failed) return lost(d.failed); if (d.ready) return ok(() => { const ear = ++ears; return b => new Promise(f => { const k = ++n; wait.set(k, f); w.postMessage({ ear, n: k, b }); }); });
    wait.get(d.n)?.(d.on); wait.delete(d.n);
  };
});

// pause/longest/min are in 0.1 s blocks. onClip gets the audio, onLevel gets (level, in a clip, voice now).
export function segmenter({ pause = 7, longest = 120, min = 0, hardPause = pause, onClip, onLevel }) {
  let buf = [], voiced = 0, quiet = 0, peak = 0; const recent = [];
  const cut = () => { if (voiced >= 3) { const p = new Float32Array(buf.length * 1600); buf.forEach((b, i) => p.set(b, i * 1600)); onClip(p); } buf = []; voiced = quiet = 0; };
  return { cut, push(b, speech) {
    let s = 0; for (const v of b) s += v * v; const rms = Math.sqrt(s / b.length);
    recent.push(rms); if (recent.length > 40) recent.shift(); peak = Math.max(rms, peak * .99);
    // Without the detector: compare with the quietest and loudest recent sound.
    const loud = speech ?? rms > Math.max(.006, Math.min(...recent) * 2.5, peak * .22);
    buf.push(b); if (loud) { voiced++; quiet = 0; } else quiet++;
    if (!voiced) { if (buf.length > 5) buf.shift(); } // keeps the last 0.5 s, so the first word is whole
    else if ((quiet >= pause && buf.length >= min) || quiet >= hardPause || buf.length >= longest) cut();
    onLevel?.(rms, voiced > 0, loud);
  } };
}
export async function openAudio(stream, seg, own = true) { // own: with the voice detector on this device
  const ac = new AudioContext({ sampleRate: RATE }); let detect = null, line = Promise.resolve(), closed = false;
  if (own) loadVoiceDetector().then(make => { detect = make(); }).catch(e => console.warn('Voice detector not loaded', e));
  try {
    await ac.audioWorklet.addModule('/tap.js');
    const node = new AudioWorkletNode(ac, 'tap');
    node.port.onmessage = e => { line = line.then(async () => { if (closed) return; const v = detect ? await detect(e.data).catch(() => { detect = null; }) : undefined; if (!closed) seg.push(e.data, v ?? undefined); }); };
    ac.createMediaStreamSource(new MediaStream(stream.getAudioTracks())).connect(node).connect(ac.destination); await ac.resume();
  } catch (e) { ac.close(); throw e; }
  return () => { closed = true; seg.cut(); stream.getTracks().forEach(t => t.stop()); ac.close(); };
}

// Does somebody ask JaskAi to sing? "Sing me a song", "can you sing", "oka paata paadu", "gaana sunao". Not: "who sings this", "how to sing".
const SING = /^(?:(?:hey|hi|hello|ok|okay|please|pls|now|jaskai|jask|can|could|will|would|do|you|u|i|we|want|need|like|just|to|for|me|us|and|then|so|yaar|bro)[\s,.!]+)*sing\b(?!\s*(?:along|language))/i, SING_IN = /(?:\bpa+ta\b|\bsong\b).*\bpa+d(?:u|ava|andi|avaa|ali)\b|(?:\bga+na+\b|\bgeet\b|\bsong\b).*\b(?:ga+\s?o|ga+\s?do|suna+\s?o|suna+\s?do|ga+iye|suna+iye)\b|(?:\bpa+ttu\b|\bsong\b).*\bpa+d(?:u|unga|unga?l)\b|(?:పాట|సాంగ్).*పాడ|(?:गाना|गाने|गीत|सॉन्ग).*(?:गाओ|गा दो|सुना|गाइए)|(?:பாட்டு|பாடல்).*பாடு/i;
const PLAY = /^(?:(?:hey|hi|ok|okay|please|pls|jaskai|can|could|you|u|now|and)[\s,.!]+)*play\b.*\b(?:song|music|pa+ta|ga+na|pa+ttu|track)\b/i;
const PLAY_IT = /^(?:(?:hey|hi|ok|okay|please|pls|jaskai|can|could|you|u|now|and)[\s,.!]+)*play\s+(?!.*\b(?:games?|quiz|chess|cricket|football|store|role|roles|with me|with us|a part|along|station|cards?|ludo|antakshari|scissors|trivia|video|riddles?|truth|devil|victim|a role|button|back)\b)\S.{1,70}$/i;
// Play the original of a song, and not: sing one of its own.
export const asksPlay = q => { q = String(q || '').trim(); return q.length < 200 && (PLAY.test(q) || PLAY_IT.test(q)) && !SING.test(q); };
export const asksSong = q => { q = String(q || '').trim(); return q.length > 3 && q.length < 200 && !/^(?:what|who|why|how|when|which|where)\b|\bmeaning\b|^(?:\w+\W+)?(?:i|we)\b(?!.*\b(?:you|u)\b).*\bsing\b/i.test(q) && (SING.test(q) || SING_IN.test(q) || asksPlay(q)); };
