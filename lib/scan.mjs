// The security agent's own eyes: fixed rules over code, no AI. Each finding names the file, the line and what to do instead.
const R = [
  ['high', 'secret', 'A key or password is written in the code. Read it from the environment.', /\b(?:AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{30,}|sk-[A-Za-z0-9_-]{24,}|AIza[0-9A-Za-z_-]{35}|xox[baprs]-[\w-]{10,})\b|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY|\b(?:password|passwd|secret|api_?key|token|private_?key)\b["']?\s*[:=]\s*["'](?!(?:your|change|example|test|xxx|<|\$|\{|\*|process|env)[^"']*["'])[^"'\s]{8,}["']/i],
  ['high', 'run text', 'Text is run as code. Use a fixed function or JSON.parse.', /(?<![\w.])eval\s*\(|new Function\s*\(|\bexec\s*\(\s*(?:input|request|req\b)|pickle\.loads?\s*\(|yaml\.load\s*\((?![^)]*Safe)/],
  ['high', 'sql', 'A value is glued into SQL. Use a parameter (?, $1 or %s).', /\b(?:select\b.{1,80}\bfrom|insert into|update\b.{1,60}\bset|delete from)\b[^;\n]*(?:\$\{|["'`]\s*\+\s*\w|["']\s*%\s*[\w(]|\{\w+\}.*["'])/i],
  ['high', 'shell', 'A value is glued into a shell command. Pass the parts as a list.', /\b(?:child_process\.)?exec(?:Sync)?\s*\(\s*(?:`[^`]*\$\{|["'][^"']*["']\s*\+)|os\.system\s*\([^)]*(?:\+|%|f["'])|shell\s*=\s*True/],
  ['medium', 'html', 'Text goes into the page as HTML, so it can carry a script. Use textContent.', /\.(?:inner|outer)HTML\s*\+?=\s*(?!\s*["'`][^"'`$]*["'`]\s*;?\s*$)|insertAdjacentHTML\s*\(|document\.write\s*\(|dangerouslySetInnerHTML|v-html=/],
  ['high', 'tls', 'The check of the other side is switched off. Leave it on.', /rejectUnauthorized\s*:\s*false|NODE_TLS_REJECT_UNAUTHORIZED|verify\s*=\s*False|InsecureSkipVerify\s*:\s*true|curl\b[^\n]*\s(?:-k|--insecure)\b/],
  ['medium', 'weak hash', 'MD5 and SHA-1 are not safe for passwords or signatures. Use scrypt, argon2 or SHA-256.', /createHash\(\s*["'](?:md5|sha1)["']|hashlib\.(?:md5|sha1)\s*\(/i],
  ['medium', 'weak random', 'This random number can be guessed. Use the crypto module for tokens and codes.', /\b(?:token|secret|otp|session|password|code)\w*\s*=.*(?:Math\.random|random\.(?:random|randint|choice))\s*\(/i],
  ['medium', 'open to all', 'Any website or address may use this. Name the ones you trust.', /access-control-allow-origin["']?\s*[,:]\s*["']\*|origin\s*:\s*["']\*["']|cidr_blocks\s*=\s*\[\s*"0\.0\.0\.0\/0"/i],
  ['medium', 'too much power', 'This runs with full rights. Give only what it needs.', /privileged\s*:\s*true|chmod\s+(?:-R\s+)?777|"?Action"?\s*[:=]\s*\[?\s*"\*"|runAsUser\s*:\s*0\b/],
  ['low', 'plain http', 'This goes over the network unencrypted. Use https.', /["'`]http:\/\/(?!localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|www\.w3\.org|[\w.-]*\.(?:local|svc|internal|test|example)\b)[\w.-]+/],
];
export function scan(files) {
  const out = []; for (const f of files) f.code.split('\n').forEach((l, i) => { if (/^\s*(?:\/\/|#(?!!)|\*|--\s)/.test(l) || l.length > 2000) return; for (const [level, kind, what, x] of R) if (x.test(l) && out.length < 30) out.push({ level, kind, file: f.name, line: i + 1, what }); });
  const W = { high: 0, medium: 1, low: 2 }; return out.sort((a, b) => W[a.level] - W[b.level]);
}
