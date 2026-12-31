// What JaskAi remembers about the person: see it, change it, add to it, save it, delete it, or switch it off. A project has notes of its own.
import { $, el, post, opt, save, hooks, saveFile } from './app.js';
const box = $('mem'), call = async b => (await post('auth', { do: 'memory', ...b })).json(), tell = t => { $('memErr').textContent = t; }; let last = null, proj = '', edit = '';
const run = async b => { tell(''); try { draw(await call(b)); return true; } catch (e) { tell(e.message); } };
const FROM = { you: 'you wrote it', chat: 'learned from a chat' }, day = t => t ? new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
function row(x) {
  const li = el('li'); if (edit === x.id) { const f = li.appendChild(el('form', 'medit')), i = f.appendChild(el('input')); i.value = x.t; i.maxLength = 200; i.setAttribute('aria-label', 'Change this'); f.append(el('button', 'btn', 'Save')); f.onsubmit = async e => { e.preventDefault(); if (i.value.trim() && await run({ edit: x.id, text: i.value })) { edit = ''; draw(last); } }; setTimeout(() => i.focus({ preventScroll: true })); return li; }
  const t = li.appendChild(el('span', '', x.t)), b = (n, f) => { const k = el('button', 'link', n); k.type = 'button'; k.setAttribute('aria-label', `${n}: ${x.t}`); k.onclick = f; li.append(k); }; t.append(el('small', '', [FROM[x.by], day(x.at)].filter(Boolean).join(', '))); b('Change', () => { edit = x.id; draw(last); }); b('Forget', () => run({ remove: x.id })); return li;
}
function draw(d) {
  last = d; const names = [...new Set([...(d.projects || []), ...(proj ? [proj] : [])])], items = d.items.filter(x => (x.p || '') === proj), s = $('memProj'); $('memOn').checked = d.on; s.replaceChildren(...[['', 'All chats'], ...names.map(n => [n, n]), ['+', 'New project…']].map(([v, t]) => { const o = el('option', '', t); o.value = v; return o; })); s.value = proj;
  $('memUse').hidden = !proj; $('memUse').textContent = opt.proj === proj ? 'Stop using this project' : 'Use this project in my chats'; $('memSave').hidden = !d.items.length; $('memClear').hidden = !items.length; $('memClear').textContent = CLEAR(); $('memText').placeholder = proj ? 'A note for this project…' : 'Remember that…';
  $('memList').replaceChildren(...[...items].reverse().map(row)); if (!items.length) $('memList').append(el('li', 'dim', proj ? 'No notes yet. Add facts, rules or decisions of this project below.' : d.on ? 'Nothing yet. Tell JaskAi about yourself and it learns.' : 'Learning is off.'));
}
const CLEAR = () => proj ? 'Delete this project' : 'Forget everything', use = v => { opt.proj = v; save(); hooks.paintMode?.(); };
export async function openMemory(project) { proj = project === true ? opt.proj || '' : ''; edit = ''; $('memNew').hidden = !(project === true && !proj); $('memList').replaceChildren(); tell(''); if (!box.open) box.showModal(); await run({}); }
$('memX').onclick = () => box.close(); box.addEventListener('click', e => { if (e.target === box) box.close(); }); $('memOn').onchange = e => run({ on: e.target.checked });
$('memProj').onchange = e => { const v = e.target.value; edit = ''; $('memNew').hidden = v !== '+'; if (v === '+') { proj = ''; draw(last); $('memProj').value = '+'; $('memName').focus(); } else { proj = v; draw(last); } };
$('memNew').onsubmit = e => { e.preventDefault(); const n = $('memName').value.replace(/\s+/g, ' ').trim(); if (!n) return; proj = n; $('memName').value = ''; $('memNew').hidden = true; use(n); draw(last || { on: true, items: [] }); $('memText').focus(); };
$('memUse').onclick = () => { use(opt.proj === proj ? '' : proj); draw(last); };
$('memForm').onsubmit = async e => { e.preventDefault(); if ($('memText').value.trim() && await run({ add: $('memText').value, project: proj || undefined })) $('memText').value = ''; };
$('memSave').onclick = () => saveFile(JSON.stringify({ saved: new Date().toISOString(), memory: last.items.map(x => ({ text: x.t, project: x.p || null, from: FROM[x.by] || null, date: x.at ? new Date(x.at).toISOString().slice(0, 10) : null })) }, null, 2), 'application/json', 'jaskai-memory.json');
$('memClear').onclick = async e => { const b = e.target; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again to confirm'; setTimeout(() => { delete b.dataset.sure; b.textContent = CLEAR(); }, 3000); return; } delete b.dataset.sure; if (proj) { const p = proj; if (await run({ drop: p })) { if (opt.proj === p) use(''); proj = ''; draw(last); } } else await run({ clear: true }); };
