// The model runs here, in a hidden frame of its own (local.html), and in workers under it. The rules of that frame
// (vercel.json) let it reach only the place the model file comes from: not JaskAi's server, and no other site. It gets the
// words of one question from the page, and gives text back. It has no code that reads chats, accounts or settings.
import { Wllama, LoggerWithoutDebug } from '/local/wllama-4.1.0.js';
let ai = null, loaded = '', stop = null, seen = [];
const tell = (id, o) => parent.postMessage({ jaskLocal: id, ...o }, location.origin), quiet = { ...LoggerWithoutDebug, log() {}, warn() {}, error(...a) { seen.push(a.map(String).join(' ').slice(0, 200)); seen = seen.slice(-5); } };
const make = o => { const w = new Wllama({ default: URL.createObjectURL(o.wasm) }, { suppressNativeLog: true, logger: quiet, allowOffline: true }); if (o.safari) w.setCompat({ wasm: URL.createObjectURL(o.safari) }); return w; };
const store = () => new Wllama({ default: 'about:blank' }, { logger: quiet, allowOffline: true });
const DO = {
  async have() { return { files: (await store().modelManager.getModels()).map(m => ({ url: m.url, size: m.size })) }; },
  async download(o, id) {
    stop = new AbortController(); let last = 0; const m = await store().modelManager.downloadModel(o.url, { signal: stop.signal, progressCallback: ({ loaded, total }) => { const now = performance.now(); if (now - last > 200 || loaded === total) { last = now; tell(id, { loaded, total }); } } });
    if (o.size && m.size !== o.size) { await m.remove(); throw Error('The file is not the expected one, so it was deleted. Please try again.'); } return {};
  },
  async remove(o) { if (loaded === o.url) await DO.close(); for (const m of await store().modelManager.getModels({ includeInvalid: true })) if (m.url === o.url) await m.remove(); return {}; },
  async open(o) {
    if (loaded === o.url) return { gpu: ai.isSupportWebGPU() && o.gpu }; await DO.close(); ai = make(o); const m = (await ai.modelManager.getModels()).find(x => x.url === o.url); if (!m) throw Error('The model is not on this device. Download it first.');
    try { await ai.loadModel(m, { n_ctx: o.ctx, n_gpu_layers: o.gpu ? 999 : 0, n_parallel: 1, ctx_shift: false, warmup: false }); } catch (e) { await DO.close(); throw e; } loaded = o.url; return { gpu: ai.isSupportWebGPU() && o.gpu };
  },
  async ask(o, id) {
    if (!loaded) throw Error('The model is not running.'); stop = new AbortController(); let end = '', speed = null, t0 = performance.now(), first = 0, n = 0;
    const r = await ai.createChatCompletion({ messages: o.messages, stream: true, abortSignal: stop.signal, max_tokens: o.max, temperature: .6, top_p: .9, penalty_repeat: 1.1, chat_template_kwargs: { enable_thinking: false } });
    for await (const x of r) { const c = x.choices?.[0]; if (c?.delta?.content) { first ||= performance.now(); n++; tell(id, { text: c.delta.content }); } if (c?.finish_reason) end = c.finish_reason; if (x.timings?.predicted_per_second) speed = x.timings.predicted_per_second; }
    return { cut: end === 'length', first: first ? Math.round(first - t0) : null, speed: speed || (n > 3 ? (n - 1) / ((performance.now() - first) / 1000) : null) };
  },
  async close() { const w = ai; ai = null; loaded = ''; if (w) try { await w.exit(); } catch {} return {}; },
};
addEventListener('message', async e => {
  if (e.source !== parent || e.origin !== location.origin || typeof e.data?.jaskLocal !== 'number') return; const { jaskLocal: id, what, ...o } = e.data; if (what === 'stop') { stop?.abort(); return; } if (!Object.hasOwn(DO, what)) return;
  try { tell(id, { done: true, ...await DO[what](o, id) }); } catch (x) { tell(id, { done: true, error: stop?.signal.aborted ? 'Stopped.' : String(x?.message || x).slice(0, 300), notes: seen }); }
});
tell(0, { ready: true });
