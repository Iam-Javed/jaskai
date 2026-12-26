// Connectors: Jira, Bitbucket, Google Calendar and WhatsApp. Keys go straight to the server and are never kept in the browser.
import { $, el, cfg, post, allowed, shareChat, hooks, say } from './app.js';
import { closeMenu } from './side.js';
const TOKENS = 'https://id.atlassian.com/manage-profile/security/api-tokens';
const APPS = [
  { id: 'jira', name: 'Jira', what: 'Your tickets, sprints and comments', ask: '"What are my open tickets?"', fields: [['site', 'Jira site', 'yourcompany.atlassian.net', 'url'], ['email', 'Atlassian email', 'you@company.com', 'email'], ['token', 'API token', 'Paste it here', 'off']],
    steps: [['Open ', TOKENS, 'Atlassian API tokens'], ['Press ', '', 'Create API token with scopes'], ['Pick ', '', 'Jira', ', then only ', 'read:jira-work', ' and ', 'read:jira-user']] },
  { id: 'bitbucket', name: 'Bitbucket', what: 'Private repositories, pull requests, code and pipelines', ask: '"Any open pull requests in my repo?"', fields: [['site', 'Workspace', 'The word after bitbucket.org/', 'url'], ['email', 'Atlassian email', 'you@company.com', 'email'], ['token', 'API token', 'Paste it here', 'off']],
    steps: [['Open ', TOKENS, 'Atlassian API tokens'], ['Press ', '', 'Create API token with scopes'], ['Pick ', '', 'Bitbucket', ', then only ', 'read:repository', ', ', 'read:pullrequest', ' and ', 'read:pipeline']] },
  { id: 'calendar', name: 'Google Calendar', what: 'See your meetings and free time, prepare new events', ask: '"What is on my calendar tomorrow?"' },
  { id: 'whatsapp', name: 'WhatsApp', what: 'Add your number, then ask for any message', ask: '"WhatsApp Amma that I will reach by 8"' },
];
const list = $('appsList'), box = $('apps'); let have = [], google = false, click = [], setup = '', shown = '';
const call = async b => { const r = await (await post('connect', b)).json(); ({ apps: have, google } = r); click = r.click || []; setup = r.setup || ''; };
const tell = (t, good) => { $('appsErr').textContent = t; $('appsErr').className = good ? 'good' : 'bad'; };
const button = (t, f, c = 'btn') => { const b = el('button', c, t); b.type = 'button'; b.onclick = () => f(b); return b; };
const link = (t, to, c = 'btn') => { const k = el('a', c, t); k.href = to; return k; };
// Asks once more, then does it.
const sure = (t, f) => button(t, async b => { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again'; setTimeout(() => { delete b.dataset.sure; b.textContent = t; }, 3000); return; } b.disabled = true; try { await f(); draw(); } catch (e) { tell(e.message); b.disabled = false; } }, 'btn danger');
const remove = a => sure('Remove', async () => { await call({ do: 'drop', app: a.id }); tell(a.name + ' was removed.', true); });
// One login can open several sites or workspaces.
function chooser(a, c) { const s = el('select'); s.setAttribute('aria-label', a.name + (a.id === 'jira' ? ' site' : ' workspace')); for (const n of c.choices) { const o = el('option', '', n); o.value = n; o.selected = n === c.label; s.append(o); } s.onchange = async () => { try { await call({ do: 'choose', app: a.id, name: s.value }); tell(`${a.name} now uses ${s.value}.`, true); } catch (e) { tell(e.message); } draw(); }; return s; }
/* ---------- WhatsApp: your number, and the people you write to ---------- */
function numberForm(c) {
  const f = el('form'), l = el('label', '', 'Your WhatsApp number'), i = l.appendChild(el('input')), go = el('button', 'btn green-btn', 'Connect'); i.type = 'tel'; i.inputMode = 'tel'; i.autocomplete = 'tel'; i.required = true; i.maxLength = 20; i.placeholder = '98765 43210'; if (c) i.value = '+' + c.me; f.append(l, go);
  f.onsubmit = async e => { e.preventDefault(); go.disabled = true; go.textContent = 'Connecting…'; tell(''); try { await call({ do: 'whatsapp', phone: i.value }); shown = ''; draw(); tell('WhatsApp is connected. Add the people you write to, then say: "WhatsApp Amma that I will reach by 8".', true); } catch (x) { tell(x.message); go.disabled = false; go.textContent = 'Connect'; } }; return f;
}
function people(c) {
  const d = el('div'), keep = async (l, note) => { try { await call({ do: 'whatsapp', people: l }); draw(); tell(note, true); } catch (e) { tell(e.message); } }, row = d.appendChild(el('div', 'pp'));
  for (const p of c.people) { const b = button(p.name + ' ×', () => keep(c.people.filter(x => x !== p), p.name + ' was removed.')); b.title = '+' + p.phone; b.setAttribute('aria-label', 'Remove ' + p.name); row.append(b); }
  if (navigator.contacts?.select) row.append(button('Add from contacts', async () => { try { const got = await navigator.contacts.select(['name', 'tel'], { multiple: true }), l = got.filter(x => x.name?.[0] && x.tel?.[0]).map(x => ({ name: x.name[0], phone: x.tel[0] })); if (l.length) await keep([...c.people, ...l], `${l.length} added.`); } catch {} }));
  const f = d.appendChild(el('form')), two = f.appendChild(el('div', 'duo')), n = two.appendChild(el('input')), t = two.appendChild(el('input')); n.placeholder = 'Name'; n.setAttribute('aria-label', 'Name'); n.maxLength = 40; t.placeholder = 'Number'; t.setAttribute('aria-label', 'Number'); t.type = 'tel'; t.maxLength = 20; n.required = t.required = true; f.append(el('button', 'btn', 'Add person')); f.onsubmit = e => { e.preventDefault(); keep([...c.people, { name: n.value, phone: t.value }], n.value.trim() + ' was added.'); }; return d;
}
function form(a) {
  const f = el('form'), ol = el('ol'), go = el('button', 'btn green-btn', 'Connect ' + a.name), inputs = {};
  for (const [pre, url, name, ...rest] of a.steps) { const li = el('li', '', pre); if (url) { const k = el('a', '', name); k.href = url; k.target = '_blank'; k.rel = 'noopener noreferrer'; li.append(k); } else li.append(el('b', '', name)); rest.forEach((x, i) => li.append(i % 2 ? el('b', '', x) : x)); ol.append(li); }
  f.append(ol); for (const [k, label, hint, kind] of a.fields) { const l = el('label', '', label), i = inputs[k] = el('input'); i.placeholder = hint; i.required = true; i.maxLength = k === 'token' ? 1000 : 200; i.type = k === 'token' ? 'password' : k === 'email' ? 'email' : 'text'; i.autocomplete = k === 'token' ? 'off' : kind === 'email' ? 'email' : 'off'; i.autocapitalize = 'none'; i.spellcheck = false; if (k === 'email') i.value = cfg?.user?.email || ''; l.append(i); f.append(l); }
  f.append(go); f.onsubmit = async e => { e.preventDefault(); go.disabled = true; go.textContent = 'Checking…'; tell(''); try { await call({ do: 'link', app: a.id, ...Object.fromEntries(Object.entries(inputs).map(([k, i]) => [k, i.value])) }); shown = ''; draw(); tell(a.name + ' is connected. Try asking: ' + a.ask, true); } catch (x) { tell(x.message); go.disabled = false; go.textContent = 'Connect ' + a.name; } box.scrollTop = 0; }; return f;
}
function draw() {
  const both = click.length === 2, off = both && ['jira', 'bitbucket'].some(k => !have.find(x => x.kind === k && !x.broken)), top = [];
  if (off) { const d = el('div', 'app one'); d.append(link('Connect Jira and Bitbucket', '/api/atlassian', 'btn green-btn'), el('small', '', 'Sign in to Atlassian once and press Accept. Nothing to copy or paste.')); top.push(d); }
  if (setup) { const d = el('details', 'app'), ol = el('ol'); d.append(el('summary', '', 'Owner: switch on one-click login'));
    for (const [t, u, n, r] of [['Jira: open ', 'https://developer.atlassian.com/console/myapps/', 'Atlassian developer console', ', Create, OAuth 2.0 integration. Permissions: Jira API with read:jira-work and read:jira-user. Authorization: the callback below. Distribution: Sharing.'], ['Bitbucket: open ', 'https://bitbucket.org/account/workspaces/', 'your workspaces', ', Settings, OAuth consumers, Add consumer. Use the same callback. Tick read for Account, Repositories, Pull requests and Pipelines.'], ['In ', 'https://vercel.com/dashboard', 'Vercel', ' add ATLASSIAN_CLIENT_ID, ATLASSIAN_CLIENT_SECRET, BITBUCKET_CLIENT_ID and BITBUCKET_CLIENT_SECRET, then redeploy.']]) { const li = ol.appendChild(el('li', '', t)), k = link(n, u, ''); k.target = '_blank'; k.rel = 'noopener noreferrer'; li.append(k, r); }
    d.append(ol, el('small', '', 'Callback: ' + setup)); top.push(d); }
  list.replaceChildren(...top, ...APPS.map(a => {
    const c = have.find(x => x.kind === a.id), on = c && !c.broken, d = el('div', 'app'), line = d.appendChild(el('div', 'line')), t = line.appendChild(el('span')); t.append(el('b', '', a.name), el('small', '', a.what));
    if (c) t.append(el('small', c.broken ? 'off' : 'on', c.broken ? 'Access ended. Connect it again.' : 'Connected: ' + c.label)); t.append(el('small', '', 'Ask: ' + a.ask));
    if (a.id === 'whatsapp') { if (on) { line.append(remove(a)); d.append(people(c)); } else d.append(numberForm()); const p = d.appendChild(el('div', 'pp')); if (on) { const k = link('Test it', `https://wa.me/${c.me}?text=${encodeURIComponent('JaskAi is connected 👍')}`); k.target = '_blank'; k.rel = 'noopener noreferrer'; p.append(k); } p.append(button('Read an exported chat', () => $('waFile').click())); d.append(el('small', '', 'JaskAi writes the message and opens the right chat. You press send: WhatsApp does not let an assistant app read or send personal chats by itself.')); }
    else if (on) { line.append(remove(a)); if (c.choices) d.append(chooser(a, c)); }
    else if (a.id === 'calendar') { if (google) line.append(link('Connect', '/api/google?add=calendar')); else t.append(el('small', 'off', 'Google sign-in is not set up in this app.')); }
    else if (click.includes(a.id)) { if (!off) line.append(link('Connect', '/api/atlassian?only=' + a.id)); }
    else { line.append(button(shown === a.id ? 'Close' : 'Connect', () => { shown = shown === a.id ? '' : a.id; draw(); list.querySelector('form input')?.focus({ preventScroll: true }); })); if (shown === a.id) d.append(form(a)); }
    return d;
  }));
}
async function openApps(note = '', good = false) {
  closeMenu(); if (cfg?.user?.guest) return hooks.onTrial('Sign in to use Connectors.'); if (!allowed('connect')) return say('Connectors are locked for your account. The app owner can switch them on.', 1);
  tell(note, good); draw(); if (!box.open) box.showModal(); try { await call({ do: 'list' }); draw(); } catch (e) { tell(e.message); }
}
$('openApps').onclick = () => openApps(); $('appsX').onclick = () => box.close(); box.addEventListener('close', () => { shown = ''; list.replaceChildren(); }); // typed keys do not stay in the page
box.addEventListener('click', e => { if (e.target === box) box.close(); });
// WhatsApp: open a chat there, More, Export chat, Without media. The text file is read once and not stored.
$('waFile').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { if (f.size > 20e6) throw Error('That file is too large.'); const t = await f.text(); if (!/^\W*\[?\d{1,4}[\/.-]\d{1,2}[\/.-]\d{2,4},?\s/m.test(t)) throw Error('That is not a WhatsApp export. In the chat: More, Export chat, Without media, then pick the .txt file.'); box.close(); shareChat(f.name.replace(/\.txt$/i, '').replace(/^WhatsApp Chat (with|-) /i, '').slice(0, 60), t.slice(-60_000)); } catch (x) { tell(x.message); } };
// Back from Google
const SAY = { calendar: ['Google Calendar is connected. Try asking: "What is on my calendar tomorrow?"', true], cancelled: ['Google Calendar was not connected.'], scope: ['Google did not give calendar access. Tick the calendar box on the Google page and try again.'], no: ['Sign in first, then connect.'],
  atlassian: ['Jira and Bitbucket are connected. Try asking: "What are my open tickets?"', true], jira: ['Jira is connected. Try asking: "What are my open tickets?"', true], bitbucket: ['Bitbucket is connected. Try asking: "Any open pull requests in my repo?"', true], again: ['That login page was too old. Press Connect again.'], setup: ['One-click login is not set up in this app yet.'], atcancelled: ['Nothing was connected.'], atfailed: ['Atlassian did not finish the login. Your company may need to approve the app, or press Connect again.'] };
const back = new URLSearchParams(location.search).get('connect'); if (Object.hasOwn(SAY, back || '')) { history.replaceState(null, '', '/'); let n = 0; const t = setInterval(() => { if (cfg?.user || ++n > 60) { clearInterval(t); if (cfg?.user) openApps(...SAY[back]); } }, 200); }
