// Reads links pasted into a question. Code hosts are read as code: a pull request as its diff, a file as text,
// a repository as a temporary clone in memory. Nothing is written to disk or to the database; it is forgotten
// after 10 minutes and read again if the chat still needs it.
import https from 'node:https';
import http from 'node:http';
import dns from 'node:dns';
import net from 'node:net';
import { Bad } from './http.mjs';
import { gunzipSync } from 'node:zlib';

class No extends Error {} // a reason the person can act on
const MB = 1048576;

/* ---------- safe fetching: public addresses only, checked at the moment of connecting ---------- */
const bad = new net.BlockList();
for (const [a, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]]) bad.addSubnet(a, n, 'ipv4');
const global6 = new net.BlockList(); global6.addSubnet('2000::', 3, 'ipv6');
for (const [a, n] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]]) bad.addSubnet(a, n, 'ipv6');
export const isPublic = ip => { const v = net.isIP(ip); return v === 4 ? !bad.check(ip, 'ipv4') : v === 6 ? global6.check(ip, 'ipv6') && !bad.check(ip, 'ipv6') : false; };
export const lookup = (host, o, cb) => dns.lookup(host, { all: true, verbatim: false }, (e, list) => {
  if (e) return cb(e); const ok = list.filter(x => isPublic(x.address)); if (!ok.length || ok.length < list.length) return cb(new No('That address is not on the public internet.'));
  return o.all ? cb(null, ok) : cb(null, ok[0].address, ok[0].family);
});
export function checkUrl(raw) {
  let u; try { u = new URL(raw); } catch { throw new No('That link is not valid.'); }
  if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password || (u.port && !['80', '443'].includes(u.port))) throw new No('Only normal web links can be read.');
  const h = u.hostname.replace(/^\[|\]$/g, ''); if (net.isIP(h) ? !isPublic(h) : !h.includes('.') || /\.(local|internal|localhost|home|lan|corp)\.?$/i.test(h)) throw new No('That address is not on the public internet.');
  u.hash = ''; return u;
}
const once = (u, max, accept) => new Promise((ok, no) => {
  const r = (u.protocol === 'https:' ? https : http).get(u, { lookup, timeout: 8000, headers: { 'user-agent': 'JaskAi/2.7 (+https://jaskai.vercel.app)', accept, 'accept-encoding': 'identity' } }, res => {
    if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) { res.resume(); return ok({ to: res.headers.location }); }
    const parts = []; let n = 0, cut = false; const done = () => ok({ status: res.statusCode, type: res.headers['content-type'] || '', body: Buffer.concat(parts), cut, url: u.href });
    res.on('data', c => { n += c.length; if (n > max) { cut = true; parts.push(c.subarray(0, c.length - (n - max))); res.destroy(); done(); } else parts.push(c); }); res.on('end', done); res.on('error', no);
  });
  const all = setTimeout(() => r.destroy(new No('That site took too long to answer.')), 20_000); r.on('close', () => clearTimeout(all)); r.on('timeout', () => r.destroy(new No('That site took too long to answer.'))); r.on('error', no);
});
export const web = { async get(url, max = 2 * MB, accept = '*/*') { // replaced in tests
  let u = checkUrl(url); for (let i = 0; i < 5; i++) { const r = await once(u, max, accept); if (!r.to) return r; u = checkUrl(new URL(r.to, u).href); } throw new No('That link redirects too many times.');
} };

