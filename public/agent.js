// The + menu: Agent mode, the person's own documents, and recordings.
import { $, el, cfg, opt, save, post, api, allowed, hooks, say, askWith } from './app.js';
import { closeMenu } from './side.js';
import { openMemory } from './memory.js';
const menu = $('plus'), up = $('up'), box = $('docs'), list = $('docList'), tell = (t, good) => { $('docErr').textContent = t; $('docErr').className = good ? 'good' : 'bad'; };
const WHY = 'Agent and documents are locked for your account. The app owner can switch them on.';
const may = () => { if (cfg?.user?.guest || cfg && !cfg.accounts) { hooks.onTrial?.('Sign in to use Agent mode and documents.'); return false; } if (!allowed('agent')) { say(WHY, 1); return false; } return true; };

/* ---------- the menu ---------- */
const show = v => { menu.hidden = !v; up.setAttribute('aria-expanded', v); if (v) { for (const [id, p] of [['pAgent', 'agent'], ['pDoc', 'agent'], ['pDocs', 'agent'], ['pRec', 'upload']]) $(id).classList.toggle('locked', !allowed(p)); $('pRec').hidden = !cfg?.transcribe; $('pAgent').setAttribute('aria-checked', !!opt.agent); $('pTeam').setAttribute('aria-checked', !!opt.team); $('pTeam').classList.toggle('locked', !allowed('agent')); for (const b of $('think').querySelectorAll('button')) b.setAttribute('aria-checked', b.dataset.v === level()); $('pRes').setAttribute('aria-checked', !!opt.research); } };
up.onclick = e => { e.stopPropagation(); show(menu.hidden); if (!menu.hidden) menu.querySelector('button').focus({ preventScroll: true, focusVisible: false }); };
addEventListener('pointerdown', e => { if (!menu.hidden && !e.target.closest('#plus,#up')) show(false); }); addEventListener('keydown', e => { if (e.key === 'Escape' && !menu.hidden) { show(false); up.focus(); } });
const level = () => opt.deep ? 'deep' : opt.level === 'quick' ? 'quick' : 'mid';
const mode = v => { opt.agent = v; if (v) opt.deep = opt.research = opt.team = false; save(); paintMode(); }, paintMode = () => { const on = !!opt.agent && allowed('agent') && !cfg?.user?.guest; $('agentOn').hidden = !on; $('deepOn').hidden = !opt.deep || !!cfg?.user?.guest; $('resOn').hidden = !opt.research || !!cfg?.user?.guest; $('teamOn').hidden = !opt.team || !allowed('agent') || !!cfg?.user?.guest; $('quickOn').hidden = opt.level !== 'quick' || !!opt.deep; $('projOn').hidden = !opt.proj || !!cfg?.user?.guest; $('projOn').querySelector('span').textContent = opt.proj || ''; if (opt.mode === 'ask') $('text').placeholder = on || opt.team && !cfg?.user?.guest ? 'Give me a goal' : opt.research && !cfg?.user?.guest ? 'What should I research?' : 'Ask anything'; };
$('pAgent').onclick = () => { show(false); if (may()) { mode(!opt.agent); $('text').focus({ preventScroll: true }); } }; $('agentOn').onclick = () => mode(false);
const deep = v => { opt.deep = v; if (v) opt.agent = opt.research = opt.team = false; save(); paintMode(); }; for (const b of $('think').querySelectorAll('button')) b.onclick = () => { show(false); const v = b.dataset.v; if (v === 'deep' && cfg?.user?.guest) return hooks.onTrial?.('Sign in to use Deep thinking.'); opt.level = v === 'quick' ? 'quick' : ''; deep(v === 'deep'); $('text').focus({ preventScroll: true }); }; $('quickOn').onclick = () => { opt.level = ''; save(); paintMode(); };
const crew = v => { opt.team = v; if (v) opt.agent = opt.research = opt.deep = false; save(); paintMode(); }; $('pTeam').onclick = () => { show(false); if (may()) { crew(!opt.team); $('text').focus({ preventScroll: true }); } }; $('teamOn').onclick = () => crew(false); $('projOn').onclick = () => { opt.proj = ''; save(); paintMode(); }; $('pProj').onclick = () => { show(false); if (cfg?.user?.guest) return hooks.onTrial?.('Sign in to use projects.'); openMemory(true); }; hooks.paintMode = paintMode; $('deepOn').onclick = () => deep(false);
const study = v => { opt.research = v; if (v) opt.agent = opt.deep = opt.team = false; save(); paintMode(); }; $('pRes').onclick = () => { show(false); if (cfg?.user?.guest) return hooks.onTrial?.('Sign in to use Deep research.'); study(!opt.research); $('text').focus({ preventScroll: true }); }; $('resOn').onclick = () => study(false); hooks.closePlus = () => show(false);
$('pRec').onclick = () => { show(false); if (allowed('upload')) $('file').click(); else if (cfg?.user?.guest) hooks.onTrial('Sign in to use Recordings.'); else say('Recordings are locked for your account. The app owner can switch them on.', 1); };
$('pDoc').onclick = () => { show(false); if (may()) $('docFile').click(); }; $('pDocs').onclick = () => { show(false); if (may()) openDocs(); };
hooks.onMode = paintMode; new MutationObserver(paintMode).observe(document.body, { attributes: true, attributeFilter: ['data-mode'] }); paintMode();

