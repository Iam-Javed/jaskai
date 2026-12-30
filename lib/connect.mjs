// Connected apps: Jira, Bitbucket and Google Calendar, each with the person's own access and read-only, plus WhatsApp.
// Keys are encrypted before they are stored and never go back to the browser. What comes from these apps is answered
// without Google's free AI plan and is not written to the activity log.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { Bad } from './http.mjs';
import { col } from './db.mjs';

const E = process.env, READS = ['jira', 'bitbucket', 'calendar'], KINDS = [...READS, 'whatsapp'], NAME = { jira: 'Jira', bitbucket: 'Bitbucket', calendar: 'Google Calendar', whatsapp: 'WhatsApp' };
const JIRA = 'https://api.atlassian.com/ex/jira/', BB = 'https://api.bitbucket.org/2.0/', CAL = 'https://www.googleapis.com/calendar/v3/';
let key = null; export const setKey = k => { key = k; };
const lock = (o, id) => { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key, iv).setAAD(Buffer.from(id)); return Buffer.concat([iv, c.update(JSON.stringify(o), 'utf8'), c.final(), c.getAuthTag()]).toString('base64'); };
const unlock = (s, id) => { const b = Buffer.from(s, 'base64'), d = createDecipheriv('aes-256-gcm', key, b.subarray(0, 12)).setAAD(Buffer.from(id)).setAuthTag(b.subarray(-16)); return JSON.parse(Buffer.concat([d.update(b.subarray(12, -16)), d.final()]).toString('utf8')); };

export const seal = lock, unseal = unlock; // documents are stored the same way

