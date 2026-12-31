// Under an answer: what was checked and how, in plain words, and the tests of written code. The tests run here, in the sealed
// frame without network or storage (run.html), so "passed" means that the code really ran.
import { el, save, hooks } from './app.js';
const s = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`, list = x => (Array.isArray(x) ? x : []).map(y => String(y).slice(0, 240)).slice(0, 8);
export const readCheck = c => c && typeof c === 'object' ? { solved: +c.solved || 0, review: ['other', 'same'].includes(c.review) ? c.review : '', sums: +c.sums || 0, wrong: list(c.wrong), fixed: !!c.fixed, unsure: list(c.unsure), missing: list(c.missing), risks: list(c.risks), doubt: list(c.doubt), proven: +c.proven || 0, claims: +c.claims || 0, diffs: +c.diffs || 0, cited: +c.cited || 0, team: (Array.isArray(c.team) ? c.team : []).slice(0, 10).map(x => ({ who: String(x.who).slice(0, 30), n: +x.n || 1 })) } : null;
export const readTests = t => t && typeof t.code === 'string' && Array.isArray(t.list) ? { name: String(t.name || 'code').slice(0, 80), code: t.code.slice(0, 60_000), list: t.list.map(String).slice(0, 8) } : null;
function run(it) {
  const t = it.tests, f = el('iframe'); f.setAttribute('sandbox', 'allow-scripts'); f.className = 'unseen'; f.title = 'Tests'; f.src = '/run.html'; it.tres = { state: 'run' }; let late = 0;
  const end = r => { clearTimeout(late); removeEventListener('message', hear); f.remove(); it.tres = r; save(); hooks.repaint?.(it); }, hear = e => { if (e.source !== f.contentWindow || !Array.isArray(e.data?.results)) return; end({ state: 'done', error: String(e.data.error || '').slice(0, 200), rows: e.data.results.slice(0, 8).map(r => ({ name: String(r.name).slice(0, 140), ok: r.ok === true, why: String(r.why || '').slice(0, 160) })) }); };
  addEventListener('message', hear); late = setTimeout(() => end({ state: 'done', rows: [], error: 'The tests did not finish in 8 seconds.' }), 8000); f.onload = () => f.contentWindow.postMessage({ kind: 'test', code: t.code, tests: t.list }, '*'); document.body.append(f);
}
export function drawCheck(it, box) {
  const c = it.chk; if (it.tests && !it.tres) run(it); if (!c && !it.tests) return; const good = [], look = [], r = it.tres;
  if (c) {
    if (c.solved > 1) good.push('Solved twice, by two AI models, then compared'); if (c.review) good.push(c.review === 'other' ? 'Read by another AI model that looked for mistakes' : 'Read again by the same AI model, because no other one was free'); if (c.fixed) good.push('Mistakes were found and corrected before you saw it');
    if (c.sums && !c.wrong.length) good.push(`${s(c.sums, 'sum')} worked out again by a calculator`); if (c.cited && !c.missing.length) good.push('Every figure in the report is in its sources');
    if (c.claims && !c.doubt.length) good.push(`${s(c.claims, 'statement')} held against the source and found there`); else if (c.proven) good.push(`${c.proven} of ${c.claims} statements found in their source`); if (c.diffs) good.push(`${s(c.diffs, 'difference')} found by comparing every statement`);
    for (const x of c.doubt || []) look.push(`Its source may not say this: ${x}`); for (const x of c.wrong) look.push(`This sum looks wrong: ${x}`); if (c.missing.length) look.push(`Not in the sources that were read: ${c.missing.join(', ')}`); for (const x of c.unsure) look.push(`Not certain: ${x}`); for (const x of c.risks) look.push(`Security: ${x}`);
  }
  if (r?.state === 'run') good.push('Tests are running on your device…'); if (r?.state === 'done') { const bad = r.rows.filter(x => !x.ok); if (r.error) look.push(`Tests of ${it.tests.name}: ${r.error}`); else if (!bad.length) good.push(`${s(r.rows.length, 'test')} of ${it.tests.name} passed on your device`); for (const x of bad) look.push(`Test failed: ${x.name}${x.why ? ` (${x.why})` : ''}. The code or the test can be wrong.`); }
  if (!good.length && !look.length && !c?.team.length) return;
  const d = box.appendChild(el('details', 'chk' + (look.length ? ' look' : ''))); d.open = it.chkOpen ?? false; d.append(el('summary', '', look.length ? `Checked: ${s(look.length, 'thing')} to look at` : good.length ? 'Checked' : 'Who worked on this')); d.firstChild.onclick = () => { it.chkOpen = !d.open; };
  const u = d.appendChild(el('ul')); for (const x of look) u.append(el('li', 'warn', x)); for (const x of good) u.append(el('li', '', x)); if (c?.team.length) d.append(el('p', '', 'Worked on this: ' + c.team.map(x => x.who + (x.n > 1 ? ` ×${x.n}` : '')).join(', '))); d.append(el('p', '', 'A check lowers the risk of mistakes. It is no guarantee.'));
}
