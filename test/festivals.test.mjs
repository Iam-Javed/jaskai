import test from 'node:test';
import assert from 'node:assert/strict';
import { byName, festivalOn, FESTIVALS, lastMoving } from '../public/festivals.js';
const on = s => festivalOn(Date.parse(s + (s.includes('T') ? '' : 'T12:00:00+05:30')))?.id ?? null;
test('main days show their own festival', () => {
  for (const [d, id] of Object.entries({ '2026-12-25': 'christmas', '2026-12-31': 'newyear', '2027-01-01': 'newyear', '2027-01-14': 'sankranti', '2027-01-26': 'republic', '2027-02-09': 'ramzan', '2027-03-01': 'ramzan', '2027-03-08': 'ramzan', '2027-03-10': 'eid', '2027-03-22': 'holi', '2027-04-07': 'ugadi', '2027-04-14': 'vishu', '2027-05-17': 'bakrid', '2027-08-15': 'independence', '2027-08-17': 'rakhi', '2027-08-25': 'janmashtami', '2027-09-04': 'ganesh', '2027-09-12': 'onam', '2027-09-30': 'navratri', '2027-10-09': 'dussehra', '2027-10-29': 'diwali', '2027-11-14': 'gurpurab', '2028-10-17': 'diwali' })) assert.equal(on(d), id, d);
});
test('ordinary days have no festival look', () => { for (const d of ['2027-02-02', '2027-06-20', '2027-07-15', '2027-12-05', '2026-12-23', '2026-12-26', '2026-12-28', '2026-12-30', '2027-01-02', '2027-01-25']) assert.equal(on(d), null, d); });
test('it changes at midnight in India', () => { assert.equal(on('2027-01-26T23:59:00+05:30'), 'republic'); assert.equal(on('2027-01-27T00:01:00+05:30'), null); assert.equal(on('2026-12-30T18:31:00Z'), 'newyear'); assert.equal(on('2026-12-25T18:29:00Z'), 'christmas'); assert.equal(on('2026-12-25T18:31:00Z'), null); });
test('every festival gets its main day in every year of the table', () => {
  const seen = new Set(); for (let t = Date.UTC(2027, 0, 1); t < Date.UTC(2037, 0, 1); t += 108e5) { const f = festivalOn(t); if (f) seen.add(new Date(t).getUTCFullYear() + f.id); }
  const miss = []; for (let y = 2027; y < 2037; y++) for (const id of Object.keys(FESTIVALS)) if (!seen.has(y + id)) miss.push(y + id); assert.deepEqual(miss, []);
});
test('the table of dates has at least a year left', () => assert.ok(Date.UTC(2000 + +lastMoving().slice(0, 2), 9, 1) - Date.now() > 365 * 864e5, 'add dates to public/festivals.js'));
test('common names open the right look', () => {
  for (const [n, id] of Object.entries({ ramzan: 'ramzan', Ramadan: 'ramzan', 'eid-ul-fitr': 'eid', Deepavali: 'diwali', pongal: 'sankranti', 'Raksha Bandhan': 'rakhi', dasara: 'dussehra' })) assert.equal(byName(n)?.id, id, n);
  for (const n of ['', null, 'nope', 'constructor', '__proto__']) assert.equal(byName(n), null);
});
test('every festival has a look, a scene and a tune', async () => {
  const { SCENE, flying, standing, FLY, STAND } = await import('../public/scenes.js'), { TUNES } = await import('../public/sound.js'); const { readFileSync } = await import('node:fs'), look = readFileSync(new URL('../public/festive.js', import.meta.url), 'utf8');
  for (const id of Object.keys(FESTIVALS)) { const s = SCENE[id]; assert.ok(s && FLY[s[0]] && STAND[s[2]] && TUNES[id], id); assert.match(look, new RegExp('\\b' + id + ': '), id); for (const u of [flying(s[0]), standing(s[2])]) assert.doesNotMatch(decodeURIComponent(u), /undefined|NaN/, id); }
});
