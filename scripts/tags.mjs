// Makes one Git tag for every version in CHANGELOG.md, with its description, and pushes the ones GitHub does not have yet.
// Existing tags are never changed. Started by hand: GitHub > Actions > Version tags > Run workflow.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(), dry = process.argv.includes('--dry');
const rows = [...readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8').matchAll(/^\| (\d+\.\d+\.\d+) \| (.*) \|$/gm)].map(m => [m[1], m[2]]);
const first = { '2.0.1': 'eed7dd6ce3a68545a236ef4da0eb6c5f546b0b4b', '2.1.0': '6dabe219bb147c14cda172db79515238871422e0', '2.2.0': '6230d628a6089df9f638578801168f804acbb3c2', '2.2.1': '7309bd56a5df188482a9b6868ba634ea86438131' }; // the commit that brought each version. These four did not write their number into package.json
for (const c of git('log', '--reverse', '--format=%H').split('\n')) { try { first[JSON.parse(git('show', `${c}:package.json`)).version] ??= c; } catch {} }
const there = new Set(git('ls-remote', '--tags', 'origin').split('\n').map(l => l.split('refs/tags/')[1]?.replace('^{}', '')).filter(Boolean)), made = [];
for (const [v, text] of rows.reverse()) {
  const tag = 'v' + v, c = first[v]; if (there.has(tag)) continue; if (!c) { console.log('No commit found for', tag); continue; }
  if (dry) { console.log(tag, c.slice(0, 7), text.slice(0, 70)); made.push(tag); continue; }
  process.env.GIT_COMMITTER_DATE = git('log', '-1', '--format=%cI', c); git('tag', '-f', '-a', tag, c, '-m', `JaskAi ${v}\n\n${text}`); made.push(tag);
}
if (made.length && !dry) git('push', 'origin', ...made.map(t => 'refs/tags/' + t));
console.log(made.length ? `${made.length} tags ${dry ? 'would be made' : 'pushed'}` : 'Every version already has its tag.');
