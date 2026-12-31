// The page has no build step, so this looks for what a build would find: names that are imported but not there, and ids that do not exist.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const dir = new URL('../public/', import.meta.url), files = readdirSync(dir).filter(f => f.endsWith('.js')), text = Object.fromEntries(files.map(f => [f, readFileSync(new URL(f, dir), 'utf8')])), html = readFileSync(new URL('index.html', dir), 'utf8');
const names = s => { const out = new Set(); for (const m of s.matchAll(/export (?:async )?(?:function\*? |class )([\w$]+)/g)) out.add(m[1]); for (const m of s.matchAll(/export \{([^}]+)\}/g)) for (const x of m[1].split(',')) out.add(x.trim().split(/ as /).pop()); return out; };
test('every script can be read, and everything it imports exists', () => {
  for (const f of files) {
    execFileSync(process.execPath, ['--check', fileURLToPath(new URL(f, dir))]);
    for (const m of text[f].matchAll(/^import \{([^}]+)\} from '\.\/([\w.-]+)'/gm)) { assert.ok(text[m[2]], `${f} imports ${m[2]}, which is missing`); const has = names(text[m[2]]); for (const x of m[1].split(',').map(x => x.trim().split(/ as /)[0]).filter(Boolean)) assert.ok(has.has(x) || new RegExp(`export (?:const|let) [^\\n]*(?<![\\w$.])${x.replace('$', '\\$')} = `).test(text[m[2]]), `${f} imports ${x} from ${m[2]}, which does not export it`); }
  }
});
test('nothing of app.js is used without importing it', () => {
  const shared = [...text['app.js'].matchAll(/^export (?:async )?(?:function|const|let) ([\w$]+)/gm)].map(m => m[1]).filter(x => ['allowed', 'say', 'save', 'post', 'openChat', 'saveFile', 'isTemp', 'cfg', 'opt', 'hooks'].includes(x));
  for (const f of files) if (f !== 'app.js' && f !== 'sw.js') for (const x of shared) { const code = text[f].replace(/\/\/.*$/gm, '').replace(/'(?:[^'\\\n]|\\.)*'/g, "''"); if (new RegExp(`(?<![\\w.$])${x}(?=[(.])`).test(code) && !new RegExp(`(?:function|const|let|,|\\() *${x}\\b(?=[ =(,)])`).test(code)) assert.match(text[f], new RegExp(`import \\{[^}]*\\b${x}\\b[^}]*\\} from`), `${f} uses ${x} without importing it`); }
});
test('every id the scripts look up is in the page, once', () => {
  const ids = [...html.matchAll(/\sid="([\w-]+)"/g)].map(m => m[1]), seen = new Set(ids); assert.equal(ids.length, seen.size, 'an id is there twice');
  for (const f of files) for (const m of text[f].matchAll(/(?<![\w.])\$\('([\w-]+)'\)/g)) assert.ok(seen.has(m[1]), `${f} looks for #${m[1]}`);
  assert.doesNotMatch(Object.values(text).join('\n'), /\.innerHTML\s*=/);
});
