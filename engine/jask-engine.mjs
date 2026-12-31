#!/usr/bin/env node
// Jask Engine: JaskAi's own inference gateway. It runs on your own computer next to Ollama, which runs an open-weight model.
// It needs Node 20 or newer and nothing else. JaskAi talks to it with a secret key; nothing else is let in.
//   node jask-engine.mjs check    what this computer can run
//   node jask-engine.mjs setup    download the model and prepare the roles
//   node jask-engine.mjs serve    start the gateway (port 4141, this computer only)
//   node jask-engine.mjs key      show the secret key once more, for Vercel
import http from 'node:http';
import os from 'node:os';
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, chmodSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const VERSION = '1.0.0';
const E = process.env, GB = 1024 ** 3, FILE = E.JASK_ENGINE_FILE || join(os.homedir(), '.jask-engine', 'engine.json');
export const ROLES = ['core', 'reason', 'code', 'vision'];
const backend = () => (E.OLLAMA_URL || 'http://127.0.0.1:11434').replace(/\/+$/, '');

/* ---------- what this computer can do ---------- */
let gpuSeen = { at: 0, v: null };
export function gpu() {
  if (Date.now() - gpuSeen.at < 5000) return Promise.resolve(gpuSeen.v);
  return new Promise(ok => execFile('nvidia-smi', ['--query-gpu=name,memory.total,memory.used,utilization.gpu', '--format=csv,noheader,nounits'], { timeout: 3000 }, (e, out) => {
    const [name, total, used, load] = e ? [] : String(out).split('\n')[0].split(',').map(x => x.trim()); gpuSeen = { at: Date.now(), v: name && +total ? { name, total: +total / 1024, used: +used / 1024, load: +load } : null }; ok(gpuSeen.v);
  }));
}
// All of these are Qwen3.5 (open weights). One model does all four roles, so the computer never has to swap models.
export function choose(ram, vram = 0) {
  const by = vram >= 7.5 ? vram : 0; // a smaller graphics card still helps, Ollama then shares the work with the processor
  if (by >= 22) return { model: 'qwen3.5:27b', disk: 20, ctx: 16384 }; if (by) return { model: 'qwen3.5:9b', disk: 7.6, ctx: 16384 };
  if (ram >= 23) return { model: 'qwen3.5:9b', disk: 7.6, ctx: 8192 }; if (ram >= 11) return { model: 'qwen3.5:4b', disk: 4, ctx: 8192 };
  if (ram >= 7) return { model: 'qwen3.5:2b', disk: 3.1, ctx: 8192 }; if (ram >= 3.5) return { model: 'qwen3.5:0.8b', disk: 1.3, ctx: 4096 }; return null;
}

/* ---------- settings of this engine: the key and the roles, readable only by you ---------- */
export function load() { let c = {}; try { c = JSON.parse(readFileSync(FILE, 'utf8')); } catch {} if (E.JASK_ENGINE_KEY) c.key = E.JASK_ENGINE_KEY; return c; }
export function store(c) { mkdirSync(dirname(FILE), { recursive: true, mode: 0o700 }); writeFileSync(FILE, JSON.stringify(c, null, 2), { mode: 0o600 }); try { chmodSync(FILE, 0o600); } catch {} }
const digest = s => createHash('sha256').update(String(s)).digest();