/* ---------- documents ---------- */
let docs = [], busy = false, first = '';
const call = async b => { const r = await (await post('connect', b)).json(); docs = r.docs; return r; };
function draw() {
  list.replaceChildren(...docs.map(d => { const row = el('div', 'app'), line = row.appendChild(el('div', 'line')), t = line.appendChild(el('span')), x = el('button', 'btn danger', 'Remove'); x.type = 'button'; t.append(el('b', '', d.name), el('small', d.done < d.n ? 'off' : 'on', d.done < d.n ? busy ? `Reading ${Math.round(d.done / d.n * 100)}%` : 'Not finished' : 'Ready'));
    x.onclick = async () => { if (!x.dataset.sure) { x.dataset.sure = 1; x.textContent = 'Tap again'; setTimeout(() => { delete x.dataset.sure; x.textContent = 'Remove'; }, 3000); return; } x.disabled = true; try { await call({ do: 'undoc', id: d.id }); draw(); } catch (e) { tell(e.message); x.disabled = false; } };
    if (docs.length > 1) { const c = el('button', 'btn', first === d.id ? 'Chosen' : first ? 'Compare with this' : 'Compare'); c.type = 'button'; c.setAttribute('aria-pressed', first === d.id); c.onclick = () => { if (first === d.id) { first = ''; tell(''); return draw(); } if (!first) { first = d.id; tell(`Now choose what to compare ${d.name} with.`, true); return draw(); } const a = docs.find(x => x.id === first); first = ''; box.close(); if (a) askWith(`Compare “${a.name}” with “${d.name}”. What is different, and what matters?`, { cmp: [a.id, d.id] }); }; line.append(c); }
    if (d.done < d.n && !busy) { const go = el('button', 'btn', 'Continue'); go.type = 'button'; go.onclick = () => learn(d.id, d.name); line.append(go); } line.append(x); return row; }));
  if (!docs.length) list.append(el('p', 'fine', 'No documents yet.'));
}
async function openDocs() { closeMenu(); first = ''; tell(''); draw(); if (!box.open) box.showModal(); try { await call({ do: 'docs' }); draw(); } catch (e) { tell(e.message); } }
async function learn(id, name) { // the server reads a few pieces at a time
  if (busy) return; busy = true; try { for (let p = { n: 1, done: 0 }, i = 0; p.done < p.n && i < 40; i++) { p = (await call({ do: 'index', id })).progress; const t = `Reading ${name}: ${Math.round(p.done / p.n * 100)}%`; if (box.open) { tell(t, true); draw(); } else say(t); } const t = `${name} is ready. Ask me anything about it.`; if (box.open) tell(t, true); say(box.open ? '' : t); } catch (e) { if (box.open) tell(e.message); else say(e.message, 1); } finally { busy = false; if (box.open) draw(); }
}
$('docAdd').onclick = () => $('docFile').click(); $('docX').onclick = () => box.close(); box.addEventListener('click', e => { if (e.target === box) box.close(); });
$('docFile').onchange = async e => {
  const f = e.target.files[0], note = (t, bad) => box.open ? tell(t, !bad) : say(t, bad); e.target.value = ''; if (!f || busy) return;
  try { if (f.size > 4.3e6) throw Error('Files can be up to 4 MB.'); note(`Adding ${f.name}…`); const r = await (await api('connect', { method: 'PUT', headers: { 'content-type': 'application/octet-stream', 'x-name': encodeURIComponent(f.name) }, body: f })).json(); await learn(r.id, f.name); if (r.cut) note(`${f.name} is long, so only the first part was read. Ask me anything about that part.`); } catch (x) { note(x.message, 1); }
};
