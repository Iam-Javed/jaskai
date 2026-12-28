// The voice detector (Silero): knows speech from fans, traffic and typing. It runs on the device, in a thread of its own, so the screen never waits for it. Nothing is sent.
const ready = (async () => {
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
})();
const ears = new Map(); let line = Promise.resolve();
ready.then(() => postMessage({ ready: true }), e => postMessage({ failed: String(e?.message || e) }));
onmessage = ({ data: { ear, n, b } }) => { line = line.then(async () => { try { const make = await ready; if (!ears.has(ear)) { ears.set(ear, make()); if (ears.size > 4) ears.delete(ears.keys().next().value); } postMessage({ n, on: await ears.get(ear)(b) }); } catch { postMessage({ n }); } }); };