/* ---------- the gateway ---------- */
export function gateway({ key, roles, ctx = 8192, base = '', parallel = 1, waiting = 8, beat = 8000, log = console.log } = {}) {
  if (!key || key.length < 32) throw new Error('The key is missing or too short. Run setup first.');
  const good = digest(key), line = [], started = Date.now(), stat = { done: 0, failed: 0, stopped: 0, refused: 0, first: [], speed: [] }; let active = 0, bad = { at: 0, n: 0 }, last = os.cpus(), cpu = 0;
  const clock = setInterval(() => { const now = os.cpus(); let idle = 0, all = 0; now.forEach((c, i) => { for (const k in c.times) { const d = c.times[k] - (last[i]?.times[k] || 0); all += d; if (k === 'idle') idle += d; } }); if (all) cpu = Math.round(100 * (1 - idle / all)); last = now; }, 5000); clock.unref();
  const note = (list, v) => { list.push(v); if (list.length > 50) list.shift(); }, mid = l => l.length ? [...l].sort((a, b) => a - b)[l.length >> 1] : null;
  const send = (res, status, o) => { if (res.headersSent) return; res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); }, no = (res, status, message) => send(res, status, { error: { message } });
  const next = () => { while (active < parallel && line.length) { active++; line.shift().go(); } };
  const turn = (signal, onWait) => new Promise((ok, fail) => { // waits in line; leaves it at once when the person stops
    const me = { go: () => { clearInterval(t); signal.removeEventListener('abort', out); ok(); } }, t = setInterval(() => onWait(line.indexOf(me) + 1), beat), out = () => { const i = line.indexOf(me); if (i >= 0) line.splice(i, 1); clearInterval(t); fail(new Error('stopped')); };
    signal.addEventListener('abort', out, { once: true }); line.push(me); if (active >= parallel) onWait(line.length); next();
  });
  async function health() {
    let models = null; try { const r = await fetch(backend() + '/api/tags', { signal: AbortSignal.timeout(2500) }); if (r.ok) models = (await r.json()).models?.map(m => m.name.replace(/:latest$/, '')) || []; } catch {}
    const have = Object.fromEntries(ROLES.filter(r => models?.includes(String(roles[r]?.run || '').replace(/:latest$/, ''))).map(r => [r, roles[r].from])), g = await gpu();
    return { ok: !!have.core, version: VERSION, why: have.core ? undefined : models ? 'The model is not installed. Run setup.' : 'Ollama is not running.', roles: have, ctx, active, waiting: line.length, room: waiting, up: Math.round((Date.now() - started) / 1000), done: stat.done, failed: stat.failed, stopped: stat.stopped, refused: stat.refused, first: mid(stat.first), speed: mid(stat.speed), cpu, cores: os.cpus().length, ram: { total: os.totalmem() / GB, free: os.freemem() / GB }, gpu: g };
  }
  async function chat(req, res) {
    let size = 0; const parts = []; for await (const c of req) { size += c.length; if (size > 6e6) { no(res, 413, 'That is too long.'); return req.destroy(); } parts.push(c); }
    let b; try { b = JSON.parse(Buffer.concat(parts)); } catch { return no(res, 400, 'That is not JSON.'); }
    const role = String(b?.model || '').replace(/^jask-/, ''); if (!ROLES.includes(role) || !roles[role]) return no(res, 404, 'Unknown model. Use jask-core, jask-reason, jask-code or jask-vision.');
    if (!Array.isArray(b.messages) || !b.messages.length || !b.messages.every(m => ['system', 'user', 'assistant', 'tool'].includes(m?.role))) return no(res, 400, 'The messages are missing or wrong.');
    if (active >= parallel && line.length >= waiting) { stat.refused++; return no(res, 429, 'The engine is busy.'); }
    const ac = new AbortController(), t0 = Date.now(), flow = b.stream === true; res.on('close', () => { if (!res.writableEnded) ac.abort(); });
    const tell = o => { if (!flow || ac.signal.aborted) return; if (!res.headersSent) res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' }); res.write(`data: ${JSON.stringify({ jask: o })}\n\n`); };
    try { await turn(ac.signal, n => tell({ wait: n })); } catch { stat.stopped++; return; }
    const pulse = setInterval(() => tell({ busy: Math.round((Date.now() - t0) / 1000) }), beat); let begun = 0, words = 0;
    try {
      // Only known fields go on, so a caller can never load another model or change the engine.
      const pass = { model: roles[role].run, messages: b.messages, stream: flow, max_tokens: Math.min(+b.max_tokens || 2000, ctx >> 1), reasoning_effort: b.think === true || role === 'reason' ? 'high' : 'none', ...(Number.isFinite(b.temperature) && { temperature: b.temperature }), ...(Array.isArray(b.tools) && b.tools.length && { tools: b.tools.slice(0, 40) }) };
      const r = await fetch(backend() + '/v1/chat/completions', { method: 'POST', signal: ac.signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify(pass) });
      if (!r.ok) { const why = (await r.text()).slice(0, 200); log('Backend', r.status, why); throw new Error('The model could not answer.'); }
      if (!flow) { const d = await r.json(); d.model = 'jask-' + role; stat.done++; note(stat.first, Date.now() - t0); return send(res, 200, d); }
      if (!res.headersSent) res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
      const dec = new TextDecoder(); let buf = '';
      for await (const c of r.body) { buf += dec.decode(c, { stream: true }); const cut = buf.lastIndexOf('\n\n'); if (cut < 0) continue; const whole = buf.slice(0, cut + 2); buf = buf.slice(cut + 2); const n = whole.match(/"content":"(?!")/g)?.length || 0; if (n) { begun ||= Date.now(); words += n; } if (!res.write(whole)) await new Promise(ok => { res.once('drain', ok); res.once('close', ok); }); }
      if (buf) res.write(buf); res.end(); stat.done++; if (begun) { note(stat.first, begun - t0); if (words > 8) note(stat.speed, words / Math.max(.001, (Date.now() - begun) / 1000)); }
    } catch (e) { if (ac.signal.aborted) stat.stopped++; else { stat.failed++; log('Failed:', e.message); if (res.headersSent) { res.write(`data: ${JSON.stringify({ error: { message: 'The model stopped.' } })}\n\n`); res.end(); } else no(res, 502, 'The model could not answer.'); } }
    finally { clearInterval(pulse); active--; next(); }
  }
  const server = http.createServer(async (req, res) => {
    try {
      const path = new URL(req.url, 'http://x').pathname, got = /^Bearer (.{1,200})$/.exec(req.headers.authorization || '')?.[1] || '';
      if (!timingSafeEqual(digest(got), good)) { if (Date.now() - bad.at > 60_000) bad = { at: Date.now(), n: 0 }; return no(res, ++bad.n > 30 ? 429 : 401, 'Not allowed.'); }
      if (req.method === 'GET' && path === '/health') return send(res, 200, await health());
      if (req.method === 'GET' && path === '/v1/models') return send(res, 200, { object: 'list', data: ROLES.filter(r => roles[r]).map(r => ({ id: 'jask-' + r, object: 'model', owned_by: 'jaskai', weights: roles[r].from })) });
      if (req.method === 'POST' && path === '/v1/chat/completions') return await chat(req, res);
      no(res, 404, 'Not found.');
    } catch (e) { log(e.message); no(res, 500, 'Something went wrong.'); }
  });
  server.requestTimeout = 60_000; server.on('close', () => clearInterval(clock)); return server;
}

