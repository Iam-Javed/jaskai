// JaskAi's own API tokens: make one, copy it once, remove it. And the page that says which services receive what.
import { $, el, post, allowed } from './app.js';
const box = $('keys'), call = async b => (await post('auth', { do: 'keys', ...b })).json(), tell = t => { $('keysErr').textContent = t; }, day = d => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
function draw(d) {
  if (d.token) { $('keyNew').hidden = false; $('keyText').textContent = d.token; $('keyCopy').textContent = 'Copy token'; }
  $('keyList').replaceChildren(...d.keys.map(k => { const row = el('div', 'app'), line = row.appendChild(el('div', 'line')), t = line.appendChild(el('span')), x = line.appendChild(el('button', 'btn danger', 'Remove')); x.type = 'button'; t.append(el('b', '', k.name), el('small', '', `Ends in ${k.end}, made ${day(k.at)}, ${k.used ? 'last used ' + day(k.used) : 'not used yet'}`));
    x.onclick = async () => { if (!x.dataset.sure) { x.dataset.sure = 1; x.textContent = 'Tap again'; setTimeout(() => { delete x.dataset.sure; x.textContent = 'Remove'; }, 3000); return; } x.disabled = true; try { draw(await call({ remove: k.id })); } catch (e) { tell(e.message); x.disabled = false; } }; return row; })); if (!d.keys.length) $('keyList').append(el('p', 'fine', 'No tokens yet.'));
}
export async function openKeys() { tell(''); const may = allowed('api'); $('keyForm').hidden = !may; $('keyLock').hidden = may; if (!may) { $('keyNew').hidden = true; $('keyList').replaceChildren(); return box.showModal(); } $('keyNew').hidden = true; $('keyText').textContent = ''; $('keyList').replaceChildren(); box.showModal(); try { draw(await call({})); } catch (e) { tell(e.message); } }
$('keyForm').onsubmit = async e => { e.preventDefault(); tell(''); try { draw(await call({ make: $('keyName').value })); $('keyName').value = ''; } catch (x) { tell(x.message); } };
$('keyCopy').onclick = async () => { try { await navigator.clipboard.writeText($('keyText').textContent); $('keyCopy').textContent = 'Copied'; } catch { $('keyCopy').textContent = 'Select it and copy'; } };
$('keyHow').textContent = `curl ${location.origin}/v1/chat/completions \\\n  -H "Authorization: Bearer $JASKAI_TOKEN" \\\n  -H "Content-Type: application/json" \\\n  -d '{"model":"jask-swift-4","stream":true,\n  "messages":[{"role":"user","content":"Hello"}]}'\n\njask-swift-4: the quickest\njask-prime-4: better for hard questions`;
$('keysX').onclick = () => box.close(); box.addEventListener('close', () => { $('keyText').textContent = ''; $('keyNew').hidden = true; });
for (const i of ['dataSign', 'dataAbout', 'dataSet']) $(i).onclick = () => $('data').showModal(); $('dataX').onclick = () => $('data').close();
for (const d of [box, $('data')]) d.addEventListener('click', e => { if (e.target === d) d.close(); });