/* ---------- what is stored: one small document for each app of each person ---------- */
export async function put(uid, kind, { uid: _, fresh, ...secret }, label, choices) { const _id = uid + ':' + kind; await (await col('connections')).replaceOne({ _id }, { _id, uid, kind, label: String(label).slice(0, 120), ...(choices?.length > 1 && { choices: choices.slice(0, 12) }), box: lock(secret, _id), at: new Date() }, { upsert: true }); }
export const list = async uid => (await (await col('connections')).find({ uid, app: { $exists: false } }).toArray()).map(c => ({ kind: c.kind, label: c.label, broken: !!c.broken, at: c.at, ...(c.choices && { choices: c.choices }), ...(c.kind === 'whatsapp' && unlock(c.box, c._id)) })); // WhatsApp holds no key, only the person's own number and people
const broken = (uid, kind) => col('connections').then(c => c.updateOne({ _id: uid + ':' + kind }, { $set: { broken: true } })).catch(() => {});
async function secrets(uid) { const r = {}; for (const c of await (await col('connections')).find({ uid, app: { $exists: false } }).toArray()) if (!c.broken) try { r[c.kind] = Object.assign(unlock(c.box, c._id), { uid }); } catch { await broken(uid, c.kind); } return r; } // cannot be opened when the app's own key has changed
export async function drop(uid, kind) {
  const c = await col('connections'), _id = uid + ':' + kind, d = await c.findOne({ _id }); await c.deleteOne({ _id });
  if (kind === 'calendar' && d) try { await fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', signal: AbortSignal.timeout(5000), body: new URLSearchParams({ token: unlock(d.box, _id).refresh }) }); } catch {}
}

/* ---------- calling the apps. Only these fixed addresses are ever called ---------- */
const basic = (a, b) => 'Basic ' + Buffer.from(`${a}:${b}`).toString('base64');
class Gone extends Error {}
// Connected with one click (OAuth): a short key that is renewed with a longer one. Atlassian replaces the longer one at
// every renewal, so the new one is saved at once. Connected with a pasted token: that token.
const OAUTH = { jira: { id: () => E.ATLASSIAN_CLIENT_ID, secret: () => E.ATLASSIAN_CLIENT_SECRET, ask: 'https://auth.atlassian.com/authorize', token: 'https://auth.atlassian.com/oauth/token' }, bitbucket: { id: () => E.BITBUCKET_CLIENT_ID, secret: () => E.BITBUCKET_CLIENT_SECRET, ask: 'https://bitbucket.org/site/oauth2/authorize', token: 'https://bitbucket.org/site/oauth2/access_token' } };
export const oneClick = kind => !!(OAUTH[kind].id() && OAUTH[kind].secret());
async function keys(kind, body) {
  const o = OAUTH[kind], j = kind === 'jira'; let r; try { r = await fetch(o.token, { method: 'POST', signal: AbortSignal.timeout(12_000), headers: j ? { 'content-type': 'application/json', accept: 'application/json' } : { authorization: basic(o.id(), o.secret()), accept: 'application/json' }, body: j ? JSON.stringify({ ...body, client_id: o.id(), client_secret: o.secret() }) : new URLSearchParams(body) }); } catch { throw new Error(`${NAME[kind]} did not answer.`); }
  const d = await r.json().catch(() => ({})); if (!d.access_token) { console.warn(kind, 'login:', r.status, d.error); throw [400, 401, 403].includes(r.status) && /invalid_grant|unauthorized_client|access_denied/.test(d.error || '') ? new Gone(`${NAME[kind]} access has ended.`) : new Error(`${NAME[kind]} did not accept the login.`); }
  return { oauth: true, access: d.access_token, until: Date.now() + (d.expires_in || 3600) * 1000 - 120_000, ...(d.refresh_token && { refresh: d.refresh_token }) };
}
async function auth(kind, s) {
  if (!s.oauth) return basic(s.email, s.token); if (s.until > Date.now()) return 'Bearer ' + s.access; if (!s.refresh) throw new Gone(`${NAME[kind]} access has ended.`);
  await (s.fresh ??= keys(kind, { grant_type: 'refresh_token', refresh_token: s.refresh }).then(async k => { Object.assign(s, k); const _id = s.uid + ':' + kind, { uid, fresh, ...keep } = s; await (await col('connections')).updateOne({ _id }, { $set: { box: lock(keep, _id) } }); }).finally(() => { s.fresh = null; })); return 'Bearer ' + s.access;
}
async function get(kind, url, authorization, { text, post } = {}) {
  let r; try { r = await fetch(url, { signal: AbortSignal.timeout(12_000), headers: { authorization, accept: text ? '*/*' : 'application/json', ...(post && { 'content-type': 'application/json' }) }, ...(post && { method: 'POST', body: JSON.stringify(post) }) }); } catch { throw new Error(`${NAME[kind]} did not answer.`); }
  if (r.status === 401) throw new Gone(`${NAME[kind]} refused the key. It may have expired.`);
  if (r.status === 403) throw new Error(`${NAME[kind]} says this key may not read that. Check the token's scopes.`);
  if (r.status === 404) throw new Error(`${NAME[kind]} could not find that, or this account cannot see it.`);
  if (r.status === 429) throw new Error(`${NAME[kind]} is asking for a pause. Try again in a minute.`);
  if (!r.ok) { const m = await r.json().catch(() => null); throw new Error(`${NAME[kind]}: ${String(m?.errorMessages?.[0] || m?.error?.message || 'error ' + r.status).slice(0, 200)}`); }
  return text ? (await r.text()).slice(0, 400_000) : r.json();
}
const jira = async (s, path, o) => get('jira', JIRA + s.cloud + '/rest/api/3/' + path, await auth('jira', s), o), bb = async (s, path, o) => get('bitbucket', BB + path, await auth('bitbucket', s), o), enc = encodeURIComponent;
const field = (v, max, what) => { v = typeof v === 'string' ? v.trim() : ''; if (!v || v.length > max || /[\r\n\0]/.test(v)) throw new Bad(400, `Check the ${what}.`); return v; };
const mail = v => { v = field(v, 120, 'email'); if (!/^[^\s@:]+@[^\s@:]+\.[a-z]{2,}$/i.test(v)) throw new Bad(400, 'Check the email.'); return v; };
// Checks a new key with the app itself before it is saved.
export async function link(uid, kind, b) {
  try {
    if (kind === 'jira') {
      const site = field(b.site, 200, 'site').replace(/^https?:\/\//i, '').split('/')[0].toLowerCase(); if (!/^[a-z0-9][a-z0-9-]{0,62}\.atlassian\.net$/.test(site)) throw new Bad(400, 'The site looks like yourcompany.atlassian.net.');
      const s = { site, email: mail(b.email), token: field(b.token, 1000, 'token') }; let r; try { r = await (await fetch(`https://${site}/_edge/tenant_info`, { signal: AbortSignal.timeout(8000), redirect: 'error' })).json(); } catch {} if (!/^[0-9a-f-]{36}$/i.test(r?.cloudId || '')) throw new Bad(400, 'That Jira site was not found.');
      s.cloud = r.cloudId; const me = await jira(s, 'myself'); await put(uid, kind, s, `${me.displayName || s.email} · ${site}`);
    } else if (kind === 'bitbucket') {
      const ws = field(b.site, 200, 'workspace').replace(/^https?:\/\/bitbucket\.org\//i, '').split('/')[0].toLowerCase(); if (!/^[a-z0-9_.-]{1,62}$/.test(ws)) throw new Bad(400, 'The workspace is the first word after bitbucket.org/ in your repository link.');
      const s = { ws, email: mail(b.email), token: field(b.token, 1000, 'token') }; const r = await bb(s, `repositories/${ws}?role=member&pagelen=1&fields=size,values.slug`); if (!r.values?.length) throw new Bad(400, 'The key works, but it sees no repositories in that workspace.');
      await put(uid, kind, s, `${ws}${r.size ? ` · ${r.size} repositories` : ''}`);
    } else throw new Bad(400, 'Unknown app.');
  } catch (e) { if (e instanceof Bad) throw e; throw new Bad(400, e.message); }
}

/* ---------- one login for Jira and Bitbucket ---------- */
export function askUrl(kind, back, state) { const j = kind === 'jira'; return OAUTH[kind].ask + '?' + new URLSearchParams({ client_id: OAUTH[kind].id(), response_type: 'code', state, redirect_uri: back, ...(j && { audience: 'api.atlassian.com', scope: 'read:jira-work read:jira-user offline_access', prompt: 'consent' }) }); }
export async function arrive(uid, kind, code, back) { // back from the login page: get the keys, see what they open, save
  const s = { uid, ...await keys(kind, { grant_type: 'authorization_code', code, redirect_uri: back }) };
  if (kind === 'jira') { const l = await get('jira', 'https://api.atlassian.com/oauth/token/accessible-resources', 'Bearer ' + s.access), sites = (Array.isArray(l) ? l : []).filter(x => (x.scopes || []).includes('read:jira-work') && /^https:\/\/[\w.-]+$/.test(x.url)).map(x => ({ cloud: x.id, site: x.url.slice(8) })); if (!sites.length) throw new Error('This login has no Jira site.'); s.sites = [...new Map(sites.map(x => [x.cloud, x])).values()].slice(0, 12); Object.assign(s, s.sites[0]); return put(uid, kind, s, s.site, s.sites.map(x => x.site)); }
  const l = ((await bb(s, 'user/workspaces?pagelen=50')).values || []).map(x => x.workspace?.slug || x.slug).filter(x => /^[\w.-]{1,62}$/.test(x || '')).slice(0, 12); if (!l.length) throw new Error('This login has no Bitbucket workspace.');
  const size = await Promise.all(l.map(w => bb(s, `repositories/${w}?role=member&pagelen=1&fields=size`).then(r => r.size || 0, () => 0))), top = size.indexOf(Math.max(...size)); s.ws = l[top]; await put(uid, kind, s, s.ws, l); // starts with the workspace that has the most repositories
}
export async function choose(uid, kind, name) { // another site or workspace of the same login
  const _id = uid + ':' + kind, d = await (await col('connections')).findOne({ _id }); if (!d?.choices?.includes(name)) throw new Bad(400, 'That is not one of yours.'); const s = unlock(d.box, _id); if (kind === 'jira') Object.assign(s, s.sites.find(x => x.site === name)); else s.ws = name; await put(uid, kind, s, name, d.choices);
}

/* ---------- WhatsApp: the person's own number and the people they write to ---------- */
export const number = v => { const n = String(v || '').replace(/\D/g, '').replace(/^0+/, ''); return n.length === 10 && /^[6-9]/.test(n) ? '91' + n : n.length > 10 && n.length < 16 ? n : ''; };
export async function whatsapp(uid, b) {
  const have = (await secrets(uid)).whatsapp || {}, me = number(b.phone ?? have.me); if (!me) throw new Bad(400, 'Check the number. With a country code it always works, such as +91 98765 43210.');
  const people = (Array.isArray(b.people) ? b.people : have.people || []).slice(0, 50).map(p => ({ name: String(p?.name || '').replace(/[\u0000-\u001f<>"{}]/g, ' ').trim().slice(0, 40), phone: number(p?.phone) })); if (people.some(p => !p.name || !p.phone)) throw new Bad(400, 'Each person needs a name and a full number.');
  await put(uid, 'whatsapp', { me, people }, '+' + me);
}
function person(have, to) { const w = have.whatsapp, t = String(to || '').toLowerCase().trim(); if (!w || !t) return ''; if (/^(me|myself|my number|self)$/.test(t)) return w.me; return (w.people.find(p => p.name.toLowerCase() === t) || w.people.find(p => p.name.toLowerCase().split(/\s+/).includes(t) || t.split(/\s+/).includes(p.name.toLowerCase())))?.phone || ''; }

/* ---------- Jira ---------- */
export const plain = n => !n ? '' : typeof n === 'string' ? n : n.type === 'text' ? n.text || '' : n.type === 'mention' ? n.attrs?.text || '' : n.type === 'inlineCard' ? n.attrs?.url || '' : n.type === 'hardBreak' ? '\n' : (n.type === 'listItem' ? '- ' : '') + (n.content || []).map(plain).join('') + (/paragraph|heading|codeBlock|listItem|tableRow/.test(n.type) ? '\n' : '');
const short = d => d ? String(d).slice(0, 16).replace('T', ' ') : '-';
const FIELDS = ['summary', 'status', 'priority', 'assignee', 'reporter', 'updated', 'duedate', 'issuetype', 'project'];
const row = i => `${i.key} | ${i.fields.issuetype?.name || ''} | ${i.fields.status?.name || ''} | ${i.fields.priority?.name || '-'} | ${i.fields.assignee?.displayName || 'nobody'} | updated ${short(i.fields.updated)} | due ${i.fields.duedate || '-'} | ${i.fields.summary}`;
async function readJira(s, a) {
  if (a.key) {
    const i = await jira(s, `issue/${enc(a.key)}?fields=${[...FIELDS, 'description', 'comment', 'labels', 'parent', 'created'].join(',')}`), f = i.fields, c = (f.comment?.comments || []).slice(-6);
    return { text: `JIRA ISSUE ${row(i)}\nCreated ${short(f.created)} by ${f.reporter?.displayName || '-'}${f.parent ? `\nParent: ${f.parent.key} ${f.parent.fields?.summary || ''}` : ''}${f.labels?.length ? '\nLabels: ' + f.labels.join(', ') : ''}\nDescription:\n${plain(f.description).slice(0, 4000) || '(empty)'}\nLatest comments:\n${c.map(x => `[${short(x.created)}] ${x.author?.displayName}: ${plain(x.body).trim().slice(0, 700)}`).join('\n') || '(none)'}`, sources: [{ url: `https://${s.site}/browse/${i.key}`, title: `${i.key} ${f.summary}` }] };
  }
  const q = jql => jira(s, 'search/jql', { post: { jql, maxResults: 25, fields: FIELDS } }), mine = 'assignee = currentUser() AND statusCategory != Done ORDER BY updated DESC'; let jql = String(a.jql || mine).slice(0, 600), r;
  try { r = await q(jql); } catch (e) { if (e instanceof Gone || jql === mine) throw e; jql = mine; r = await q(jql); }
  return { text: `JIRA SEARCH (${jql})\nkey | type | status | priority | assignee | updated | due | summary\n${(r.issues || []).map(row).join('\n') || 'No issues match.'}${r.nextPageToken || r.isLast === false ? '\n(Only the first 25 are shown.)' : ''}`, sources: [{ url: `https://${s.site}/issues/?jql=${enc(jql)}`, title: 'Open in Jira' }] };
}

/* ---------- Bitbucket ---------- */
const seen = new Map(); // names of repositories, kept 5 minutes for each person
async function repos(uid, s) { const h = seen.get(uid); if (h && h.until > Date.now() && h.ws === s.ws) return h.list; const r = await bb(s, `repositories/${s.ws}?role=member&sort=-updated_on&pagelen=100&fields=values.slug,values.name,values.updated_on,values.mainbranch.name,values.language,values.description`), l = r.values || []; if (seen.size > 200) seen.clear(); seen.set(uid, { ws: s.ws, list: l, until: Date.now() + 300_000 }); return l; }
const flat = x => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const findRepo = (l, name) => { const n = flat(name); return n ? l.find(r => flat(r.slug) === n) || l.find(r => flat(r.name) === n) || l.find(r => flat(r.slug).includes(n) || n.includes(flat(r.slug))) : null; };
const PRIVATE_FILE = /(^|\/)(\.env(\.[\w-]+)?|.*\.(pem|key|p12|pfx|jks|keystore|tfstate|tfvars)|id_(rsa|ed25519|ecdsa)|credentials|\.npmrc|\.netrc|kubeconfig)$/i; // files that hold secrets are never read
const mask = t => t.replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(-----END [A-Z ]*PRIVATE KEY-----|$)/g, '[private key hidden]').replace(/\b(AKIA|ASIA)[A-Z0-9]{16}\b|\bgh[pousr]_[A-Za-z0-9]{30,}|\bAT(ATT|BB|CTT)[A-Za-z0-9_=-]{20,}|\bxox[abprs]-[\w-]{10,}|\bAIza[\w-]{30,}/g, '[key hidden]').replace(/((?:password|passwd|secret|token|api[_-]?key|access[_-]?key|connection[_-]?string)["']?\s*[:=]\s*)(["'])(?!\$|\{|<)[^"'\n]{6,}\2/gi, '$1$2[hidden]$2').replace(/(\w+:\/\/[^\s:/@]+:)[^\s@/${}]+@/g, '$1[hidden]@');
async function readBitbucket(uid, s, a, room) {
  const all = await repos(uid, s), site = `https://bitbucket.org/${s.ws}/`;
  if (a.do === 'repos' || !a.repo) return { text: `BITBUCKET REPOSITORIES in ${s.ws} (newest activity first)\n${all.slice(0, 60).map(r => `${r.slug} | ${r.language || '-'} | main branch ${r.mainbranch?.name || '-'} | updated ${short(r.updated_on)}${r.description ? ' | ' + r.description.slice(0, 80) : ''}`).join('\n') || 'None.'}`, sources: [{ url: `${site}workspace/repositories/`, title: s.ws }] };
  const r = findRepo(all, a.repo); if (!r) return { text: `BITBUCKET: there is no repository like "${String(a.repo).slice(0, 80)}" that this account can see. Names: ${all.slice(0, 40).map(x => x.slug).join(', ')}` };
  const base = `repositories/${s.ws}/${r.slug}/`, web = site + r.slug, who = x => x?.display_name || x?.user?.display_name || x?.raw?.split('<')[0].trim() || '-';
  if (a.do === 'prs') { const p = await bb(s, `${base}pullrequests?state=${/^(MERGED|DECLINED)$/i.test(a.state) ? a.state.toUpperCase() : 'OPEN'}&pagelen=20&sort=-updated_on`); return { text: `BITBUCKET PULL REQUESTS in ${r.slug}\n${(p.values || []).map(x => `#${x.id} | ${x.state} | ${who(x.author)} | ${x.source?.branch?.name} -> ${x.destination?.branch?.name} | updated ${short(x.updated_on)} | ${x.comment_count || 0} comments | ${x.title}`).join('\n') || 'None.'}`, sources: [{ url: `${web}/pull-requests/`, title: `${r.slug} pull requests` }] }; }
  if (a.do === 'pr') { const n = +a.id; if (!Number.isInteger(n) || n < 1) return readBitbucket(uid, s, { ...a, do: 'prs' }, room); const [x, d, c] = await Promise.all([bb(s, `${base}pullrequests/${n}`), bb(s, `${base}pullrequests/${n}/diff`, { text: true }), bb(s, `${base}pullrequests/${n}/comments?pagelen=30&sort=-created_on`).catch(() => ({}))]);
    const files = d.split(/^(?=diff --git )/m).filter(f => !PRIVATE_FILE.test(f.match(/^diff --git a\/\S+ b\/(\S+)/)?.[1] || '')).join(''), max = room - 1800;
    return { text: `BITBUCKET PULL REQUEST #${n} in ${r.slug}: ${x.title}\n${x.state}, by ${who(x.author)}, ${x.source?.branch?.name} -> ${x.destination?.branch?.name}\nReviewers: ${(x.participants || []).filter(p => p.role === 'REVIEWER').map(p => `${who(p)} (${p.approved ? 'approved' : p.state || 'waiting'})`).join(', ') || 'none'}\nDescription: ${String(x.description || '(empty)').slice(0, 700)}\nComments:\n${(c.values || []).filter(v => !v.deleted).slice(0, 6).map(v => `${who(v.user)}${v.inline ? ` on ${v.inline.path}` : ''}: ${String(v.content?.raw).slice(0, 200)}`).join('\n') || '(none)'}\nChanges${files.length > max ? ' (only the first part fits)' : ''}:\n${mask(files).slice(0, max)}`, sources: [{ url: `${web}/pull-requests/${n}`, title: `PR #${n} ${x.title}` }] }; }
  if (a.do === 'pipelines') { const p = await bb(s, `${base}pipelines/?sort=-created_on&pagelen=12`); return { text: `BITBUCKET PIPELINES in ${r.slug}\n${(p.values || []).map(x => `#${x.build_number} | ${x.state?.result?.name || x.state?.stage?.name || x.state?.name} | ${x.target?.ref_name || '-'} | ${who(x.creator)} | ${short(x.created_on)} | ${x.duration_in_seconds ?? '-'} s`).join('\n') || 'None.'}`, sources: [{ url: `${web}/pipelines`, title: `${r.slug} pipelines` }] }; }
  const branch = String(a.branch || r.mainbranch?.name || 'main').slice(0, 200);
  if (a.do === 'commits') { const c = await bb(s, `${base}commits/${enc(branch)}?pagelen=20`); return { text: `BITBUCKET COMMITS in ${r.slug} on ${branch}\n${(c.values || []).map(x => `${x.hash.slice(0, 8)} | ${short(x.date)} | ${who(x.author)} | ${x.message.split('\n')[0].slice(0, 120)}`).join('\n') || 'None.'}`, sources: [{ url: `${web}/commits/branch/${enc(branch)}`, title: `${r.slug} commits` }] }; }
  // reading code: the wanted file, or the files whose names fit the question best
  const at = (await bb(s, `${base}refs/branches/${enc(branch)}`)).target.hash, src = p => `${base}src/${at}/${p.split('/').map(enc).join('/')}`, want = String(a.path || '').replace(/^\/+/, '');
  if (PRIVATE_FILE.test(want)) return { text: `BITBUCKET: ${want} may hold secrets, so JaskAi does not read it.` };
  let files = [], next = `${base}src/${at}/?max_depth=6&pagelen=100&fields=next,values.path,values.type,values.size`; for (let i = 0; i < 4 && next; i++) { const t = await bb(s, next); files.push(...(t.values || []).filter(x => x.type === 'commit_file')); next = t.next?.startsWith(BB) ? t.next.slice(BB.length) : null; }
  const words = String(a.words || '').toLowerCase().split(/[^a-z0-9.]+/).filter(w => w.length > 2), rank = p => { const l = p.toLowerCase(), n = l.split('/').pop(); return (want && l === want.toLowerCase() ? 100 : want && l.endsWith(want.toLowerCase()) ? 50 : 0) + words.reduce((k, w) => k + (n.includes(w) ? 5 : l.includes(w) ? 2 : 0), 0) + (/^readme/i.test(p) ? 2 : 0) + (/^(jenkinsfile|bitbucket-pipelines\.yml|dockerfile|package\.json|docker-compose\.ya?ml)$/i.test(p) ? 1 : 0); };
  const ok = files.filter(f => f.size < 200_000 && !PRIVATE_FILE.test(f.path) && !/\.(png|jpe?g|gif|webp|ico|pdf|zip|gz|woff2?|ttf|mp4|lock|map|min\.js)$|(^|\/)(package-lock\.json|node_modules|dist|vendor)(\/|$)/i.test(f.path)), top = ok.map(f => [rank(f.path), f]).filter(x => x[0]).sort((x, y) => y[0] - x[0]).slice(0, want ? 1 : 3).map(x => x[1]);
  const each = Math.floor((room - 1500) / Math.max(1, top.length)), read = await Promise.all(top.map(async f => { const t = mask(await bb(s, src(f.path), { text: true })); return `FILE ${f.path}${t.length > each ? ' (first part)' : ''}\n<<<\n${t.slice(0, each)}\n>>>`; }));
  return { text: `BITBUCKET CODE in ${r.slug}, branch ${branch}\nFiles (${files.length}${next ? '+' : ''}): ${files.map(f => f.path).join(', ').slice(0, 1300)}\n${read.join('\n')}`, sources: top.map(f => ({ url: `${web}/src/${enc(branch)}/${f.path}`, title: f.path })) };
}

/* ---------- Google Calendar ---------- */
export const CAL_SCOPE = 'https://www.googleapis.com/auth/calendar.events.readonly';
async function readCalendar(uid, s, a) {
  const r = await fetch(E.GOOGLE_TOKEN_URL || 'https://oauth2.googleapis.com/token', { method: 'POST', signal: AbortSignal.timeout(10_000), body: new URLSearchParams({ client_id: E.GOOGLE_CLIENT_ID, client_secret: E.GOOGLE_CLIENT_SECRET, refresh_token: s.refresh, grant_type: 'refresh_token' }) }), t = await r.json().catch(() => ({}));
  if (!t.access_token) throw t.error === 'invalid_grant' ? new Gone('Google Calendar access has ended.') : new Error('Google did not answer.');
  const day = (v, d) => /^\d{4}-\d\d-\d\d$/.test(v || '') ? v : new Date(Date.now() + 19_800_000 + d * 86_400_000).toISOString().slice(0, 10), from = day(a.from, 0); let to = day(a.to, 7); if (to < from) to = from;
  const p = new URLSearchParams({ timeMin: from + 'T00:00:00+05:30', timeMax: to + 'T23:59:59+05:30', singleEvents: 'true', orderBy: 'startTime', maxResults: '50', timeZone: 'Asia/Kolkata', ...(a.q && { q: String(a.q).slice(0, 80) }) }), d = await get('calendar', CAL + 'calendars/primary/events?' + p, 'Bearer ' + t.access_token);
  const clock = x => x?.dateTime ? new Date(x.dateTime).toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : `${x?.date} (all day)`;
  return { text: `GOOGLE CALENDAR from ${from} to ${to}, India time\n${(d.items || []).filter(e => e.status !== 'cancelled').map(e => `${clock(e.start)} to ${clock(e.end)} | ${e.summary || '(no title)'}${e.location ? ' | at ' + e.location.slice(0, 80) : ''}${e.attendees ? ` | ${e.attendees.length} people` : ''}${e.hangoutLink ? ' | Google Meet' : ''}`).join('\n') || 'Nothing is planned.'}`, sources: [{ url: 'https://calendar.google.com/calendar/r', title: 'Google Calendar' }] };
}

/* ---------- which app a question is about ---------- */
const KEY_RE = /\b[A-Z][A-Z0-9]{1,9}-\d{1,6}\b/, NOTKEY = /^(UTF|SHA|ISO|AES|RSA|GPT|COVID|HTTP|TLS|RFC|SAA|AZ|GH|CLF|SOC|MP|USB|WPA|X)-/;
const JIRA_RE = /\bjiras?\b|\b(my|open|pending|assigned|team['’]?s?|sprint) (\w+ ){0,2}(tickets?|issues|tasks|stories|bugs|work items?)\b|\bsprint\b/i, BB_RE = /\bbit\s?bucket\b|\b(my|our|private|open|latest|the) (\w+[ -]){0,3}(repos?|repositor(y|ies)|pull requests?|prs?|pipelines?|commits?)\b|\b(pr|pull request)\s*#?\d+/i, CAL_RE = /\bcalend[ae]r\b|\b(my|our) (\w+ ){0,2}(meetings?|schedule|appointments?|events?|agenda|day)\b|\b(am i|when am i|are we) (free|busy)\b|\b(free (slot|time)|any meetings?)\b|\b(schedule|book|add|create|set up|put) (a |an |the |my )?(\w+ ){0,3}(meeting|event|appointment|call|reminder)\b/i;
const WA_RE = /\bwhats?\s?app\b/i, WA_DO = /\b(send|text|message|msg|tell|write|draft|reply|ask|inform|share|wish|ping|forward|whats?app (to )?\w+ (that|to|saying))\b/i;
export function about(q) { const k = q.match(KEY_RE)?.[0], jl = /\batlassian\.net\/\S*/i.test(q), bl = /\bbitbucket\.org\/\S+/i.test(q); return { jira: jl || JIRA_RE.test(q) || !!k && !NOTKEY.test(k), bitbucket: bl || BB_RE.test(q), calendar: CAL_RE.test(q), whatsapp: WA_RE.test(q) && WA_DO.test(q) }; }
// Links and issue keys say exactly what is meant, so no AI is needed to understand them.
export function direct(q, have) {
  const j = q.match(/atlassian\.net\/(?:browse\/|\S*selectedIssue=)([A-Z][A-Z0-9]+-\d+)/i), b = q.match(/bitbucket\.org\/([\w.-]+)\/([\w.-]+)(?:\/(pull-requests|src|commits|pipelines)(?:\/([^\s?#)]+))?)?/i), k = q.match(KEY_RE)?.[0], l = [];
  if (have.jira && (j || k && !NOTKEY.test(k) && q.length < 160)) l.push({ app: 'jira', key: (j?.[1] || k).toUpperCase() });
  if (b && have.bitbucket && b[1].toLowerCase() === have.bitbucket.ws) { const [, , repo, what, rest] = b; l.push({ app: 'bitbucket', repo, ...(what === 'pull-requests' ? /^\d+/.test(rest || '') ? { do: 'pr', id: parseInt(rest) } : { do: 'prs' } : what === 'src' && rest?.includes('/') ? { do: 'code', path: decodeURIComponent(rest.split('/').slice(1).join('/')), ...(!/^[0-9a-f]{12,40}$/.test(rest.split('/')[0]) && { branch: decodeURIComponent(rest.split('/')[0]) }) } : what === 'pipelines' ? { do: 'pipelines' } : what === 'commits' ? { do: 'commits' } : { do: 'code', words: q.replace(/https?:\S+/g, ' ') }) }); }
  return l;
}
export const PLAN = (now, apps, names, people) => `You decide what to read from a person's connected apps for their last message. ${now}
Reply with only a JSON object: {"actions":[...]} with at most 3 actions. Reply {"actions":[]} if the message does not need these apps.
${apps.includes('jira') ? 'Jira: {"app":"jira","key":"ABC-12"} for one issue, or {"app":"jira","jql":"..."} for a search. Use valid JQL, currentUser() for "my", always with a limit such as assignee, project or updated. End with ORDER BY updated DESC.\n' : ''}${apps.includes('bitbucket') ? `Bitbucket: {"app":"bitbucket","do":"repos"} lists repositories. With "repo": "prs" (and "state":"OPEN" or "MERGED"), "pr" with "id", "pipelines", "commits", or "code" with "path" (a file, if named), "branch" (only if named) and "words" (file names and terms worth looking for). Repositories: ${names || 'unknown'}\n` : ''}${apps.includes('calendar') ? 'Calendar: {"app":"calendar","from":"YYYY-MM-DD","to":"YYYY-MM-DD","q":"only if a name or word is searched"}.\n' : ''}New event: {"app":"event","title":"...","start":"YYYY-MM-DDTHH:MM","end":"YYYY-MM-DDTHH:MM","place":"","notes":""} when they ask to add, book or schedule something at a known time. One hour if no length is given.
WhatsApp: {"app":"whatsapp","phone":"digits with country code, only if a number is in the message","to":"name if given","text":"..."} when they ask to send, write or reply something on WhatsApp. Write the complete message in their voice and language, natural and ready to send. Add no facts that they did not give.${people ? ` For one of these saved people, use the name exactly as "to": ${people}. For the person themself, "to" is "me".` : ''}`;
export function readPlan(t, have) { let l = []; try { l = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)).actions; } catch {} return (Array.isArray(l) ? l : []).filter(a => a && typeof a === 'object' && (have[a.app] || ['event', 'whatsapp'].includes(a.app))).slice(0, 3); }
const line = (v, n) => String(v || '').replace(/[\u0000-\u0009\u000b-\u001f]/g, '').trim().slice(0, n);
// The person always presses send or save themselves, in WhatsApp or in Google Calendar.
function offer(a, have) {
  if (a.app === 'whatsapp') { const text = line(a.text, 1500), phone = number(a.phone) || person(have, a.to); if (!text) return null; const to = line(a.to, 40);
    return { say: `Here is your message${to ? ` for ${to}` : ''} 👇\n\n${text.split('\n').map(x => x.trim()).filter(Boolean).join('\n\n')}\n\n${phone ? 'Tap the button, WhatsApp opens the chat, and you press send.' : 'Tap the button, pick the chat, and press send.'}`, button: { label: 'Open in WhatsApp', url: `https://wa.me/${phone}?text=${enc(text)}` } }; }
  const ok = v => /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(v || ''), title = line(a.title, 200); if (!title || !ok(a.start)) return null; const c = v => v.replace(/[-:]/g, '') + '00', end = ok(a.end) && a.end > a.start ? a.end : new Date(Date.parse(a.start + 'Z') + 3_600_000).toISOString().slice(0, 16);
  const when = new Date(a.start + 'Z').toLocaleString('en-GB', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  return { say: `Ready to add: **${title.replaceAll('*', '')}**, ${when} to ${end.slice(11)}.\n\nTap the button, check it, and press Save in Google Calendar.`, button: { label: 'Add to Google Calendar', url: 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: title, dates: `${c(a.start)}/${c(end)}`, ctz: 'Asia/Kolkata', ...(a.place && { location: line(a.place, 200) }), ...(a.notes && { details: line(a.notes, 800) }) }) } };
}
export const LABEL = { jira: 'Checking Jira…', bitbucket: 'Checking Bitbucket…', calendar: 'Checking your calendar…' };
export const open = secrets;
export const repoNames = async (uid, s) => (await repos(uid, s).catch(() => [])).slice(0, 80).map(r => r.slug).join(', ');
// Runs the plan. Returns what was read, the links to it, and buttons for the person to press.
export async function run(uid, have, plan, room) {
  const parts = [], sources = [], offers = [], reads = plan.filter(a => READS.includes(a.app)), each = Math.floor(room / Math.max(1, reads.length));
  for (const a of plan) if (!READS.includes(a.app)) { const o = offer(a, have); if (o) offers.push(o); }
  await Promise.all(reads.map(async (a, i) => { try { const s = have[a.app], r = a.app === 'jira' ? await readJira(s, a) : a.app === 'bitbucket' ? await readBitbucket(uid, s, a, each) : await readCalendar(uid, s, a); parts[i] = r.text.length > each ? r.text.slice(0, each) + '\n(cut: more did not fit)' : r.text; sources.push(...(r.sources || [])); }
    catch (e) { if (e instanceof Gone) { await broken(uid, a.app); parts[i] = `${NAME[a.app].toUpperCase()}: ${e.message} Tell them to open Connectors in the menu and connect it again.`; } else { console.warn('Connector', a.app, e.message); parts[i] = `${NAME[a.app].toUpperCase()} could not be read: ${e.message}`; } } }));
  return { text: parts.filter(Boolean).join('\n\n'), sources, offers };
}
export const forgetRepos = uid => seen.delete(uid);
export { NAME, KINDS };
