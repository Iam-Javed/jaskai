import test from 'node:test';
import assert from 'node:assert/strict';
import { wantsNow, plainNow, phrase, readNow } from '../lib/now.mjs';
import { festivalsToday } from '../public/festivals.js';
test('questions that change with time are noticed, technical ones are left alone', () => {
  for (const q of ["What's today's special?", 'what is special today', 'Which festival is today?', 'is there any holiday today']) assert.equal(plainNow(q)?.day, true, q);
  for (const q of ['latest news', 'who is the chief minister of Tamil Nadu', 'gold price in Chennai', 'India vs Australia score', 'latest version of Terraform', 'price of iPhone 18', 'CEO of Google']) assert.ok(plainNow(q)?.search, q);
  for (const q of ['today match details', 'आज की खबर', 'What happened yesterday in Hyderabad?', 'one dollar in rupees']) { assert.equal(wantsNow(q), true, q); }
  for (const q of ['What is DNS?', 'How does a StatefulSet work?', 'explain git rebase', 'What is the time now?', "what's today's date", 'What is the current context in kubectl', 'write a python function to match strings']) assert.equal(wantsNow(q), false, q);
  assert.equal(wantsNow('and in Mumbai?', 'gold price in Chennai'), true); assert.equal(plainNow('and in Mumbai?'), null);
  assert.match(phrase('Can you tell me the gold price today?'), /^gold price today India /); assert.doesNotMatch(phrase('gold price in Chennai'), /India/);
});
test('the plan from the model is checked', () => {
  assert.deepEqual(readNow('{"rate":{"from":"usd","to":"INR"},"day":false,"search":"null"}'), { day: false, rate: { from: 'USD', to: 'INR' }, search: null });
  assert.equal(readNow('nothing'), null); assert.equal(readNow('{"search":"' + 'x'.repeat(400) + '"}').search.length, 200); assert.equal(readNow('{"rate":{"from":"https://x","to":"INR"}}').rate, null);
});
test('festivals on their main day only', () => {
  assert.deepEqual(festivalsToday(Date.parse('2026-12-25T06:00:00Z')), ['Christmas']); assert.deepEqual(festivalsToday(Date.parse('2026-12-24T06:00:00Z')), []);
  assert.deepEqual(festivalsToday(Date.parse('2027-01-25T19:00:00Z')), ['Republic Day'], 'India is ahead of UTC');
});
