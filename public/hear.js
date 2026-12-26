// Microphone or tab sound -> clips of speech, cut at pauses.
export const RATE = 16000;

// Silero voice detector: knows speech from fans, traffic and typing. Runs in the browser, nothing is sent.
let loading = null;
export const loadVoiceDetector = () => loading ??= (async () => {
  const ort = await import('./vad/ort.wasm.min.mjs');
  ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = new URL('./vad/', import.meta.url).href;
  const net = await ort.InferenceSession.create(new URL('./vad/silero_vad.onnx', import.meta.url).href, { executionProviders: ['wasm'] });
  const make = () => {
    let state = new ort.Tensor('float32', new Float32Array(256), [2, 1, 128]), tail = new Float32Array(64), rest = new Float32Array(0), on = false; const sr = new ort.Tensor('int64', BigInt64Array.from([16000n]), []);
    return async b => { // b: 0.1 s of sound. Returns true while someone is speaking.
      const x = new Float32Array(rest.length + b.length); x.set(rest); x.set(b, rest.length); let i = 0, top = 0;
      for (; i + 512 <= x.length; i += 512) {
        const f = new Float32Array(576); f.set(tail); f.set(x.subarray(i, i + 512), 64); tail = f.slice(512);
        const r = await net.run({ input: new ort.Tensor('float32', f, [1, 576]), state, sr }); state = r.stateN; top = Math.max(top, r.output.data[0]);
      }
      rest = x.slice(i); on = top > (on ? .35 : .5); return on;
    };
  };
  await make()(new Float32Array(1600)); return make; // warm up
})().catch(e => { loading = null; throw e; });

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