/* ---------- what to fetch for each kind of link ---------- */
const enc = p => p.split('/').map(s => encodeURIComponent(decodeURIComponent(s))).join('/');
export function plan(u) {
  const p = u.pathname.replace(/\/+$/, '').split('/').slice(1), [o, r, k, id, ...rest] = p, h = u.hostname.replace(/^www\./, ''), ok = o && r;
  if (h === 'github.com' && ok && !['orgs', 'settings', 'marketplace', 'topics', 'features', 'search'].includes(o)) {
    const b = `https://github.com/${o}/${r}`;
    if (k === 'pull' && /^\d+$/.test(id || '')) return { kind: 'diff', url: `${b}/pull/${id}.diff`, title: `${o}/${r} pull request ${id}` };
    if ((k === 'commit' || k === 'compare') && id) return { kind: 'diff', url: `${b}/${k}/${enc([id, ...rest].join('/'))}.diff`, title: `${o}/${r} ${k} ${id}` };
    if ((k === 'blob' || k === 'raw') && id && rest.length) return { kind: 'file', url: `https://raw.githubusercontent.com/${o}/${r}/${enc([id, ...rest].join('/'))}`, title: `${o}/${r}: ${rest.join('/')}` };
    if (!k || k === 'tree') return { kind: 'repo', url: `https://codeload.github.com/${o}/${r.replace(/\.git$/, '')}/tar.gz/${id ? enc(id) : 'HEAD'}`, title: `${o}/${r}`, sub: rest.join('/') };
  }
  if (h === 'gist.github.com' && ok) return { kind: 'file', url: `https://gist.githubusercontent.com/${o}/${r}/raw`, title: `gist ${r}` };
  if (h === 'bitbucket.org' && ok) {
    const b = `https://api.bitbucket.org/2.0/repositories/${o}/${r}`;
    if (k === 'pull-requests' && /^\d+$/.test(id || '')) return { kind: 'diff', url: `${b}/pullrequests/${id}/diff`, title: `${o}/${r} pull request ${id}` };
    if (k === 'commits' && id) return { kind: 'diff', url: `${b}/diff/${enc(id)}`, title: `${o}/${r} commit ${id}` };
    if ((k === 'src' || k === 'raw') && id && rest.length) return { kind: 'file', url: `https://bitbucket.org/${o}/${r}/raw/${enc([id, ...rest].join('/'))}`, title: `${o}/${r}: ${rest.join('/')}` };
    if (!k || k === 'src') return { kind: 'repo', url: `https://bitbucket.org/${o}/${r}/get/${id ? enc(id) : 'HEAD'}.tar.gz`, title: `${o}/${r}`, sub: '' };
  }
  if (h === 'gitlab.com' && ok) {
    const [repo, what] = u.pathname.replace(/\/+$/, '').split('/-/'), b = 'https://gitlab.com' + repo, w = (what || '').split('/');
    if (w[0] === 'merge_requests' && w[1]) return { kind: 'diff', url: `${b}/-/merge_requests/${w[1]}.diff`, title: `${repo.slice(1)} merge request ${w[1]}` };
    if (w[0] === 'commit' && w[1]) return { kind: 'diff', url: `${b}/-/commit/${w[1]}.diff`, title: `${repo.slice(1)} commit ${w[1]}` };
    if (w[0] === 'blob' && w[2]) return { kind: 'file', url: `${b}/-/raw/${w.slice(1).join('/')}`, title: `${repo.slice(1)}: ${w.slice(2).join('/')}` };
    if (!what || w[0] === 'tree') return { kind: 'repo', url: `${b}/-/archive/${w[1] || 'HEAD'}/code.tar.gz`, title: repo.slice(1), sub: w.slice(2).join('/') };
  }
  return { kind: 'page', url: u.href, title: u.hostname };
}

