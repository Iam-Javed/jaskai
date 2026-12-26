// Embeddings: turns text into 384 numbers that stand for its meaning, so texts about the same thing come out close.
// The model (all-MiniLM-L6-v2, Apache 2.0) runs inside this app. No text leaves the server for it, and it costs nothing.
import { readFile } from 'node:fs/promises';
const at = f => new URL(f, import.meta.url), MAX = 256; // tokens in one piece of text
let ready = null, vocab = null, line = Promise.resolve();
const load = () => ready ??= (async () => {
  const [ort, model, wasm, words] = await Promise.all([import('./model/ort.node.min.mjs'), readFile(at('./model/minilm.onnx')), readFile(at('./model/ort-wasm-simd-threaded.wasm')), readFile(at('./model/vocab.txt'), 'utf8')]);
  vocab = new Map(words.split('\n').map((w, i) => [w, i])); ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = wasm; ort.env.wasm.wasmPaths = { mjs: at('./model/ort-wasm-simd-threaded.mjs').href }; ort.env.logLevel = 'error';
  return { ort, run: await ort.InferenceSession.create(model, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }) };
})().catch(e => { ready = null; throw e; });
export function tokens(text) { // the word pieces this model was trained on
  const out = [101]; for (const w of text.normalize('NFD').replace(/\p{Mn}/gu, '').toLowerCase().match(/[\p{L}\p{N}]+|[^\s\p{L}\p{N}]/gu) || []) {
    if (out.length >= MAX - 1) break; if (w.length > 60) { out.push(100); continue; } const parts = []; let i = 0;
    while (i < w.length) { let j = w.length, id; for (; j > i; j--) { id = vocab.get((i ? '##' : '') + w.slice(i, j)); if (id !== undefined) break; } if (id === undefined) { parts.length = 0; parts.push(100); break; } parts.push(id); i = j; } out.push(...parts);
  } out.length = Math.min(out.length, MAX - 1); out.push(102); return out;
}
// Gives one Int8Array of 384 for each text. Small whole numbers take a quarter of the space and are just as good for searching.
export function embed(texts) {
  const job = line.then(async () => { const { ort, run } = await load(), out = [];
    for (let s = 0; s < texts.length; s += 4) {
      const ids = texts.slice(s, s + 4).map(tokens), n = Math.max(...ids.map(x => x.length)), B = ids.length, a = new BigInt64Array(B * n), m = new BigInt64Array(B * n); ids.forEach((x, b) => x.forEach((v, i) => { a[b * n + i] = BigInt(v); m[b * n + i] = 1n; }));
      const t = d => new ort.Tensor('int64', d, [B, n]), r = await run.run({ input_ids: t(a), attention_mask: t(m), ...(run.inputNames.includes('token_type_ids') && { token_type_ids: t(new BigInt64Array(B * n)) }) }), h = r.last_hidden_state || r[run.outputNames[0]], D = h.dims.at(-1);
      for (let b = 0; b < B; b++) { const v = new Float32Array(D); for (let i = 0; i < ids[b].length; i++) for (let d = 0; d < D; d++) v[d] += h.data[(b * n + i) * D + d]; let l = 0; for (const x of v) l += x * x; l = Math.sqrt(l) || 1; out.push(Int8Array.from(v, x => Math.max(-127, Math.min(127, Math.round(x / l * 300))))); }
    } return out; });
  line = job.catch(() => {}); return job;
}
export function near(a, b) { let d = 0, x = 0, y = 0; for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; x += a[i] * a[i]; y += b[i] * b[i]; } return d / (Math.sqrt(x * y) || 1); }
