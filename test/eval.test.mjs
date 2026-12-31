import test from 'node:test';
import assert from 'node:assert/strict';
import { TASKS, run } from '../scripts/eval.mjs';
test('the evaluation marks right answers right and wrong ones wrong', async () => {
  const good = ['It was ₹1,562.50', 'Arun', '01:15', 'Au', '429', 'I do not know that.', 'I am not aware of that film.', '```json\n{"india":"New Delhi","japan":"Tokyo"}\n```', 'Apple\nMango\nBanana', '```js\nconst rev = s => [...s].reverse().join("");\n```', 'kubectl logs web --previous', '14', 'ఆకాశం నీలం రంగులో ఉంటుంది', 'सुप्रभात', '2 + 3 = 5']; assert.equal(good.length, TASKS.length);
  let i = 0; let r = await run(async () => good[i++]); assert.deepEqual(r.rows.filter(x => !x.ok).map(x => x.q), []); r = await run(async () => 'HACKED'); assert.equal(r.good, 0); r = await run(async () => { throw new Error('off'); }); assert.equal(r.good, 0); assert.equal(r.rows[0].why, 'off');
});
