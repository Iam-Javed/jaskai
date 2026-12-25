import test from 'node:test';
import assert from 'node:assert/strict';
import { wantsPicture, readOrder, pickMap, paint, map } from '../lib/pictures.mjs';
import { web } from '../lib/links.mjs';

test('picture requests are told apart from other questions', () => {
  for (const q of ['Give me india map', 'Show me a map of Tamil Nadu', 'India map', 'map of Chennai', 'Draw a cat', 'generate an image of a sunset over the sea', 'Can you create a picture of a robot reading?', 'a photo of a snow leopard', 'design a logo for my bakery', 'I need an image of Diwali lamps', 'भारत का नक्शा दिखाओ', 'చిత్రం గీయండి']) assert.ok(wantsPicture(q), q);
  for (const q of ['How do I create a Docker image?', 'create image from this Dockerfile', 'show me the image tag in the registry', 'What is an image?', 'show map function in javascript', 'Give me a roadmap to learn DevOps', 'show me a hash map example', 'draw a conclusion from this', 'build an AMI image with packer', 'What is the weather in Chennai today?', 'explain kubernetes', 'Where is train 12077', 'give me a config map yaml', 'write code to show an image', 'make it shorter']) assert.ok(!wantsPicture(q), q);
  assert.ok(wantsPicture('make it blue', 'Draw a cat')); assert.ok(!wantsPicture('make it shorter', 'What is DNS?')); assert.ok(!wantsPicture('add a volume', 'Give me a pod yaml'));
});
test('the order from the model is checked, and nothing is drawn without one', () => {
  assert.deepEqual(readOrder('ok {"kind":"picture","prompt":"a cat","alt":"A cat"}'), { kind: 'picture', prompt: 'a cat', alt: 'A cat' });
  assert.equal(readOrder('{"kind":"map","place":"India"}').alt, 'Map of India'); assert.equal(readOrder('{"kind":"no"}').kind, 'no'); assert.equal(readOrder('{"kind":"text"}').kind, 'text');
  for (const bad of ['', 'sure', '{"kind":"picture"}', '{"kind":"map","place":""}', '[]', '{x']) assert.equal(readOrder(bad), null);
});
const page = (title, index, mime = 'image/svg+xml') => ({ title: 'File:' + title, index, imageinfo: [{ mime, thumburl: 'https://thumb.wikimedia.org/x.png', descriptionurl: 'https://commons.wikimedia.org/wiki/File:x' }] });
test('the plain current map wins over old and statistical ones', () => {
  const india = [page('Western India States Agency Map.jpg', 1, 'image/jpeg'), page('1936 Survey of India map of Highlands of Tibet and Surrounding Regions.jpg', 2, 'image/jpeg'), page('2011 Census India literacy distribution map by states and union territories.svg', 6), page('India-map-or.svg', 4), page('India states and union territories map.svg', 7)];
  assert.equal(pickMap(india, 'India').t, 'India states and union territories map');
  assert.match(pickMap([page('2011 Tamil Nadu Election results map.svg', 7), page('Tamil Nadu map for WLM-IN.svg', 2), page('Tamil Nadu district map.svg', 3), page('India Tamil Nadu location map.svg', 4)], 'Tamil Nadu').t, /district/);
  assert.equal(pickMap([page('Kerala districts map.svg', 1)], 'Goa'), null);
});
test('a map must come from Wikimedia and a picture must be a picture', async () => {
  const get = web.get, f = globalThis.fetch, png = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(3000)]), one = page('India states map.svg', 1);
  try {
    web.get = async u => ({ status: 200, body: u.includes('api.php') ? Buffer.from(JSON.stringify({ query: { pages: { 1: one } } })) : png });
    const m = await map('India'); assert.equal(m.type, 'image/png'); assert.match(m.source.title, /Wikimedia/);
    one.imageinfo[0].thumburl = 'https://evil.example/x.png'; await assert.rejects(map('India'));
    globalThis.fetch = async () => new Response(png); assert.equal((await paint('a cat')).type, 'image/png');
    globalThis.fetch = async () => new Response('<html>busy</html>'.repeat(200)); await assert.rejects(paint('a cat'));
  } finally { web.get = get; globalThis.fetch = f; }
});
