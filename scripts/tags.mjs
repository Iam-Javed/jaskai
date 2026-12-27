// Makes one Git tag for every version in CHANGELOG.md, with its description, and pushes the ones GitHub does not have yet.
// Existing tags are never changed. Started by hand: GitHub > Actions > Version tags > Run workflow.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(), dry = process.argv.includes('--dry');
const rows = [...readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8').matchAll(/^\| (\d+\.\d+\.\d+) \| (.*) \|$/gm)].map(m => [m[1], m[2]]);
const first = {}; // the commit that brought each version
for (const c of git('log', '--reverse', '--format=%H').split('\n')) { try { first[JSON.parse(git('show', `${c}:package.json`)).version] ??= c; } catch {} }
const there = new Set(git('ls-remote', '--tags', 'origin').split('\n').map(l => l.split('refs/tags/')[1]?.replace('^{}', '')).filter(Boolean)), made = [];
for (const [v, text] of rows.reverse()) {
  const tag = 'v' + v, c = first[v]; if (there.has(tag)) continue; if (!c) { console.log('No commit found for', tag); continue; }
  if (dry) { console.log(tag, c.slice(0, 7), text.slice(0, 70)); made.push(tag); continue; }
  process.env.GIT_COMMITTER_DATE = git('log', '-1', '--format=%cI', c); git('tag', '-f', '-a', tag, c, '-m', `JaskAi ${v}\n\n${text}`); made.push(tag);
}
if (made.length && !dry) git('push', 'origin', ...made.map(t => 'refs/tags/' + t));
console.log(made.length ? `${made.length} tags ${dry ? 'would be made' : 'pushed'}` : 'Every version already has its tag.');
