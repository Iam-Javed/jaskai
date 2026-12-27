// What JaskAi remembers about the person: see it, add to it, delete it, or switch it off.
import { $, el, post } from './app.js';
const box = $('mem'), call = async b => (await post('auth', { do: 'memory', ...b })).json(), tell = t => { $('memErr').textContent = t; };
const run = async b => { tell(''); try { draw(await call(b)); return true; } catch (e) { tell(e.message); } };
function draw(d) { $('memOn').checked = d.on; $('memClear').hidden = !d.items.length; $('memList').replaceChildren(...[...d.items].reverse().map(x => { const li = el('li'), b = el('button', 'link', 'Forget'); b.type = 'button'; b.setAttribute('aria-label', 'Forget: ' + x.t); b.onclick = () => run({ remove: x.id }); li.append(el('span', '', x.t), b); return li; })); if (!d.items.length) $('memList').append(el('li', 'dim', d.on ? 'Nothing yet. Tell JaskAi about yourself and it learns.' : 'Learning is off.')); }
export async function openMemory() { $('memList').replaceChildren(); tell(''); if (!box.open) box.showModal(); await run({}); }
$('memX').onclick = () => box.close(); box.addEventListener('click', e => { if (e.target === box) box.close(); }); $('memOn').onchange = e => run({ on: e.target.checked });
$('memForm').onsubmit = async e => { e.preventDefault(); if ($('memText').value.trim() && await run({ add: $('memText').value })) $('memText').value = ''; };
$('memClear').onclick = async e => { const b = e.target; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again to forget everything'; setTimeout(() => { delete b.dataset.sure; b.textContent = 'Forget everything'; }, 3000); return; } delete b.dataset.sure; b.textContent = 'Forget everything'; await run({ clear: true }); };
