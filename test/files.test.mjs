import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
const at = f => new URL('../' + f, import.meta.url), text = f => readFileSync(at(f), 'utf8');
test('the offline copy has the current version and every file of the page', () => {
  const sw = text('public/sw.js'), v = JSON.parse(text('package.json')).version; assert.ok(sw.includes(`'jaskai-${v}'`), 'set the version in public/sw.js');
  const need = readdirSync(at('public')).filter(f => /\.(js|css)$/.test(f) && f !== 'sw.js'); for (const f of need) assert.ok(sw.includes(`'/${f}'`), f + ' is missing in public/sw.js');
});
