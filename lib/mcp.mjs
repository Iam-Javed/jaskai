// Connectors through the Model Context Protocol, the open standard that Claude and ChatGPT connectors use too. The person signs
// in on the app's own page, JaskAi gets a key for that person only, stores it encrypted, and may use the app's tools that read.
// Tools that write, send, buy or delete are left out. What comes back is private: it never goes to a free plan that learns.
import https from 'node:https';
import { randomBytes, createHash } from 'node:crypto';
import { Bad } from './http.mjs';
import { col, bg } from './db.mjs';
import { seal, unseal } from './connect.mjs';
import { checkUrl, lookup } from './links.mjs';

const VERSION = '2025-06-18', MAX = 12;
// key: this app wants a token made on its own site, because it does not let new apps register by themselves.
export const CATALOG = [
  { id: 'notion', name: 'Notion', what: 'Your pages, notes and databases', url: 'https://mcp.notion.com/mcp' }, { id: 'github', name: 'GitHub', what: 'Private repositories, issues and pull requests', url: 'https://api.githubcopilot.com/mcp/readonly', key: 'https://github.com/settings/personal-access-tokens/new' },
  { id: 'atlassian', name: 'Jira and Confluence', what: 'Tickets, sprints and Confluence pages', url: 'https://mcp.atlassian.com/v2/mcp' }, { id: 'linear', name: 'Linear', what: 'Issues, projects and comments', url: 'https://mcp.linear.app/mcp' },
  { id: 'canva', name: 'Canva', what: 'Find and read your designs', url: 'https://mcp.canva.com/mcp' }, { id: 'figma', name: 'Figma', what: 'Design files and components', url: 'https://mcp.figma.com/mcp' }, { id: 'zapier', name: 'Zapier', what: 'Gmail, Slack, Sheets, Drive and thousands more that you allow there', url: 'https://mcp.zapier.com/api/mcp/mcp' },
  { id: 'sentry', name: 'Sentry', what: 'Errors and what caused them', url: 'https://mcp.sentry.dev/mcp' }, { id: 'vercel', name: 'Vercel', what: 'Projects, deployments and logs', url: 'https://mcp.vercel.com' }, { id: 'supabase', name: 'Supabase', what: 'Database projects', url: 'https://mcp.supabase.com/mcp?read_only=true' }, { id: 'cloudflare', name: 'Cloudflare', what: 'Workers, storage and databases', url: 'https://bindings.mcp.cloudflare.com/mcp' }, { id: 'neon', name: 'Neon', what: 'Postgres projects', url: 'https://mcp.neon.tech/mcp' },
  { id: 'posthog', name: 'PostHog', what: 'Product numbers and insights', url: 'https://mcp.posthog.com/mcp' }, { id: 'intercom', name: 'Intercom', what: 'Customer conversations', url: 'https://mcp.intercom.com/mcp' }, { id: 'huggingface', name: 'Hugging Face', what: 'AI models, datasets and papers', url: 'https://huggingface.co/mcp', key: 'https://huggingface.co/settings/tokens' },
];