/* ---------- turning what came back into text ---------- */
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', mdash: '—', ndash: '–', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', copy: '©' };
const point = n => { try { return String.fromCodePoint(n); } catch { return ''; } };
export function pageText(html) {
  const title = (html.match(/<title[^>]*>([^<]{0,300})/i)?.[1] || '').trim(), main = html.match(/<(main|article)\b[\s\S]*<\/\1>/i)?.[0] || html;
  const clean = s => s.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|noscript|svg|nav|footer|header|form|template|iframe)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<li\b[^>]*>/gi, '\n- ').replace(/<(br|p|div|tr|h[1-6]|pre|section|article|blockquote)\b[^>]*>|<\/(p|div|tr|h[1-6]|pre|ul|ol|table)>/gi, '\n').replace(/<[^>]*>/g, ' ')
    .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => e[0] === '#' ? point(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e.toLowerCase()] ?? m).replace(/[ \t\u00a0]+/g, ' ').replace(/ ?\n[ \n]*/g, '\n').trim();
  let text = clean(main); if (text.length < 300 && main !== html) text = clean(html); return { title: clean(title), text };
}
export function untar(buf) {
  const out = []; let i = 0, long = '';
  while (i + 512 <= buf.length && out.length < 5000) {
    const h = buf.subarray(i, i + 512); if (!h[0]) break; const s = (a, n) => h.toString('utf8', a, a + n).replace(/\0[\s\S]*$/, ''), size = parseInt(s(124, 12).trim() || '0', 8) || 0, t = s(156, 1), d = buf.subarray(i + 512, i + 512 + size); i += 512 + Math.ceil(size / 512) * 512;
    if (t === 'L') { long = d.toString('utf8').replace(/\0.*$/, ''); continue; } if (t === 'x') { long = d.toString('utf8').match(/\d+ path=([^\n]+)/)?.[1] || ''; continue; } if (t === 'g') continue;
    const name = (long || (s(257, 5) === 'ustar' && s(345, 155) ? s(345, 155) + '/' : '') + s(0, 100)).split('/').slice(1).join('/'); long = ''; if ((t === '0' || t === '') && name) out.push({ name, size, data: d });
  } return out;
}
const SKIP = /(^|\/)(node_modules|vendor|dist|build|\.git|\.next|coverage|__pycache__)\/|(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|poetry\.lock|go\.sum|Cargo\.lock)$|\.(min\.(js|css)|map|png|jpe?g|gif|webp|ico|svg|pdf|zip|gz|jar|woff2?|ttf|eot|mp[34]|wasm|onnx|lock|exe|so|dll|bin)$/i;
const KEY = /(^|\/)(readme[^/]*|dockerfile|docker-compose[^/]*|package\.json|pom\.xml|requirements\.txt|pyproject\.toml|go\.mod|jenkinsfile|chart\.yaml|values\.yaml|makefile|main\.\w+|index\.\w+|app\.\w+)$/i;
const STOP = new Set('the and for with this that what how why does from are was were can you please link code file files repo repository about explain tell give show into http https www com org diff pull request requests review check there any have has not but its'.split(' '));
export const words = q => [...new Set(q.replace(/https?:\/\/\S+/g, ' ').toLowerCase().match(/[\p{L}\p{N}_-]{3,}/gu) || [])].filter(w => !STOP.has(w)).slice(0, 20);
const hits = (s, ws) => { s = s.toLowerCase(); let n = 0; for (const w of ws) { let i = -1, c = 0; while (c < 5 && (i = s.indexOf(w, i + 1)) >= 0) c++; n += c; } return n; };
// The start of a long text, or the parts that match the question best, in their original order.
export function excerpt(text, ws, max) {
  if (text.length <= max) return { text, cut: false }; const size = 1200, parts = []; for (let i = 0; i < text.length && parts.length < 400; i += size) parts.push({ i, t: text.slice(i, i + size) });
  const best = parts.map(p => ({ ...p, n: hits(p.t, ws) + (p.i === 0 ? 3 : 0) - p.i / 1e7 })).sort((a, b) => b.n - a.n).slice(0, Math.max(1, Math.floor(max / (size + 6)))).sort((a, b) => a.i - b.i);
  return { text: best.map((p, k) => (k && best[k - 1].i + size !== p.i ? '\n[…]\n' : '') + p.t).join('').slice(0, max), cut: true };
}
function pack(files, ws, max) { // files: {name, text, extra}
  const order = files.map((f, i) => ({ ...f, n: hits(f.name, ws) * 6 + hits(f.text.slice(0, 60_000), ws) + (f.boost || 0) - i / 1000 })).sort((a, b) => b.n - a.n); let out = '', used = 0, cut = false;
  for (const f of order) { const left = max - out.length - f.name.length - 12; if (left < 300) { cut = true; break; } const e = excerpt(f.text, ws, Math.min(left, Math.max(2500, Math.floor(max / 2)))); out += `\n=== ${f.name}\n${e.text}\n`; used++; cut ||= e.cut; }
  return { text: out, used, cut: cut || used < files.length };
}

