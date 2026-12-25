import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
process.env.RAILRADAR_API_KEY = 'k';
const L = await import('../lib/links.mjs'), V = await import('../lib/live.mjs');

test('links to private addresses are refused', async () => {
  for (const u of ['http://127.0.0.1/', 'http://169.254.169.254/latest/meta-data', 'http://10.0.0.5', 'http://[::1]/', 'http://[::ffff:127.0.0.1]/', 'http://[fd00::1]/', 'http://0x7f.1/', 'http://2130706433/', 'http://localhost/', 'http://db.internal/', 'ftp://example.com/', 'file:///etc/passwd', 'https://user:pw@example.com/', 'http://example.com:8080/']) assert.throws(() => L.checkUrl(u), undefined, u);
  assert.equal(L.checkUrl('https://example.com/a#b').href, 'https://example.com/a');
  assert.equal(L.isPublic('8.8.8.8'), true); assert.equal(L.isPublic('100.64.1.1'), false); assert.equal(L.isPublic('64:ff9b::a00:1'), false); assert.equal(L.isPublic('2606:4700::1111'), true);
});
test('a public name that points at a private address is refused when connecting', async () => {
  const dns = (await import('node:dns')).default, old = dns.lookup; dns.lookup = (h, o, cb) => cb(null, [{ address: '127.0.0.1', family: 4 }]);
  try { const r = await L.readLink('http://rebind.example.com/', 'q', 5000); assert.equal(r.ok, false); assert.match(r.why, /public internet/); } finally { dns.lookup = old; }
});
test('links are found in text without the punctuation around them', () => {
  assert.deepEqual(L.findLinks('See https://a.com/x, (https://b.com/y_(z)) and "https://c.com/q?a=1".'), ['https://a.com/x', 'https://b.com/y_(z)', 'https://c.com/q?a=1']); assert.deepEqual(L.findLinks('no links'), []);
});
test('code links go to the right place', () => {
  const p = u => { const x = L.plan(new URL(u)); return [x.kind, x.url, x.sub || '']; };
  assert.deepEqual(p('https://github.com/o/r/pull/12/files'), ['diff', 'https://github.com/o/r/pull/12.diff', '']);
  assert.deepEqual(p('https://github.com/o/r/blob/main/a/b.js'), ['file', 'https://raw.githubusercontent.com/o/r/main/a/b.js', '']);
  assert.deepEqual(p('https://github.com/o/r/tree/main/src'), ['repo', 'https://codeload.github.com/o/r/tar.gz/main', 'src']);
  assert.deepEqual(p('https://bitbucket.org/T/repo/pull-requests/383/diff'), ['diff', 'https://api.bitbucket.org/2.0/repositories/T/repo/pullrequests/383/diff', '']);
  assert.deepEqual(p('https://gitlab.com/g/s/r/-/merge_requests/5'), ['diff', 'https://gitlab.com/g/s/r/-/merge_requests/5.diff', '']);
  assert.equal(p('https://example.com/x')[0], 'page');
});
const tar = files => gzipSync(Buffer.concat([...Object.entries(files).flatMap(([n, t]) => { const h = Buffer.alloc(512), d = Buffer.from(t); h.write('top/' + n); h.write(d.length.toString(8).padStart(11, '0'), 124); h.write('0', 156); h.write('ustar', 257); return [h, d, Buffer.alloc((512 - d.length % 512) % 512)]; }), Buffer.alloc(1024)]));
test('pages, diffs, repositories and private links', async () => {
  const old = L.web.get; let n = 0, r; const give = (body, type = 'text/plain', status = 200) => L.web.get = async url => (n++, { status, type, body: Buffer.from(body), cut: false, url });
  try {
    give(`<html><title>Hi &amp; bye</title><nav>menu</nav><main><script>bad()</script><p>${'Real words here. '.repeat(20)}</p></main>`, 'text/html'); r = await L.readLink('https://p.example/1', 'words', 5000); assert.equal(r.title, 'Hi & bye'); assert.match(r.body, /Real words/); assert.doesNotMatch(r.body, /bad\(|menu/);
    n = 0; await L.readLink('https://p.example/1', 'again', 5000); assert.equal(n, 0, 'remembered');
    give('diff --git a/x.js b/x.js\n--- a/x.js\n+++ b/x.js\n+new\n-old\n'); r = await L.readLink('https://github.com/o/r/pull/1', 'review', 5000); assert.match(r.body, /x\.js \(\+1 -1\)/);
    give(tar({ 'README.md': 'The readme', 'src/healer.py': 'def restart(): pass\n'.repeat(400), 'node_modules/z.js': 'junk', 'a.txt': 'z'.repeat(9000) })); r = await L.readLink('https://github.com/o/r', 'how does restart work', 4000); assert.match(r.body, /4 files/); assert.match(r.body, /=== src\/healer\.py/); assert.doesNotMatch(r.body, /=== node_modules/); assert.ok(r.body.length < 4400); assert.equal(r.cut, true);
    give('{"type":"error"}', 'application/json', 403); r = await L.readLink('https://bitbucket.org/T/repo/pull-requests/383/diff', 'review', 5000); assert.equal(r.ok, false); assert.match(r.why, /private/);
  } finally { L.web.get = old; }
});
test('only weather and train questions look for live data', () => {
  for (const q of ['What is the weather in Chennai?', 'will it rain tomorrow', 'Where is 12951 Rajdhani now', 'चेन्नई का मौसम', 'రైలు ఎక్కడ ఉంది']) assert.equal(V.wantsLive(q), true, q);
  for (const q of ['What is DNS?', 'Explain Terraform state', 'constraint in SQL', 'What is brain drain']) assert.equal(V.wantsLive(q), false, q); assert.equal(V.wantsLive('and Hyderabad?', 'weather in Chennai'), true);
  assert.deepEqual(V.readPlan('{"weather":null,"train":{"number":"12951","name":null,"date":null}}', '').train, { number: '12951', name: null, date: null });
  assert.deepEqual(V.readPlan('{"weather":null,"train":null}', 'train a model'), { weather: null, train: null }); assert.equal(V.readPlan('oops', 'weather in Chennai today').weather.place, 'Chennai');
});
test('weather falls back to the second service, trains explain errors', async () => {
  const old = fetch, seen = []; const req = new Request('http://x'); let mode = '';
  const t = ['2026-12-25T10:00', '2026-12-25T11:00'];
  globalThis.fetch = async u => { u = String(u); seen.push(u); const j = (o, s = 200) => new Response(JSON.stringify(o), { status: s });
    if (u.includes('geocoding')) return j({ results: u.includes('Nowhere') ? [] : [{ name: 'Chennai', admin1: 'Tamil Nadu', country: 'India', country_code: 'IN', latitude: 13.08, longitude: 80.27, population: 4e6 }] });
    if (u.includes('api.open-meteo')) return mode === 'down' ? j({}, 502) : j({ current: { time: '2026-12-25T10:30', temperature_2m: 28.2, relative_humidity_2m: 54, apparent_temperature: 29.1, precipitation: 0, weather_code: 3, wind_speed_10m: 14 }, hourly: { time: t, temperature_2m: [28, 28], precipitation_probability: [4, 4], weather_code: [3, 3] }, daily: { time: ['2026-12-25'], weather_code: [3], temperature_2m_max: [29.2], temperature_2m_min: [25], precipitation_sum: [0], precipitation_probability_max: [4], sunrise: ['2026-12-25T06:28'], sunset: ['2026-12-25T17:49'] } });
    if (u.includes('met.no')) return j({ properties: { timeseries: [{ time: '2026-12-25T05:00:00Z', data: { instant: { details: { air_temperature: 28.5, relative_humidity: 52, wind_speed: 5 } }, next_1_hours: { summary: { symbol_code: 'cloudy' }, details: { precipitation_amount: 0 } } } }] } });
    if (u.includes('/live')) return u.includes('99999') ? j({ success: false }, 404) : j({ success: true, data: { trainNumber: '12951', trainName: 'Rajdhani', startDate: '2026-12-25', status: 'running', delayMinutes: 12, currentLocation: { stationCode: 'KOTA', stationName: 'Kota Jn', status: 'departed', sequence: 3 }, route: [{ sequence: 4, stationName: 'New Delhi', stationCode: 'NDLS', scheduledArrival: '2026-12-25T08:32:00+05:30', platform: '3' }] } });
    return j({ data: [{ number: '1', name: 'A Exp', sourceName: 'X', destName: 'Y' }, { number: '2', name: 'B Exp', sourceName: 'X', destName: 'Z' }] }); };
  try {
    let r = await V.weather('Chennai', req); assert.match(r.text, /28\.2°C/); assert.match(r.source.title, /Open-Meteo/); mode = 'down';
    const far = new Request('http://x', { headers: { 'x-vercel-ip-city': 'Vellore', 'x-vercel-ip-latitude': '12.9', 'x-vercel-ip-longitude': '79.1' } }); r = await V.weather(null, far); assert.match(r.text, /Vellore.*guessed/); assert.match(r.source.title, /MET Norway/);
    assert.match((await V.weather('Nowhere', req)).text, /no place/); assert.match((await V.weather(null, req)).text, /Ask which city/);
    r = await V.train({ number: '12951' }); assert.match(r.text, /Kota Jn/); assert.match(r.text, /12 minutes late/); assert.match(r.text, /08:32/); assert.match(r.text, /platform 3/);
    assert.match((await V.train({ number: '99999' })).text, /not found/); assert.match((await V.train({ name: 'exp' })).text, /several trains/); assert.ok(!seen.some(u => u.includes('apiKey')));
  } finally { globalThis.fetch = old; }
});

test('clear weather and train questions work even when the model misses them', () => {
  const none = '{"weather":null,"train":null}', place = q => V.readPlan(none, q).weather?.place;
  for (const [q, p] of [['Weather in Chennai today', 'Chennai'], ['weather in chennai today', 'chennai'], ['whether in chennai today', 'chennai'], ['temp in Chennai now', 'Chennai'], ['Chennai weather', 'Chennai'], ['What is the weather in New Delhi right now?', 'New Delhi'], ['will it rain in Hyderabad tomorrow', 'Hyderabad']]) { assert.equal(V.wantsLive(q), true, q); assert.equal(place(q), p, q); }
  assert.equal(place('what is the weather today'), null); assert.ok(V.readPlan(none, 'what is the weather today').weather);
  for (const q of ['How is the climate in Hyderabad', 'Is it hot in Chennai?', 'Chennai whether report', 'chennai climate today']) assert.equal(V.wantsLive(q), true, q);
  for (const q of ['What does the temperature setting do in an LLM model?', 'CPU temperature in Linux', 'What is weather?', 'What is climate change?']) assert.equal(V.readPlan(none, q).weather, null, q);
  for (const q of ['Check whether the pod is running', 'How do I know whether a port is open?', 'hot reload in React']) assert.equal(V.readPlan(none, q).weather, null, q);
  assert.equal(V.readPlan('{"weather":"Chennai","train":null}', 'x').weather.place, 'Chennai'); assert.equal(V.readPlan(none, 'where is train 12951 now').train.number, '12951');
});

test('a train number goes straight to the lookup, also when misheard', () => {
  const n = (q, b) => V.plainPlan(q, b)?.train?.number;
  for (const q of ["What's the current location of train number 12077?", 'This is the current location of train number 12077.', 'Give me exact location of... Time number 12077.', 'where is train 12 077 now', 'Where is train 1 2 0 7 7?', 'is 12077 express running late', 'live status of train no 12,077']) { assert.equal(V.wantsLive(q), true, q); assert.equal(n(q), '12077', q); }
  assert.equal(n('where is 12077 now', 'live status of train 12951'), '12077');
  for (const q of ['Book a ticket on train 12077', 'train a model on 12000 images', 'Is port 30080 running?', 'Population of 12077 now', 'train 120775 status', 'time 10:12077 now']) assert.equal(n(q), undefined, q);
  assert.equal(V.plainPlan("What's the temperature in Kavali?").weather.place, 'Kavali'); assert.equal(V.plainPlan('What is the temperature in the server room?'), null); assert.equal(V.plainPlan('How much time it will take to go from Kavali to Chennai through railways'), null);
  assert.equal(V.readPlan('{"weather":null,"train":null}', 'train 12077').train.number, '12077');
});
