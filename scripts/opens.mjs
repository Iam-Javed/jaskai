// Opens the page in a real browser and looks whether it starts. Run by improve.mjs in a box without network.
import { spawn, execFileSync } from 'node:child_process';
import { readdirSync, existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const find = () => { if (process.env.CHROME) return process.env.CHROME; for (const d of readdirSync('/ms-playwright').filter(x => /^chromium-/.test(x))) for (const p of ['chrome-linux/chrome', 'chrome-linux64/chrome']) if (existsSync(join('/ms-playwright', d, p))) return join('/ms-playwright', d, p); throw Error('No browser was found.'); };
const env = Object.fromEntries(['PATH', 'HOME'].map(k => [k, process.env[k]])), server = spawn(process.execPath, ['dev.mjs'], { env: { ...env, PORT: '3977', GROQ_API_KEY: 'none' }, stdio: ['ignore', 'pipe', 'inherit'] });
try {
  await new Promise((ok, no) => { server.stdout.once('data', ok); server.once('exit', () => no(Error('The server did not start.'))); setTimeout(() => no(Error('The server did not start in time.')), 15_000); });
  for (const size of ['390,844', '1280,800']) {
    const dom = execFileSync(find(), ['--headless=new', '--no-sandbox', '--disable-gpu', `--window-size=${size}`, '--user-data-dir=' + mkdtempSync(join(tmpdir(), 'page-')), '--virtual-time-budget=9000', '--dump-dom', 'http://127.0.0.1:3977/'], { encoding: 'utf8', timeout: 45_000, maxBuffer: 5e7, stdio: ['ignore', 'pipe', 'ignore'] });
    const wrong = [[/<p id="hiSub">[^<]{3,}/, 'the greeting is missing, so app.js or account.js stopped'], [/id="ver"[^>]*>\d+</, 'the page did not load its settings'], [/<body[^>]*data-mode="ask"/, 'the Ask screen did not open'], [/id="text"[^>]*placeholder="[^"]+"/, 'the question box is missing']].filter(([r]) => !r.test(dom)).map(x => x[1]); if (wrong.length) throw Error(`At ${size}: ${wrong.join('; ')}.`);
  }
  console.log('The page opens.');
} catch (e) { console.error(e.message); process.exitCode = 1; } finally { server.kill(); }
