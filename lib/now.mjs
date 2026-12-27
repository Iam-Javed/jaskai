// Live facts: today's date and festival, what is special about today, exchange rates, and web search for everything else.
//   Search: Tavily. Works without a key (light use); TAVILY_API_KEY gives a bigger free monthly amount. Then Wikipedia.
//   Rates:  open.er-api.com, updated once a day, no key.
import { festivalsToday, indiaDay } from '../public/festivals.js';
const KEY = process.env.TAVILY_API_KEY, UA = 'JaskAi (+https://jaskai.vercel.app)', cache = new Map();
const kept = async (k, ms, f) => { const hit = cache.get(k); if (hit && hit.until > Date.now()) return hit.v; const v = await f(); cache.set(k, { v, until: Date.now() + ms }); if (cache.size > 200) cache.delete(cache.keys().next().value); return v; };
async function call(url, o = {}, ms = 7000) { const r = await fetch(url, { ...o, headers: { 'user-agent': UA, accept: 'application/json', ...o.headers }, signal: AbortSignal.timeout(ms) }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }
const inIndia = o => new Date().toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', ...o });
export const dateText = () => inIndia({ day: 'numeric', month: 'long', year: 'numeric' });
export const nowText = () => { const f = festivalsToday(); return `In India it is now ${inIndia({ weekday: 'long' })}, ${dateText()}, ${inIndia({ hour: 'numeric', minute: '2-digit', hour12: true })}.${f.length ? ` Festival today: ${f.join(', ')}.` : ''}`; };

/* ---------- does the answer change with time? Words first; the model decides the rest ---------- */
const DAY = /\b(today'?s|todays) special\b|\bspecial\b.{0,25}\b(today|this day|the day)\b|\btoday\b.{0,20}\bspecial\b|\b(which|what|any|is there an?)\b.{0,20}\b(festival|holiday|occasion|celebration)s?\b.{0,20}\btoday\b|\b(importance|significance) of (today|this day)\b|\bon this day\b/i;
const SURE = /\b(news|headlines?|gold|silver|petrol|diesel|sensex|nifty|bitcoin|crypto|ipl|score(card)?|who won|(latest|current|newest) (version|release|price|update)|(price|cost|rate) of|(share|stock|fuel|market) prices?|prices? today|(chief|prime) minister|president of|governor of|ceo of|(cm|pm) of|election results?|upcoming (match|movie|election|holiday|festival|event)s?|trending|release date|box office|box ?office)\b/i;
const MAYBE = /\b(today|tonight|now|currently|current|latest|newest|recent(ly)?|live|this (week|month|year|season)|yesterday|tomorrow|upcoming|next (match|holiday|festival|election|week|month|launch)|prices?|dollars?|rupees?|exchange rate|usd|inr|euros?|match|won|winner|cricket|minister|president|ceo|election|released?|launch(ed)?|holidays?|festivals?|20(2[6-9]|3\d))\b|आज|अभी|खबर|भाव|कीमत|ఈ ?రోజు|ఇప్పుడు|వార్తలు|ధర|இன்று|இப்போது|செய்தி|விலை/iu;
const OLD = /\b(difference|explain|how (do|does|to|can)|what is an?|define|meaning|history of|git|kubectl|docker|terraform (state|plan|apply)|yaml|function|variable|algorithm|array|thread|process id)\b/i;
const FOLLOW = /^\W*(and|what about|how about|also|it|its|he|his|she|her|they|their|that|this|those|these|when|where|why)\b/i;
const CLOCK = /^\W*(what('?s| is)|tell me)?\W*(the )?(current |today'?s )?(time|date|day)( is it)?( now| today| right now)*\W*$/i; // answered from the clock
// Small talk, or someone telling about their own day: that needs a person's reply, not a web search.
export const chatting = q => /\b(how (are|r) (you|u|ya|things)|how('?s| is| was) (your|ur) (day|night|morning|evening|life|weekend)|(what|wat|wt) (are|r) (you|u) (doing|up to)|are (you|u) (ok|okay|fine|there|free|busy|happy|sad|human|real))\b/i.test(q) && q.length < 90
  || /^\W*(i|i['’]?m|i['’]?ve|my|we|we['’]?re)\b/i.test(q) && !/\?|\b(what|who|when|where|which|how|why|price|rate|news|weather|score|latest|train|find|search|check|tell me|want to know|need)\b/i.test(q);
export const wantsNow = (q, before = '') => q.length < 1500 && !CLOCK.test(q) && (DAY.test(q) || SURE.test(q) || (MAYBE.test(q) && !OLD.test(q))) || (q.length < 80 && FOLLOW.test(q) && before.length < 600 && SURE.test(before));
// Clear questions go straight to the lookup: faster, and no AI request is spent on planning.
export function plainNow(q) {
  if (DAY.test(q)) return { day: true, rate: null, search: null };
  if (q.length > 160 || FOLLOW.test(q) || OLD.test(q) || !SURE.test(q)) return null; return { day: false, rate: null, search: phrase(q) };
}
export function phrase(q) {
  let s = q.replace(/\s+/g, ' ').replace(/^\W*(hey |hi |please |can you |could you |tell me |give me |show me |what'?s |what is |what are )+(the )?/i, '').replace(/[?!.\s]+$/, '').slice(0, 200);
  if (/\b(gold|silver|petrol|diesel|holiday|headlines|news)\b/i.test(s) && !/\b(in|at|of|for|from|about) \w/i.test(s)) s += ' India'; if (/\b(today|now|latest|current|live|price|rate|gold|silver|petrol|diesel|news|headlines)\b/i.test(s)) s += ' ' + dateText(); return s;
}
export const PLAN_MORE = `
Add these keys to the same JSON object:
"rate": {"from":"USD","to":"INR"} only for an exchange rate between two currencies, else null.
"day": true only when the person asks what is special, celebrated or observed today, else false. "Today's special" means that, unless a restaurant or menu is named.
"search": a short web search query in English, when a correct answer depends on facts that change: news, prices, sports, who holds a post now, versions, releases, events, laws, holidays. Use names and places from the question before it. Leave out private details such as phone numbers, emails, passwords and keys. Assume India when a place matters and none is given. Null for weather, trains, general knowledge, code and how-to questions.`;
export function readNow(text) {
  let p = null; try { p = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)); } catch {} if (!p || typeof p !== 'object') return null;
  const c = v => /^[A-Z]{3}$/i.test(v || '') ? v.toUpperCase() : null, rate = c(p.rate?.from) && c(p.rate?.to) ? { from: c(p.rate.from), to: c(p.rate.to) } : null, s = typeof p.search === 'string' && !/^(null|none)?$/i.test(p.search.trim()) ? p.search.trim().slice(0, 200) : null;
  return { day: p.day === true, rate, search: s };
}

/* ---------- lookups ---------- */
const tidy = (s, n) => String(s || '').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[#*|_]{1,}/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
async function tavily(query, room) {
  const news = /\b(news|headlines?|breaking)\b/i.test(query);
  const j = await call('https://api.tavily.com/search', { method: 'POST', headers: { 'content-type': 'application/json', ...(KEY ? { authorization: 'Bearer ' + KEY } : { 'x-tavily-access-mode': 'keyless' }) }, body: JSON.stringify({ query, max_results: 5, search_depth: 'basic', ...(news && { topic: 'news', time_range: 'week' }) }) }, 9000);
  const list = (Array.isArray(j.results) ? j.results : []).filter(r => /^https?:\/\//.test(r?.url) && r.content).slice(0, 5); if (!list.length) throw new Error('no results');
  return list.map(r => ({ title: tidy(r.title, 120) || new URL(r.url).hostname, url: r.url, date: r.published_date || '', text: tidy(r.content, Math.floor(room / list.length)) }));
}
async function wikipedia(query, room) {
  const j = await call('https://en.wikipedia.org/w/api.php?' + new URLSearchParams({ action: 'query', format: 'json', generator: 'search', gsrsearch: query.replace(/\b\d{1,2} \w+ 20\d\d\b/, '').slice(0, 150), gsrlimit: '3', prop: 'extracts|info', exintro: '1', explaintext: '1', exlimit: '3', inprop: 'url' }));
  const list = Object.values(j.query?.pages || {}).sort((a, b) => a.index - b.index).filter(p => p.extract); if (!list.length) throw new Error('no results'); return list.map(p => ({ title: p.title + ' (Wikipedia)', url: p.fullurl, date: p.touched?.slice(0, 10) || '', text: tidy(p.extract, Math.floor(room / list.length)) }));
}
// Addresses of YouTube videos for a song.
export async function videos(query) { const j = await call('https://api.tavily.com/search', { method: 'POST', headers: { 'content-type': 'application/json', ...(KEY ? { authorization: 'Bearer ' + KEY } : { 'x-tavily-access-mode': 'keyless' }) }, body: JSON.stringify({ query, max_results: 10, search_depth: 'basic', include_domains: ['youtube.com'] }) }, 9000); return (Array.isArray(j.results) ? j.results : []).map(r => String(r?.url || '')); }
export async function search(query, room = 4000) {
  for (const f of [tavily, wikipedia]) try {
    const list = await kept(f.name + room + query.toLowerCase(), 600_000, () => f(query, room));
    return { ok: true, text: `WEB SEARCH, done just now, for "${query}"${f === wikipedia ? ' (only Wikipedia answered, so say when the newest facts may be missing)' : ''}:\n${list.map((r, i) => `[${i + 1}] ${r.title}${r.date ? ` (${r.date})` : ''}\n${r.text}`).join('\n')}\nPrefer the newest result that is about the right date and place, and say which date a price, score or number is from. If the results do not hold the answer, say what they do show.`, sources: list.map(({ title, url }) => ({ title, url })) };
  } catch (e) { console.error('Search:', f.name, e.message); }
  return { ok: false, text: 'WEB SEARCH: it did not answer. Say in one line that live information could not be reached just now, then give what you know and the year it is from. Never guess a price, score or name.', sources: [] };
}
export async function rate({ from, to }) {
  try { const j = await kept('rate' + from, 3_600_000, () => call('https://open.er-api.com/v6/latest/' + from)), v = j.rates?.[to]; if (!v) throw new Error('unknown currency'); return { text: `EXCHANGE RATE: 1 ${from} = ${+v.toPrecision(6)} ${to}, updated ${j.time_last_update_utc}. It changes once a day here; banks and cards use slightly different rates.`, sources: [{ title: 'Rates By Exchange Rate API', url: 'https://www.exchangerate-api.com' }] }; }
  catch (e) { console.error('Rate:', e.message); return search(`${from} to ${to} exchange rate ${dateText()}`, 2500); }
}
export async function today() {
  const d = new Date(indiaDay()), mm = String(d.getUTCMonth() + 1).padStart(2, '0'), dd = String(d.getUTCDate()).padStart(2, '0');
  const [w, s] = await Promise.all([kept('day' + mm + dd, 21_600_000, () => call(`https://en.wikipedia.org/api/rest_v1/feed/onthisday/holidays/${mm}/${dd}`)).catch(() => null), search(`special days observed on ${dateText()} in India`, 2500)]);
  const list = (w?.holidays || []).map(h => tidy(h.text, 140)).filter(t => t && !/feast day|liturgics/i.test(t)).slice(0, 10), page = d.toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' }) + '_' + d.getUTCDate();
  return { text: `ABOUT TODAY. The person asks what is special about today's date, not a menu. ${nowText()}\n${list.length ? `Observed on this date: ${list.join('; ')}.\n` : ''}${s.ok ? s.text : ''}\nStart with the main festival or observance in India, then at most three others. Only name what the data shows for this date.`, sources: [...(list.length ? [{ title: 'Observances on this date (Wikipedia)', url: 'https://en.wikipedia.org/wiki/' + page }] : []), ...s.sources.slice(0, 3)] };
}