/* ---------- calls: https only, public addresses only, never too long or too large ---------- */
export const wire = { send: (url, { method = 'GET', headers = {}, body } = {}) => new Promise((ok, no) => { // replaced in tests
  const u = checkUrl(url); if (u.protocol !== 'https:') return no(new Error('Only https addresses can be connected.'));
  const r = https.request(u, { method, lookup, timeout: 15_000, headers: { 'user-agent': 'JaskAi (+https://jaskai.vercel.app)', ...headers, ...(body && { 'content-length': Buffer.byteLength(body) }) } }, res => { const parts = []; let n = 0; const done = () => ok({ status: res.statusCode, headers: res.headers, text: Buffer.concat(parts).toString('utf8') }); res.on('data', c => { n += c.length; parts.push(c); if (n > 3e6) { res.destroy(); no(new Error('That answer is too large.')); } else if (/event-stream/.test(res.headers['content-type'] || '') && /\n\n$/.test(c.toString('latin1').replace(/\r/g, '')) && /"(result|error)"\s*:/.test(Buffer.concat(parts).toString('utf8'))) { res.destroy(); done(); } }); res.on('end', done); res.on('error', no); });
  const all = setTimeout(() => r.destroy(new Error('The app took too long to answer.')), 25_000); r.on('close', () => clearTimeout(all)); r.on('timeout', () => r.destroy(new Error('The app took too long to answer.'))); r.on('error', no); r.end(body);
}) };
const parse = t => { try { return JSON.parse(t); } catch { return null; } }, getJson = async url => { try { const r = await wire.send(url, { headers: { accept: 'application/json' } }); return r.status === 200 ? parse(r.text) : null; } catch { return null; } };
const events = t => t.replace(/\r/g, '').split('\n\n').map(e => parse(e.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).trim()).join('\n'))).filter(Boolean);
class Gone extends Error {}
async function rpc(s, method, params, id = 1) {
  const r = await wire.send(s.url, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'mcp-protocol-version': s.version || VERSION, ...(s.access && { authorization: 'Bearer ' + s.access }), ...(s.session && { 'mcp-session-id': s.session }) }, body: JSON.stringify({ jsonrpc: '2.0', ...(id && { id }), method, ...(params && { params }) }) });
  if (r.status === 401) throw Object.assign(new Gone('Access has ended.'), { how: r.headers['www-authenticate'] || '' }); if (r.headers['mcp-session-id']) s.session = String(r.headers['mcp-session-id']); if (!id) return null; if (r.status >= 400) throw new Error(r.status === 403 ? 'The app does not allow that for this login.' : `The app answered with error ${r.status}.`);
  const m = /event-stream/.test(r.headers['content-type'] || '') ? events(r.text).find(x => x.id === id) : parse(r.text); if (!m) throw new Error('The app gave an answer that could not be read.'); if (m.error) throw new Error(String(m.error.message || 'The app refused that.').slice(0, 200)); return m.result || {};
}
async function hello(s) { s.session = ''; const r = await rpc(s, 'initialize', { protocolVersion: VERSION, capabilities: {}, clientInfo: { name: 'JaskAi', version: '4' } }); if (r.protocolVersion) s.version = String(r.protocolVersion).slice(0, 20); await rpc(s, 'notifications/initialized', undefined, 0).catch(e => { if (e instanceof Gone) throw e; }); return r; }

