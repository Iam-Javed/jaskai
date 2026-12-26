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
  { id: 'whatsapp', name: 'WhatsApp', what: 'Writes messages ready to send, and reads a chat you export', ask: '"WhatsApp Amma that I will reach by 8"' },
];
const list = $('appsList'), box = $('apps'); let have = [], google = false, shown = '';
const call = async b => { const r = await (await post('connect', b)).json(); have = r.apps; google = r.google; };
const tell = (t, good) => { $('appsErr').textContent = t; $('appsErr').className = good ? 'good' : 'bad'; };
const button = (t, f, c = 'btn') => { const b = el('button', c, t); b.type = 'button'; b.onclick = () => f(b); return b; };
function form(a) {
  const f = el('form'), ol = el('ol'), go = el('button', 'btn green-btn', 'Connect ' + a.name), inputs = {};
  for (const [pre, url, name, ...rest] of a.steps) { const li = el('li', '', pre); if (url) { const k = el('a', '', name); k.href = url; k.target = '_blank'; k.rel = 'noopener noreferrer'; li.append(k); } else li.append(el('b', '', name)); rest.forEach((x, i) => li.append(i % 2 ? el('b', '', x) : x)); ol.append(li); }
  f.append(ol); for (const [k, label, hint, kind] of a.fields) { const l = el('label', '', label), i = inputs[k] = el('input'); i.placeholder = hint; i.required = true; i.maxLength = k === 'token' ? 1000 : 200; i.type = k === 'token' ? 'password' : k === 'email' ? 'email' : 'text'; i.autocomplete = k === 'token' ? 'off' : kind === 'email' ? 'email' : 'off'; i.autocapitalize = 'none'; i.spellcheck = false; if (k === 'email') i.value = cfg?.user?.email || ''; l.append(i); f.append(l); }
  f.append(go); f.onsubmit = async e => { e.preventDefault(); go.disabled = true; go.textContent = 'Checking…'; tell(''); try { await call({ do: 'link', app: a.id, ...Object.fromEntries(Object.entries(inputs).map(([k, i]) => [k, i.value])) }); shown = ''; draw(); tell(a.name + ' is connected. Try asking: ' + a.ask, true); } catch (x) { tell(x.message); go.disabled = false; go.textContent = 'Connect ' + a.name; } box.scrollTop = 0; }; return f;
}
function draw() {
  list.replaceChildren(...APPS.map(a => {
    const c = have.find(x => x.kind === a.id), d = el('div', 'app'), line = d.appendChild(el('div', 'line')), t = line.appendChild(el('span')); t.append(el('b', '', a.name), el('small', '', a.what));
    if (c) t.append(el('small', c.broken ? 'off' : 'on', c.broken ? 'Access ended. Connect it again.' : 'Connected: ' + c.label)); t.append(el('small', '', 'Ask: ' + a.ask));
    if (a.id === 'whatsapp') { t.append(el('small', 'on', 'Ready, nothing to connect')); line.append(button('Read a chat', () => $('waFile').click())); if (shown === 'whatsapp') d.append(el('p')); }
    else if (c && !c.broken) line.append(button('Remove', async b => { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again'; setTimeout(() => { delete b.dataset.sure; b.textContent = 'Remove'; }, 3000); return; } b.disabled = true; try { await call({ do: 'drop', app: a.id }); draw(); tell(a.name + ' was removed.', true); } catch (e) { tell(e.message); b.disabled = false; } }, 'btn danger'));
    else if (a.id === 'calendar') { const k = el('a', 'btn', 'Connect'); k.href = '/api/google?add=calendar'; if (google) line.append(k); else t.append(el('small', 'off', 'Google sign-in is not set up in this app.')); }
    else { line.append(button(shown === a.id ? 'Close' : 'Connect', () => { shown = shown === a.id ? '' : a.id; draw(); d.isConnected || list.querySelector('form input')?.focus({ preventScroll: true }); })); if (shown === a.id) d.append(form(a)); }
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
const SAY = { calendar: ['Google Calendar is connected. Try asking: "What is on my calendar tomorrow?"', true], cancelled: ['Google Calendar was not connected.'], scope: ['Google did not give calendar access. Tick the calendar box on the Google page and try again.'], no: ['Sign in first, then connect Google Calendar.'] };
const back = new URLSearchParams(location.search).get('connect'); if (Object.hasOwn(SAY, back || '')) { history.replaceState(null, '', '/'); let n = 0; const t = setInterval(() => { if (cfg?.user || ++n > 60) { clearInterval(t); if (cfg?.user) openApps(...SAY[back]); } }, 200); }