/* ---------- setup ---------- */
async function call(path, body, onLine) {
  const r = await fetch(backend() + path, body && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); if (!r.ok) throw new Error(`${path}: ${r.status} ${(await r.text()).slice(0, 200)}`); if (!onLine) return r.json();
  const dec = new TextDecoder(); let buf = ''; for await (const c of r.body) { buf += dec.decode(c, { stream: true }); let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (l) { const o = JSON.parse(l); if (o.error) throw new Error(o.error); onLine(o); } } }
}
export async function setup({ model, ctx, say = console.log } = {}) {
  const g = await gpu(), best = choose(os.totalmem() / GB, g?.total); if (!best && !model) throw new Error('This computer has too little memory. At least 4 GB is needed, 12 GB or more is better.'); const from = model || best.model, room = ctx || best?.ctx || 4096;
  try { await call('/api/version'); } catch { throw new Error(`Ollama does not answer at ${backend()}. Install it from https://ollama.com/download and start it, then run this again.`); }
  const have = (await call('/api/tags')).models?.some(m => m.name === from); if (have) say(`${from} is here already.`); else { say(`Downloading ${from}${best && !model ? `, up to ${best.disk} GB` : ''}. This can take a while.`); let shown = -1; await call('/api/pull', { model: from }, o => { const p = o.total ? Math.floor(20 * (o.completed || 0) / o.total) * 5 : -1; if (p > shown) { shown = p; say(`  ${p}%`); } }); }
  const roles = {}; for (const r of ROLES) { await call('/api/create', { model: 'jask-' + r, from, parameters: { num_ctx: room, ...(r === 'code' && { temperature: .2 }) } }, () => {}); roles[r] = { run: 'jask-' + r, from }; }
  const c = load(); c.key ||= 'jeng_' + randomBytes(32).toString('base64url'); c.roles = roles; c.ctx = room; store(c); say(`Ready: Jask Core, Reason, Code and Vision all run on ${from} with ${room} tokens of context.`); return c;
}

async function main([what, ...rest]) {
  const opt = k => { const i = rest.indexOf('--' + k); return i >= 0 ? rest[i + 1] : undefined; };
  if (what === 'check') { const g = await gpu(), ram = os.totalmem() / GB, c = choose(ram, g?.total); console.log(`${os.cpus()[0]?.model.trim()}, ${os.cpus().length} threads\nMemory: ${ram.toFixed(1)} GB\nGraphics card: ${g ? `${g.name}, ${g.total.toFixed(1)} GB` : 'none that NVIDIA tools can see'}\nBest model here: ${c ? `${c.model}, ${c.disk} GB to download` : 'none, too little memory'}`); return; }
  if (what === 'setup') { await setup({ model: opt('model'), ctx: +opt('ctx') || undefined }); console.log('Next: node jask-engine.mjs serve'); return; }
  if (what === 'key') { const k = load().key; console.log(k || 'There is no key yet. Run setup first.'); return; }
  if (what === 'serve') {
    let c = load(); if (!c.roles && E.JASK_ENGINE_AUTO) { for (let i = 0; ; i++) try { c = { ...await setup({ model: E.JASK_ENGINE_MODEL }), ...(E.JASK_ENGINE_KEY && { key: E.JASK_ENGINE_KEY }) }; break; } catch (e) { if (i > 20) throw e; console.log(e.message); await new Promise(ok => setTimeout(ok, 5000)); } }
    if (!c.roles) throw new Error('Run setup first.'); const port = +E.PORT || 4141, host = E.HOST || '127.0.0.1', s = gateway({ ...c, parallel: +E.JASK_ENGINE_PARALLEL || 1 });
    s.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Port ${port} is in use. Is the engine running already?` : e.message); process.exit(1); }); s.listen(port, host, () => console.log(`Jask Engine ${VERSION} listens on http://${host}:${port}`)); for (const k of ['SIGINT', 'SIGTERM']) process.on(k, () => { s.close(() => process.exit(0)); setTimeout(() => process.exit(0), 3000).unref(); }); return;
  }
  console.log('Use: node jask-engine.mjs check | setup | serve | key');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2)).catch(e => { console.error(e.message); process.exit(1); });
