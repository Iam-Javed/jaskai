// Privacy while a screen is shared. Three layers, all on this device:
// 1. soundOnly: captions need the sound of a shared tab, never its picture. The picture is switched off at once and only the sound is passed on.
// 2. redact: keys, passwords, card numbers and e-mail addresses are taken out of the text before it is shown or sent to an AI.
// 3. cover: names and chats are covered during captions, and, if switched on in Settings, everything while another window is in use.
// The cover is meant to be seen: a bar says that it is on. JaskAi itself is never hidden from the people who watch.
export const TINY = { width: 16, height: 16, frameRate: 1 }; // the smallest picture a browser may hand over
export function soundOnly(stream) {
  const still = stream.getVideoTracks(); for (const t of still) { t.enabled = false; t.contentHint = ''; }
  return { sound: new MediaStream(stream.getAudioTracks()), end: () => stream.getTracks().forEach(t => t.stop()) };
}
const luhn = s => { let n = 0; [...s].reverse().forEach((c, i) => { let d = +c; if (i % 2 && (d *= 2) > 9) d -= 9; n += d; }); return n % 10 === 0; };
const RULES = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g, 'private key'],
  [/\b(?:A[KS]IA[0-9A-Z]{16}|gh[pousr]_\w{20,}|github_pat_\w{20,}|glpat-[\w-]{16,}|xox[abprs]-[\w-]{10,}|sk-[\w-]{16,}|gsk_\w{16,}|tvly-[\w-]{12,}|AIza[\w-]{30,}|eyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]*)/g, 'key'],
  [/\b([a-z][a-z0-9+]*:\/\/[^\s:/@]+:)[^\s@/]+(?=@)/gi, 'password', 1],
  [/\b((?:password|passcode|pass ?phrase|api ?key|secret ?key|access ?key|otp|pin|cvv)(?:\s+(?:is|was)\s+|\s*[:=]\s*))(?!(?:not|the|a|an|in|on|wrong|expired|changed|stored|kept|required|missing|reset|being|now|still|also|same|very|too|there|correct|incorrect|invalid|weak|strong)\b)\S{3,}/gi, 'secret', 1],
  [/\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b/g, 'e-mail'],
  [/(?<![\w.])(?:\d[ -]?){12,18}\d(?![\w.])/g, 'card number', 0, s => luhn(s.replace(/\D/g, ''))],
];
export const redact = text => RULES.reduce((t, [re, what, keep, ok]) => t.replace(re, (m, g) => ok && !ok(m) ? m : `${keep ? g : ''}[${what} hidden]`), String(text ?? ''));
export const redactAll = v => typeof v === 'string' ? redact(v) : Array.isArray(v) ? v.map(redactAll) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, redactAll(x)])) : v;
// 'some': names and chat titles. 'all': also answers, notes and whatever is typed.
let sharing = false, away = false, wanted = () => false;
const paint = () => { const how = away && wanted() ? 'all' : sharing ? 'some' : ''; if (how) document.documentElement.dataset.cover = how; else delete document.documentElement.dataset.cover; };
export const share = on => { sharing = on; paint(); };
export function watch(on) {
  wanted = on; const look = () => { away = document.hidden || !document.hasFocus(); paint(); };
  addEventListener('blur', () => setTimeout(look)); addEventListener('focus', look); document.addEventListener('visibilitychange', look); return look;
}
