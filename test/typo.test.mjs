import test from 'node:test';
import assert from 'node:assert/strict';
import { understood as u } from '../lib/typo.mjs';
import { wantsLive, plainPlan } from '../lib/live.mjs';
import { plainNow } from '../lib/now.mjs';
import { wantsPicture } from '../lib/pictures.mjs';
test('misspelt questions still reach the right lookup', () => {
  for (const q of ['wether in chenai today', 'temprature in hydrabad now', 'wheather in Chennai']) assert.ok(wantsLive(u(q)), q);
  assert.equal(plainPlan(u('wether in chenai')).weather.place, 'chennai'); assert.equal(plainPlan(u('where is trian 12077 now')).train.number, '12077');
  for (const q of ['gold prise today', 'latst news', 'todays specail', 'whats todays specal', 'cheif ministr of tamil nadu', 'petorl price']) assert.ok(plainNow(u(q)), q + ' -> ' + u(q));
  for (const q of ['generte an imge of a cat', 'shw me a pictur of a peacock', 'drw a cat', 'give me india mapp']) assert.ok(wantsPicture(u(q)), q + ' -> ' + u(q));
});
test('correct words, code, links and names are left alone', () => {
  for (const q of ['What does the brain do?', 'drain the kubernetes node', 'the scope of a variable', 'Explain rain and grain', 'https://github.com/wether/chenai', 'const wether = 1;', 'print states of the pod', 'mail me at trian@example.com', 'How does DNS work?', 'Explain a StatefulSet and a DaemonSet', 'Use kubectl to delete a pod', 'What is Helm?', 'priya and ravi went to goa']) assert.equal(u(q), q);
  assert.equal(u(undefined), undefined);
});
