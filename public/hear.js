// Microphone or tab sound -> clips of speech, cut at pauses.
export const RATE = 16000;

// pause/longest/min are in 0.1 s blocks. onClip gets the audio, onLevel gets (level, speaking).
export function segmenter({ pause = 7, longest = 120, min = 0, hardPause = pause, onClip, onLevel }) {
  let buf = [], voiced = 0, quiet = 0, floor = .01;
  const cut = () => { if (voiced >= 3) { const p = new Float32Array(buf.length * 1600); buf.forEach((b, i) => p.set(b, i * 1600)); onClip(p); } buf = []; voiced = quiet = 0; };
  return { cut, push(b) {
    let s = 0; for (const v of b) s += v * v; const rms = Math.sqrt(s / b.length);
    floor = Math.min(.02, rms < floor ? rms : floor * 1.01 + 1e-6); // follows the background noise
    const loud = rms > Math.max(.006, floor * 2.5); buf.push(b);
    if (loud) { voiced++; quiet = 0; } else quiet++;
    if (!voiced) { if (buf.length > 5) buf.shift(); } // keeps the last 0.5 s, so the first word is whole
    else if ((quiet >= pause && buf.length >= min) || quiet >= hardPause || buf.length >= longest) cut();
    onLevel?.(rms, voiced > 0);
  } };
}
export async function openAudio(stream, seg) {
  const ac = new AudioContext({ sampleRate: RATE });
  try {
    await ac.audioWorklet.addModule('/tap.js');
    const node = new AudioWorkletNode(ac, 'tap'); node.port.onmessage = e => seg.push(e.data);
    ac.createMediaStreamSource(new MediaStream(stream.getAudioTracks())).connect(node).connect(ac.destination); await ac.resume();
  } catch (e) { ac.close(); throw e; }
  return () => { seg.cut(); stream.getTracks().forEach(t => t.stop()); ac.close(); };
}
