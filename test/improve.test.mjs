// JaskAi improving itself: who may give orders, what the AI may touch, and that nothing goes live without the owner.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const skip = !process.env.TEST_MONGODB_URI && 'set TEST_MONGODB_URI';
for (const k of ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'TAVILY_API_KEY', 'MONGODB_URI', 'VERCEL']) delete process.env[k];
Object.assign(process.env, { GEMINI_API_KEY: 'g', GROQ_API_KEY: 'k', SUPER_ADMIN_EMAIL: 'owner@example.com', APP_PASSCODE: 'setup-1', ...(!skip && { MONGODB_URI: process.env.TEST_MONGODB_URI, MONGODB_DB: 'jaskai_improve_test' }) });
const I = await import('../scripts/improve.mjs'), A = await import('../lib/auth.mjs'), C = await import('../lib/core.mjs'), D = await import('../lib/db.mjs'), real = globalThis.fetch;
const small = () => { const d = mkdtempSync(join(tmpdir(), 'imp-')); for (const x of ['lib', 'public', 'test']) mkdirSync(join(d, x)); const w = (f, t) => writeFileSync(join(d, f), t); w('package.json', '{\n  "name": "jaskai",\n  "version": "4.0.0"\n}\n'); w('CHANGELOG.md', '| Version | What changed |\n|---|---|\n| 4.0.0 | x |\n'); w('public/sw.js', "const V = 'jaskai-4.0.0';"); w('public/app.js', "const hello = 'Hello';\nshow(hello);\n"); w('lib/auth.mjs', 'secret'); w('test/old.test.mjs', 'old'); w('.env', 'KEY=1'); return d; };
test('which files the AI may touch', () => {
  for (const f of ['public/app.js', 'public/app.css', 'lib/core.mjs', 'README.md', 'test/new.test.mjs']) assert.ok(I.may(f, false), f);
  for (const f of ['lib/auth.mjs', 'lib/build.mjs', 'lib/db.mjs', 'lib/portfolio.mjs', 'scripts/improve.mjs', '.github/workflows/improve.yml', 'vercel.json', 'package.json', 'api/ask.js', 'public/../lib/auth.mjs', 'public/vad/x.js', 'test/files.test.mjs', 'dev.mjs']) assert.ok(!I.may(f, false), f); assert.ok(!I.may('test/old.test.mjs', true));
});
test('it reads, changes, tests, fixes and hands in', async () => {
  const root = small(), asked = []; let bad = true; try {
    const script = [[['read', { file: 'public/app.js' }], ['read', { file: '.env' }], ['read', { file: '../x' }]], [['replace', { file: 'public/app.js', old: 'Hello', new: 'Namaste' }], ['replace', { file: 'lib/auth.mjs', old: 'secret', new: '' }], ['replace', { file: 'test/old.test.mjs', old: 'old', new: '' }]], [['finish', { title: 'A | greeting', summary: 'It says Namaste.', kind: 'feature' }]], [['create', { file: 'test/a.test.mjs', text: 'x' }], ['replace', { file: 'test/a.test.mjs', old: 'x', new: 'y' }], ['finish', { title: 'A greeting', summary: 'It says Namaste.', kind: 'feature' }]]];
    const r = await I.develop({ wish: 'Say Namaste', root, before: ['Bigger text (not wanted)'], runTests: () => { const ok = !bad; bad = false; return { ok, text: 'not ok 1 greeting' }; }, think: async o => { asked.push(o.user); return { calls: (script.shift() || []).map(([name, args]) => ({ name, args })) }; } });
    assert.equal(r.title, 'A greeting'); assert.deepEqual(r.changed.sort(), ['public/app.js', 'test/a.test.mjs']); assert.match(readFileSync(join(root, 'public/app.js'), 'utf8'), /'Namaste'/); assert.equal(readFileSync(join(root, 'lib/auth.mjs'), 'utf8'), 'secret'); assert.match(asked[0], /Bigger text/); assert.match(asked[1], /1\| const hello/); assert.doesNotMatch(asked.join(''), /KEY=1/); assert.match(asked[2], /Read|may not be changed/); assert.match(asked[3], /not ok 1 greeting/);
    assert.equal(I.bump(root, r), '4.1.0'); assert.match(readFileSync(join(root, 'public/sw.js'), 'utf8'), /jaskai-4\.1\.0/); assert.match(readFileSync(join(root, 'CHANGELOG.md'), 'utf8'), /\|---\|---\|\n\| 4\.1\.0 \| A greeting \|\n\| 4\.0\.0/);
    const g = await I.develop({ wish: 'x', root, runTests: () => ({ ok: true }), think: async () => ({ calls: [{ name: 'give_up', args: { why: 'It costs money.' } }] }) }); assert.equal(g.why, 'It costs money.'); await assert.rejects(I.develop({ wish: 'x', root, runTests: () => ({ ok: true }), think: async () => ({ text: 'hm' }) }), /stopped working/);
  } finally { rmSync(root, { recursive: true }); }
});
test('from wish to release', { skip }, async t => {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 }), jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1' }; let code = 0;
  globalThis.fetch = async (u, o = {}) => { u = String(u); if (u.includes('jwks')) return new Response(JSON.stringify({ keys: [jwk] })); if (u.includes('generativelanguage')) { code++; const b = JSON.parse(o.body); assert.ok(b.tools.length); return new Response(JSON.stringify({ choices: [{ message: { tool_calls: [{ function: { name: 'read', arguments: '{"file":"README.md"}' } }] } }] })); } return real(u, o); };
  t.after(async () => { await (await D.db()).dropDatabase().catch(() => {}); await D.closeDb(); globalThis.fetch = real; });
  const claims = { iss: 'https://token.actions.githubusercontent.com', aud: 'jaskai-improve', repository: 'Iam-Javed/jaskai', ref: 'refs/heads/main', workflow_ref: 'Iam-Javed/jaskai/.github/workflows/improve.yml@refs/heads/main', event_name: 'schedule', exp: Date.now() / 1000 + 300 }, b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const token = (more = {}, alg = 'RS256') => { const h = `${b64({ alg, kid: 'k1' })}.${b64({ ...claims, ...more })}`; return `${h}.${sign('RSA-SHA256', Buffer.from(h), privateKey).toString('base64url')}`; };
  const work = async (body, tk = token()) => { const r = await C.build(new Request('https://app.test/api/ask', { method: 'PUT', headers: { authorization: 'Bearer ' + tk }, body: JSON.stringify(body) })); return { status: r.status, j: await r.json() }; };
  let n = 0; const send = async (fn, body, cookie = '') => { const r = await fn(new Request('https://app.test/api/x', { method: 'POST', headers: { host: 'app.test', 'x-forwarded-proto': 'https', cookie, 'x-real-ip': '7.7.7.' + ++n }, body: JSON.stringify(body) })); return { status: r.status, j: await r.json(), set: r.headers.getSetCookie() }; };
  const join1 = async (email, code) => (await send(A.auth, { do: 'signup', email, name: 'Some One', password: 'long enough pw', code })).set.find(x => x.startsWith('jaskai=')).split(';')[0], boss = await join1('owner@example.com', 'setup-1'), asha = await join1('asha@example.com');
  await t.test('only this repository, branch and workflow may work for it', async () => {
    for (const bad of [{ repository: 'evil/jaskai' }, { ref: 'refs/heads/x' }, { workflow_ref: 'Iam-Javed/jaskai/.github/workflows/other.yml@refs/heads/main' }, { aud: 'x' }, { iss: 'https://evil.example' }, { exp: 1 }, { event_name: 'pull_request_target' }]) assert.equal((await work({ do: 'next' }, token(bad))).status, 401, JSON.stringify(bad));
    assert.equal((await work({ do: 'next' }, '')).status, 401); assert.equal((await work({ do: 'next' }, token({}, 'none'))).status, 401); const [h, p] = token().split('.'); assert.equal((await work({ do: 'next' }, `${h}.${p}.AAAA`)).status, 401);
  });
  await t.test('only the super admin sees it and gives wishes', async () => { for (const b of [{ do: 'builds' }, { do: 'build', wish: 'make it green please' }, { do: 'self', on: false }]) { assert.equal((await send(A.admin, b, asha)).status, 404); assert.notEqual((await send(A.admin, b)).status, 200); } assert.equal((await send(A.admin, { do: 'self', on: false }, boss)).j.self, false); assert.equal((await work({ do: 'next' })).j.kind, 'none'); });
  const sha = 'a'.repeat(40), base = 'b'.repeat(40); let id;
  await t.test('it is built, and waits for the owner', async () => {
    id = (await send(A.admin, { do: 'build', wish: 'Add a button that copies the chat' }, boss)).j.builds[0].id; const j = (await work({ do: 'next' })).j; assert.deepEqual([j.kind, j.id, j.wish], ['build', id, 'Add a button that copies the chat']); assert.equal((await work({ do: 'next' })).j.kind, 'none');
    const r = (await work({ do: 'think', id, step: 'Reading the code', system: 's', user: 'u', tools: I.TOOLS })).j; assert.equal(r.calls[0].args.file, 'README.md'); assert.equal(code, 1); assert.equal((await work({ do: 'think', id: 'other', system: 's', user: 'u', tools: [] })).j.stop, true);
    assert.equal((await send(A.admin, { do: 'decide', id, what: 'release' }, boss)).status, 409); assert.equal((await work({ do: 'ready', id, sha, base, title: 'Copy a chat', summary: 'A button.', version: '4.1.0', files: [{ name: 'public/app.js', plus: 3, minus: 1 }] })).j.ok, true); assert.equal((await work({ do: 'next' })).j.kind, 'none');
  });
  await t.test('release, take back, and nothing twice', async () => {
    const b = (await send(A.admin, { do: 'decide', id, what: 'release' }, boss)).j.builds[0]; assert.equal(b.state, 'releasing'); assert.match(b.url, /compare\/b{12}\.\.\.a{12}$/); assert.deepEqual((await work({ do: 'next' })).j, { kind: 'release', id, sha, base, keep: [id] }); await work({ do: 'moved', id, ok: true }); assert.equal((await send(A.admin, { do: 'builds' }, boss)).j.builds[0].state, 'live');
    assert.equal((await send(A.admin, { do: 'decide', id, what: 'release' }, boss)).status, 409); await send(A.admin, { do: 'decide', id, what: 'undo' }, boss); assert.equal((await work({ do: 'next' })).j.kind, 'undo'); await work({ do: 'moved', id, ok: true }); assert.equal((await send(A.admin, { do: 'builds' }, boss)).j.builds[0].state, 'undone');
  });
  await t.test('one own idea a day, when it is switched on', async () => { await send(A.admin, { do: 'self', on: true }, boss); const j = (await work({ do: 'next' })).j; assert.equal(j.kind, 'build'); assert.match(j.wish, /one small improvement/); assert.deepEqual(j.before, ['Copy a chat (taken back)']); await work({ do: 'failed', id: j.id, why: 'busy' }); assert.equal((await work({ do: 'next' })).j.kind, 'none'); assert.equal((await send(A.admin, { do: 'builds' }, boss)).j.builds[0].why, 'busy'); });
});