/* ---------- reading one link, remembered for 10 minutes ---------- */
const cache = new Map();
async function load(p) {
  const hit = cache.get(p.url + '#' + (p.sub || '')); if (hit && hit.until > Date.now()) return hit.v;
  let r; try { r = await web.get(p.url, p.kind === 'repo' ? 60 * MB : 2 * MB); } catch (e) { if (e instanceof No) throw e; throw new No('The site could not be reached.'); }
  const host = new URL(p.url).hostname, code = p.kind !== 'page';
  if ([401, 403, 404, 410].includes(r.status) || (r.url && /(^accounts\.|\/(login|signin|sign_in|account\/signin)(\/|\?|$))/i.test(r.url.replace(/^https?:\/\//, '')) && r.url !== p.url)) throw new No(code ? `It is private, or it does not exist. JaskAi can only open public code. Paste the part you want to ask about instead.` : `The site did not allow it (${r.status}). It may need sign-in. Paste the text instead.`);
  if (r.status === 429) throw new No(`${host} is limiting requests right now. Try again in a few minutes.`); if (r.status !== 200) throw new No(`The site answered with an error (${r.status}).`);
  let v;
  if (p.kind === 'repo') {
    if (r.cut) throw new No('That repository is too large to read (over 60 MB zipped). Link to one file or folder’s file instead.'); let tar; try { tar = gunzipSync(r.body, { maxOutputLength: 200 * MB }); } catch { throw new No('That repository is too large to read, or its download is broken.'); }
    const all = untar(tar).filter(f => !p.sub || f.name.startsWith(p.sub.replace(/\/$/, '') + '/') || f.name === p.sub), keep = all.filter(f => !SKIP.test(f.name) && f.size > 0 && f.size < 300_000 && !f.data.subarray(0, 1000).includes(0)); let total = 0;
    v = { names: all.map(f => f.name), files: keep.filter(f => (total += f.size) < 15 * MB).map(f => ({ name: f.name, text: f.data.toString('utf8'), boost: KEY.test(f.name) ? (/^readme/i.test(f.name) ? 4 : 2) - f.name.split('/').length / 2 : 0 })) };
  } else {
    const s = r.body.toString('utf8');
    if (p.kind === 'diff') { if (/^\s*<(!doctype|html)/i.test(s)) throw new No('It is private, or it does not exist. Paste the diff instead.'); v = { files: s.split(/^(?=diff --git )/m).filter(x => x.trim()).map(x => ({ name: x.match(/^diff --git a\/.+? b\/(.+)$/m)?.[1] || 'changes', text: x, plus: (x.match(/^\+(?!\+\+)/gm) || []).length, minus: (x.match(/^-(?!--)/gm) || []).length })), cut: r.cut }; }
    else if (p.kind === 'page' && /html/i.test(r.type || (/^\s*</.test(s) ? 'html' : ''))) { const t = pageText(s); if (t.text.length < 80) throw new No('That page builds its content in the browser, so there was no text to read. Paste the text instead.'); v = { title: t.title, text: t.text, cut: r.cut }; }
    else if (/^(image|audio|video|font)\/|pdf|zip|octet-stream/i.test(r.type) || r.body.subarray(0, 1000).includes(0)) throw new No('That file is not text, so it cannot be read.');
    else v = { text: s, cut: r.cut };
  }
  cache.set(p.url + '#' + (p.sub || ''), { v, until: Date.now() + 600_000 }); while (cache.size > 6) cache.delete(cache.keys().next().value); return v;
}
export const findLinks = s => [...new Set((s.match(/https?:\/\/[^\s<>"'`\\]+/gi) || []).map(x => { x = x.replace(/[.,;:!?…]+$/, ''); while (/[)\]}]$/.test(x) && (x.match(/[([{]/g) || []).length < (x.match(/[)\]}]/g) || []).length) x = x.slice(0, -1); return x; }))];
export async function readLink(raw, q, max) {
  let title = raw; try {
    const p = plan(checkUrl(raw)); title = p.title; const v = await load(p), ws = words(q); let body, cut;
    if (p.kind === 'repo') { const tree = v.names.slice(0, 400).join('\n').slice(0, Math.floor(max * .22)), x = pack(v.files, ws, max - tree.length); body = `Repository ${p.title}${p.sub ? ', folder ' + p.sub : ''}: ${v.names.length} files.\nFILE LIST${v.names.length > 400 ? ' (start)' : ''}:\n${tree}\n\nFILES MOST RELATED TO THE QUESTION:${x.text}`; cut = x.cut; }
    else if (p.kind === 'diff') { const f = v.files.filter(f => !SKIP.test(f.name)), list = v.files.map(f => `${f.name} (+${f.plus} -${f.minus})`).join('\n').slice(0, Math.floor(max * .2)), x = pack(f, ws, max - list.length); body = `Code changes: ${p.title}, ${v.files.length} files.\nCHANGED FILES:\n${list}\n\nDIFF:${x.text}`; cut = x.cut || v.cut; }
    else { const x = excerpt(v.text, ws, max); if (v.title) title = v.title; body = x.text; cut = x.cut || v.cut; }
    return { ok: true, url: raw, title, body, cut };
  } catch (e) { if (!(e instanceof No)) console.error('Link:', e.message); return { ok: false, url: raw, title, why: e instanceof No ? e.message : 'It could not be read.' }; }
}

// A public repository, one file, or the changes of a pull request, whole, for the code workspace.
const HIDDEN = /(^|\/)(\.env(\..+)?|id_rsa|.*\.(pem|key|p12|pfx|tfstate))$/i;
export async function openCode(raw, room = 2_500_000, most = 200) {
  try {
    const p = plan(checkUrl(/^[\w.-]+\/[\w.-]+$/.test(raw.trim()) ? 'https://github.com/' + raw.trim() : raw.trim())); if (p.kind === 'page') throw new No('Paste the link of a public repository, a file, or a pull request on GitHub, GitLab or Bitbucket.'); const v = await load(p), files = {}; let left = 0, n = 0;
    const list = p.kind === 'file' ? [{ name: decodeURIComponent(new URL(p.url).pathname.split('/').pop()) || 'file.txt', text: v.text }] : p.kind === 'diff' ? v.files.map(f => ({ name: f.name + '.diff', text: f.text })) : [...v.files].sort((a, b) => (b.boost || 0) - (a.boost || 0) || a.name.split('/').length - b.name.split('/').length);
    for (const f of list) { if (HIDDEN.test(f.name.replace(/\.diff$/, '')) || SKIP.test(f.name.replace(/\.diff$/, '')) || Object.keys(files).length >= most || n + f.text.length > room) { left++; continue; } files[p.sub && f.name.startsWith(p.sub + '/') ? f.name.slice(p.sub.length + 1) : f.name] = f.text.replace(/\r\n/g, '\n'); n += f.text.length; }
    if (!n) throw new No('There is no code in there that can be opened.'); return { title: p.title, kind: p.kind, files, left: left + (p.kind === 'repo' ? v.names.length - v.files.length : 0) };
  } catch (e) { if (e instanceof No) throw new Bad(400, e.message); console.error('Repo:', e.message); throw new Bad(502, 'That code could not be opened. Try again in a moment.'); }
}
