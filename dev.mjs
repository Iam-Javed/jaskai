// Local server: `npm run dev`. Vercel does not use this file.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import * as core from './lib/core.mjs';
import { auth, google, admin, apps, documents, atlassian, appBack } from './lib/auth.mjs';
const PORT = +process.env.PORT || 3000, TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', mjs: 'text/javascript', wasm: 'application/wasm', png: 'image/png', json: 'application/json', mp3: 'audio/mpeg', wav: 'audio/wav', webp: 'image/webp', mp4: 'video/mp4', svg: 'image/svg+xml', webmanifest: 'application/manifest+json' };
const API = { 'POST /api/auth': auth, 'GET /api/google': google, 'POST /api/admin': admin, 'POST /api/connect': apps, 'GET /api/connect': appBack, 'PUT /api/connect': documents, 'GET /api/atlassian': atlassian, 'GET /api/config': core.config, 'GET /api/ask': core.wake, 'GET /api/transcribe': core.wake, 'POST /api/ask': core.ask, 'PUT /api/ask': core.build, 'POST /api/transcribe': core.transcribe, 'PUT /api/transcribe': core.voice, 'POST /api/extract': core.extract, 'POST /api/coach': core.coach, 'POST /api/profile-ask': core.profileAsk, 'OPTIONS /api/profile-ask': core.profileAsk, 'POST /api/profile-hear': core.profileHear, 'OPTIONS /api/profile-hear': core.profileHear };
const { headers } = JSON.parse(await readFile(new URL('./vercel.json', import.meta.url)));
const runHead = Object.fromEntries(headers.find(h => h.source === '/run.html').headers.map(h => [h.key, h.value]));
const trainHead = Object.fromEntries(headers.find(h => h.source === '/trains.html').headers.filter(h => h.key !== 'Strict-Transport-Security').map(h => [h.key, h.value.replace('; upgrade-insecure-requests', '')]));
const localHead = Object.fromEntries(headers.find(h => h.source === '/local.html').headers.map(h => [h.key, h.value]));
const extra = Object.fromEntries(headers.at(-1).headers.filter(h => h.key !== 'Strict-Transport-Security').map(h => [h.key, h.value.replace('; upgrade-insecure-requests', '').replace(' wss:', (process.env.GEMINI_BASE_URL || '').startsWith('http://127.') ? ' ws://127.0.0.1:* wss:' : ' wss:')]));
http.createServer(async (req, res) => {
  const path = req.url.split('?')[0], h = API[`${req.method} ${path}`];
  if (h) {
    const ac = new AbortController(); res.on('close', () => ac.abort());
    const r = await h(new Request('http://localhost' + req.url, { method: req.method, headers: req.headers, signal: ac.signal, ...(['POST', 'PUT'].includes(req.method) && { body: Readable.toWeb(req), duplex: 'half' }) }));
    const set = r.headers.getSetCookie(); res.writeHead(r.status, { ...Object.fromEntries(r.headers), ...(set.length && { 'set-cookie': set }) });
    if (!r.body) return res.end();
    return Readable.fromWeb(r.body).on('error', () => res.destroy()).pipe(res);
  }
  const f = path === '/' ? 'index.html' : path.slice(1);
  try { if (!/^((vad|fest|songs|local|rail)\/)?[\w-][\w.-]*$/.test(f)) throw 0; const b = await readFile(new URL('./public/' + f, import.meta.url)); const rg = f.endsWith('.mp4') && /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || ''); if (rg) { const from = +rg[1], to = Math.min(b.length - 1, rg[2] ? +rg[2] : b.length - 1); res.writeHead(206, { ...extra, 'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'content-range': `bytes ${from}-${to}/${b.length}` }); return res.end(b.subarray(from, to + 1)); } res.writeHead(200, { ...(f === 'run.html' ? runHead : f === 'local.html' ? localHead : f === 'trains.html' ? trainHead : extra), 'content-type': TYPES[f.split('.').pop()] || 'application/octet-stream' }); res.end(b); }
  catch { res.writeHead(404); res.end('Not found'); }
}).listen(PORT, '127.0.0.1', () => console.log(`http://localhost:${PORT}`));