/* ---------- signing in: OAuth with PKCE, on the app's own page ---------- */
const same = (a, b) => { try { return new URL(a).origin === new URL(b).origin; } catch { return false; } }, tidy = u => checkUrl(u).href;
async function discover(url) { // where does this app let people sign in?
  let how = '', open = false; try { await hello({ url }); open = true; } catch (e) { if (e instanceof Gone) how = e.how; else if (!/error (400|403|404|405|406)|does not allow/.test(e.message)) throw e; } if (open) return null;
  const u = new URL(url), path = u.pathname.replace(/\/$/, ''), told = /resource_metadata="([^"]+)"/.exec(how)?.[1]; let res = null; for (const m of [told, `${u.origin}/.well-known/oauth-protected-resource${path}`, `${u.origin}/.well-known/oauth-protected-resource`].filter(Boolean)) if ((res = await getJson(m))?.authorization_servers?.length) break; else res = null;
  const as = new URL(res?.authorization_servers?.[0] || u.origin), ap = as.pathname.replace(/\/$/, ''); let meta = null; for (const m of [`${as.origin}/.well-known/oauth-authorization-server${ap}`, `${as.origin}/.well-known/openid-configuration${ap}`, `${as.origin}${ap}/.well-known/openid-configuration`]) if ((meta = await getJson(m))?.authorization_endpoint && meta.token_endpoint) break; else meta = null;
  if (!meta) throw new Bad(400, 'This app does not offer a login that JaskAi can use.'); if (meta.code_challenge_methods_supported && !meta.code_challenge_methods_supported.includes('S256')) throw new Bad(400, 'This app’s login is not safe enough to use.');
  return { ask: tidy(meta.authorization_endpoint), token: tidy(meta.token_endpoint), register: meta.registration_endpoint && tidy(meta.registration_endpoint), own: !!meta.client_id_metadata_document_supported, issuer: meta.issuer, resource: res?.resource && same(res.resource, url) ? res.resource : url, scope: /scope="([^"]+)"/.exec(how)?.[1] || (Array.isArray(res?.scopes_supported) ? res.scopes_supported.filter(s => !/write|manage|admin|delete/i.test(s)).join(' ') : '') };
}
async function client(d, home, back) { // who JaskAi is for this app: its own public description, or a registration on the spot
  if (d.own && home.startsWith('https://jaskai.')) return { id: home + '/oauth-client.json' }; if (!d.register) throw new Bad(400, 'This app only works with apps that its maker has approved, and JaskAi is not one of them yet.');
  const r = await wire.send(d.register, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ client_name: 'JaskAi', client_uri: home, redirect_uris: [back], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none' }) }), j = parse(r.text); if (!j?.client_id) throw new Bad(400, 'This app did not accept JaskAi as a new app.'); return { id: String(j.client_id), secret: j.client_secret ? String(j.client_secret) : '' };
}
const find = b => { if (b.app === 'own') { let u; try { u = checkUrl(String(b.url || '').trim()); } catch (e) { throw new Bad(400, e.message); } if (u.protocol !== 'https:') throw new Bad(400, 'The address must start with https://'); return { id: 'own-' + createHash('sha256').update(u.href).digest('hex').slice(0, 10), name: String(b.name || '').replace(/[\r\n"`<>]/g, ' ').trim().slice(0, 40) || u.hostname.replace(/^(mcp|www)\./, ''), url: u.href }; } const a = CATALOG.find(a => a.id === b.app); if (!a) throw new Bad(400, 'Unknown app.'); return a; };
async function save(uid, a, s) { const _id = `${uid}:mcp:${a.id}`; await (await col('connections')).updateOne({ _id }, { $set: { uid, kind: 'mcp:' + a.id, app: a.id, label: a.name, at: new Date(), broken: false, tools: s.tools, box: seal({ url: a.url, access: s.access, refresh: s.refresh, until: s.until, token: s.token, id: s.id, secret: s.secret, resource: s.resource }, _id) } }, { upsert: true }); }
// The app's tools that only read, in a short form.
const READ = /^(\w+[-_:.])?(get|list|search|read|fetch|find|query|describe|show|lookup|view|retrieve|count|browse|explore)([-_A-Z]|$)/i, WRITE = /(create|update|delete|remove|write|send|post|add|set|edit|move|merge|close|archive|publish|execute|run|deploy|invite|upload|insert|drop|pay|refund|buy|cancel)/i;
export const reads = t => t.annotations?.destructiveHint !== true && (t.annotations?.readOnlyHint === true || t.annotations?.readOnlyHint === undefined && READ.test(t.name) && !WRITE.test(t.name));
const small = (o, deep = 0) => { if (!o || typeof o !== 'object' || deep > 3) return {}; const r = { ...(o.type && { type: o.type }), ...(o.enum && { enum: o.enum.slice(0, 20) }), ...(o.description && { description: String(o.description).replace(/\s+/g, ' ').slice(0, 110) }) }; if (o.properties) { r.type = 'object'; const need = Array.isArray(o.required) ? o.required : [], ks = [...new Set([...need, ...Object.keys(o.properties)])].filter(k => o.properties[k]).slice(0, 10); r.properties = Object.fromEntries(ks.map(k => [k, small(o.properties[k], deep + 1)])); r.required = need.filter(k => ks.includes(k)); } if (o.items) r.items = small(o.items, deep + 1); if (!r.type && !r.enum) r.type = 'string'; return r; };
async function learn(s) { await hello(s); const out = []; let cursor; for (let i = 0; i < 5; i++) { const r = await rpc(s, 'tools/list', cursor ? { cursor } : {}, i + 2); out.push(...(r.tools || [])); if (!(cursor = r.nextCursor)) break; } return out.filter(t => typeof t?.name === 'string' && /^[\w.:/-]{1,100}$/.test(t.name) && reads(t)).slice(0, 80).map(t => ({ name: t.name, what: String(t.description || t.title || '').replace(/\s+/g, ' ').slice(0, 260), input: small(t.inputSchema || { type: 'object', properties: {} }) })); }

export const list = async uid => (await (await col('connections')).find({ uid, app: { $exists: true } }).toArray()).map(c => ({ app: c.app, name: c.label, broken: !!c.broken, tools: (c.tools || []).length }));
const room = async (uid, id) => { const c = await col('connections'); if (!await c.findOne({ _id: `${uid}:mcp:${id}` }) && await c.countDocuments({ uid, app: { $exists: true } }) >= MAX) throw new Bad(400, `You can connect ${MAX} of these apps. Remove one first.`); };
// Starts a connection. Gives the address of the login page and what has to be remembered until the person comes back.
export async function start(uid, b, home) {
  const a = find(b); await room(uid, a.id); const token = String(b.token || '').trim();
  try {
    if (token) { if (!/^[\x21-\x7e]{8,2000}$/.test(token)) throw new Bad(400, 'Check the token.'); const s = { url: a.url, access: token }; s.tools = await learn(s); await save(uid, a, s); return { done: a.name }; } if (a.key) throw new Bad(400, 'Paste a token for this app.');
    const d = await discover(a.url); if (!d) { const s = { url: a.url }; s.tools = await learn(s); await save(uid, a, s); return { done: a.name }; } // open to everybody
    const back = home + '/api/connect', c = await client(d, home, back), verifier = randomBytes(32).toString('base64url'), state = randomBytes(16).toString('base64url'), to = new URL(d.ask); for (const [k, v] of Object.entries({ response_type: 'code', client_id: c.id, redirect_uri: back, state, code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256', resource: d.resource, ...(d.scope && { scope: d.scope }) })) to.searchParams.set(k, v);
    return { to: to.href, keep: seal({ uid, state, verifier, app: { id: a.id, name: a.name, url: a.url }, token: d.token, issuer: d.issuer, resource: d.resource, id: c.id, secret: c.secret, at: Date.now() }, 'mcp-login') };
  } catch (e) { if (e instanceof Bad) throw e; if (e instanceof Gone) throw new Bad(400, 'The app did not accept that token.'); throw new Bad(400, e.message || 'The app did not answer.'); }
}
async function keys(s, body) {
  const r = await wire.send(s.token, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' }, body: new URLSearchParams({ ...body, client_id: s.id, ...(s.secret && { client_secret: s.secret }), ...(s.resource && { resource: s.resource }) }).toString() }), j = parse(r.text); if (!j?.access_token) throw r.status === 400 || r.status === 401 ? new Gone('Access has ended.') : new Error('The app did not finish the login.');
  return { access: j.access_token, until: j.expires_in ? Date.now() + j.expires_in * 1000 - 60_000 : 0, ...(j.refresh_token && { refresh: j.refresh_token }) };
}
export async function finish(uid, q, box, home) { // back from the login page
  let k; try { k = unseal(box, 'mcp-login'); } catch { throw new Bad(400, 'again'); } if (k.uid !== uid || !k.state || q.get('state') !== k.state || Date.now() - k.at > 900_000 || q.has('iss') && k.issuer && q.get('iss') !== k.issuer) throw new Bad(400, 'again'); if (!q.get('code')) throw new Bad(400, 'cancelled');
  const s = { url: k.app.url, token: k.token, id: k.id, secret: k.secret, resource: k.resource }; Object.assign(s, await keys(s, { grant_type: 'authorization_code', code: q.get('code'), redirect_uri: home + '/api/connect', code_verifier: k.verifier })); s.tools = await learn(s); await save(uid, k.app, s); return k.app.name;
}
export async function drop(uid, id) { await (await col('connections')).deleteOne({ _id: `${uid}:mcp:${String(id).slice(0, 40)}`, app: { $exists: true } }); }

/* ---------- using them ---------- */
export async function open(uid) { const r = []; for (const c of await (await col('connections')).find({ uid, app: { $exists: true }, broken: { $ne: true } }).toArray()) try { r.push({ ...unseal(c.box, c._id), _id: c._id, app: c.app, name: c.label, tools: c.tools || [] }); } catch {} return r; }
const words = t => new Set(String(t).toLowerCase().replace(/([a-z])([A-Z])/g, '$1 $2').match(/[a-z]{3,}/g) || []);
// Free models read little at a time, so they get only the tools that fit the goal best.
export function choose(apps, goal, max = 6) { const g = words(goal), l = apps.flatMap(a => a.tools.map(t => { const n = words(t.name.replace(/[_-]/g, ' ')), w = words(t.what), named = g.has(a.name.toLowerCase().split(' ')[0]); return { a, t, n: (named ? 6 : 0) + [...g].filter(x => n.has(x) || n.has(x.replace(/s$/, ''))).length * 3 + [...g].filter(x => w.has(x)).length + (/search|list/i.test(t.name) ? 1.5 : 0) }; })).sort((x, y) => y.n - x.n).slice(0, max); return l.map(({ a, t }, i) => ({ id: `app${i + 1}_${t.name.replace(/[^\w-]/g, '_').slice(0, 48)}`, app: a, tool: t })); }
export const mentioned = (apps, q) => apps.some(a => new RegExp(`(?<![\\w])${a.name.split(' ')[0].replace(/[^\w ]/g, '')}(?![\\w])`, 'i').test(q) || a.app === 'atlassian' && /\b(jira|confluence)\b/i.test(q));
export async function use(pick, args) {
  const s = pick.app, renew = async () => { if (!s.refresh) throw new Gone('Access has ended.'); Object.assign(s, await keys(s, { grant_type: 'refresh_token', refresh_token: s.refresh })); await (await col('connections')).updateOne({ _id: s._id }, { $set: { box: seal({ url: s.url, access: s.access, refresh: s.refresh, until: s.until, token: s.token, id: s.id, secret: s.secret, resource: s.resource }, s._id) } }); };
  try {
    if (s.until && s.until < Date.now()) await renew(); const go = async () => { if (!s.ready) { await hello(s); s.ready = true; } return rpc(s, 'tools/call', { name: pick.tool.name, arguments: args || {} }, 9); }; let r; try { r = await go(); } catch (e) { if (!(e instanceof Gone) || !s.refresh) throw e; s.ready = false; await renew(); r = await go(); }
    const t = (r.content || []).map(c => c.type === 'text' ? c.text : c.type === 'resource' ? c.resource?.text || '' : c.type === 'resource_link' ? c.uri : '').join('\n').trim() || (r.structuredContent ? JSON.stringify(r.structuredContent) : ''); return r.isError ? 'Failed: ' + t.slice(0, 400) : t.slice(0, 12_000) || 'Nothing was found.';
  } catch (e) { if (e instanceof Gone) { bg((await col('connections')).updateOne({ _id: s._id }, { $set: { broken: true } })); return `Failed: ${s.name} access has ended. Tell them to open Connectors and connect it again.`; } return 'Failed: ' + e.message; }
}
