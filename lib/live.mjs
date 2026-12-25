// Live weather and live Indian train status.
//   Weather: Open-Meteo (no key), then MET Norway if it does not answer.
//   Trains:  RailRadar, needs RAILRADAR_API_KEY (free plan). Not an official Indian Railways service.
const RAIL = process.env.RAILRADAR_API_KEY, UA = 'JaskAi/2.7 https://jaskai.vercel.app';
const cache = new Map();
async function get(url, { ms = 6000, headers = {}, keep = 0 } = {}) {
  const hit = cache.get(url); if (hit && hit.until > Date.now()) return hit.v;
  const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/json', ...headers }, signal: AbortSignal.timeout(ms) }), v = await r.json().catch(() => null);
  if (!r.ok || !v) throw Object.assign(new Error('HTTP ' + r.status), { status: r.status, code: v?.error?.code || v?.code || '' });
  if (keep) { cache.set(url, { v, until: Date.now() + keep }); if (cache.size > 200) cache.delete(cache.keys().next().value); } return v;
}

/* ---------- does the question need live data? A quick word check first, so normal questions stay fast ---------- */
const WEATHER = /\b(weather|temperature|temp|climate|forecast|rain(s|ing|y|fall)?|umbrella|humid(ity)?|monsoon|cyclone|sunrise|sunset|thunderstorms?|heat ?wave|drizzl\w+|snow(ing|fall)?)\b|\bwhether\s+(in|at|today|now|report|update|forecast|like|condition)|\b(hot|cold|sunny|cloudy|windy|chilly|warm)\b.*\b(today|now|outside|tomorrow|tonight|in|at)\b|\w+\s+whether\b\W*(today|now|report|update|forecast)?\W*$|मौसम|तापमान|बारिश|वातावरण|వాతావరణ|ఉష్ణోగ్రత|వర్ష|வானிலை|வெப்பநிலை|மழை/iu;
const TRAIN = /\b(trains?|railways?|express|rajdhani|shatabdi|duronto|vande ?bharat|superfast|garib ?rath)\b|ट्रेन|रेल|రైలు|ரயில்/iu;
// A train number, also as speech recognition writes it: "12 077", "12,077", "1 2 0 7 7". "Time number" is a misheard "train number".
const trainNo = q => q.match(/(?<![\d.,:/-])\d(?:[ ,-]?\d){4}(?!%|[.:/]\d|[ ,-]?\d)/)?.[0].replace(/\D/g, '') || null;
const HEARD = /\b(train|time|drain|rain|crane|tren|trend) (number|no)\b/i;
const RUN = /\b(where|location|position|status|late|delay(ed)?|running|run|reach(ed|es)?|arriv\w*|platform|live|now|current(ly)?|next (stop|station)|track|spot)\b|कहाँ|कहां|ఎక్కడ|எங்கே/iu;
const NOT_RUN = /\b(book(ing)?|ticket|fare|price|pnr|seat|refund|cancel my|history)\b/i;
const OTHER = /\b(cpu|gpu|model|llm|server|sales|disk|processor|port|pin ?code|pod|room|average|record|cause[sd]?|why)\b/i;
export const wantsLive = (q, before = '') => { const y = q.length < 1500 && (WEATHER.test(q) || TRAIN.test(q) || (!!trainNo(q) && (HEARD.test(q) || TRAIN.test(before)))); return y || (q.length < 80 && !!before && before.length < 1500 && (WEATHER.test(before) || TRAIN.test(before))); };
export const PLANNER = today => `Decide if the last question needs live data. Today in India is ${today}. Reply with only one JSON object, like one of these:
{"weather":{"place":"Chennai"},"train":null}
{"weather":{"place":null},"train":null}
{"weather":null,"train":{"number":"12951","name":null,"date":null}}
{"weather":null,"train":{"number":null,"name":"Charminar Express","date":"2026-01-31"}}
{"weather":null,"train":null}
place: the city in English, or null if it was not said. date: the day the train started, or null if it was not said.
weather: only for actual weather, now or in the next 7 days. Speech recognition may write "whether" for "weather", and "climate" or "temp" often means today's weather. Not for CPU, model or other temperatures, sales forecasts or general climate facts.
train: only for where a train is now, its delay, platform or arrival time. Not for training models, booking, fares, PNR or general railway questions.
A short follow-up like "and Hyderabad?" continues the question before it. Numbers may be spoken: "one two nine five one" is 12951. Both can be null.`;
// The model's plan, checked. It sometimes misses an obvious question, so clear ones are also recognised by their words.
const NOW = /\b(today|now|current(ly)?|right now|tomorrow|tonight|outside|this (week|weekend|evening|morning|afternoon)|live|report|update|forecast)\b/i;
const NOT_PLACE = /^(the|a|an|my|our|this|that|today|now|tomorrow|tonight|live|current|report|update|what|whats|how|is|it|me|tell|check|show|give|get|like|please|celsius|fahrenheit|general|detail|short|kubernetes|cpu|terraform|python|css)$/i;
function placeIn(q) {
  const cut = s => s.split(/[\s,?.!]+/).reduce((o, w) => { if (o.end || !w) return o; if (NOT_PLACE.test(w) || /^(and|with|for|in|at|right|during|will|be)$/i.test(w)) o.end = o.w.length > 0; else o.w.push(w); return o; }, { w: [], end: false }).w.slice(0, 3).join(' ');
  const after = q.match(/\b(?:in|at|for|of)\s+([\p{L}][\p{L}\s]{1,40})/iu), before = q.match(/([\p{L}]{3,})\s+(?:weather|whether|temperature|temp|climate|forecast)\b/iu)?.[1];
  return (after && cut(after[1])) || (before && !NOT_PLACE.test(before) ? before : '') || null;
}
// Obvious questions need no model at all: faster, and no tokens. Everything else returns null and goes to the model.
export function plainPlan(q, before = '') {
  if (q.length > 160) return null; const n = trainNo(q), t = TRAIN.test(q) || HEARD.test(q) || TRAIN.test(before);
  if (n && t && RUN.test(q) && !NOT_RUN.test(q) && !/\b(yesterday|tomorrow|started|\d(st|nd|rd|th))\b/i.test(q)) return { weather: null, train: { number: n, name: null, date: null } };
  if (!n && !TRAIN.test(q) && !OTHER.test(q) && /\b(weather|temperature)\b/i.test(q)) { const place = placeIn(q); if (place && !/ (vs|or) /.test(q)) return { weather: { place }, train: null }; }
  return null;
}
export function readPlan(text, q, before = '') {
  let p = null; try { p = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)); } catch {}
  const s = (v, n) => typeof v === 'string' && v.trim() && !/^(null|none|unknown|not said)$/i.test(v.trim()) ? v.trim().slice(0, n) : null, one = q.length < 200, pl = p && typeof p === 'object' ? p : {};
  let w = pl.weather, t = pl.train; if (typeof w === 'string') w = s(w, 60) && { place: w }; if (w === true) w = {}; if (typeof t === 'string' || typeof t === 'number') t = { number: String(t), name: /\d{5}/.test(t) ? null : String(t) };
  if (!w && !t && one) {
    const n = trainNo(q);
    if (n && (TRAIN.test(q) || HEARD.test(q) || TRAIN.test(before)) && !NOT_RUN.test(q)) t = { number: n };
    else if (!TRAIN.test(q) && /\b(weather|whether|temperature|temp|umbrella|rain\w*|humidity)\b|मौसम|వాతావరణ|வானிலை/iu.test(q) && !OTHER.test(q) && WEATHER.test(q)) { const place = placeIn(q); if (place || NOW.test(q)) w = { place }; }
  }
  const num = s(String(t?.number ?? ''), 9)?.replace(/\D/g, '');
  return { weather: w && typeof w === 'object' ? { place: s(w.place, 60) } : null, train: t && typeof t === 'object' && (num?.length === 5 || s(t.name, 60)) ? { number: num?.length === 5 ? num : null, name: s(t.name, 60), date: /^\d{4}-\d\d-\d\d$/.test(t.date || '') ? t.date : null } : null };
}

/* ---------- weather ---------- */
const WMO = { 0: 'clear sky', 1: 'mostly clear', 2: 'partly cloudy', 3: 'cloudy', 45: 'fog', 48: 'freezing fog', 51: 'light drizzle', 53: 'drizzle', 55: 'heavy drizzle', 56: 'freezing drizzle', 57: 'freezing drizzle', 61: 'light rain', 63: 'rain', 65: 'heavy rain', 66: 'freezing rain', 67: 'freezing rain', 71: 'light snow', 73: 'snow', 75: 'heavy snow', 77: 'snow grains', 80: 'light showers', 81: 'showers', 82: 'heavy showers', 85: 'snow showers', 86: 'snow showers', 95: 'thunderstorm', 96: 'thunderstorm with hail', 99: 'thunderstorm with hail' };
const head = (req, n) => { try { return decodeURIComponent(req.headers.get(n) || ''); } catch { return ''; } };
async function where(place, req) {
  if (!place) { const lat = +head(req, 'x-vercel-ip-latitude'), lon = +head(req, 'x-vercel-ip-longitude'), city = head(req, 'x-vercel-ip-city'); return city && lat && lon ? { name: city, lat, lon, guess: true } : null; }
  const find = async n => (await get('https://geocoding-api.open-meteo.com/v1/search?' + new URLSearchParams({ name: n, count: '8', language: 'en' }), { keep: 86_400_000 })).results || [];
  let list = await find(place); if (!list.length && place.includes(',')) list = await find(place.split(',')[0].trim()); if (!list.length) return null;
  const home = head(req, 'x-vercel-ip-country') || 'IN', big = x => x.population || 0, top = list[0], near = list.filter(x => x.country_code === home && x.name.toLowerCase() === top.name.toLowerCase()).sort((a, b) => big(b) - big(a))[0];
  const g = near && !place.includes(',') && big(near) * 20 > big(top) ? near : top; return { name: [g.name, g.admin1, g.country].filter(Boolean).join(', '), lat: g.latitude, lon: g.longitude };
}
const day = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
async function openMeteo(p) {
  const w = await get('https://api.open-meteo.com/v1/forecast?' + new URLSearchParams({ latitude: p.lat.toFixed(3), longitude: p.lon.toFixed(3), current: 'temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m', hourly: 'temperature_2m,precipitation_probability,weather_code', daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,sunrise,sunset', timezone: 'auto', forecast_days: '7' }), { ms: 4000, keep: 600_000 });
  const c = w.current, h = w.hourly, d = w.daily, from = h.time.findIndex(t => t >= c.time.slice(0, 13)), next = []; for (let i = from; i >= 0 && i < from + 24 && i < h.time.length; i += 3) next.push(`${h.time[i].slice(11)} ${Math.round(h.temperature_2m[i])}°C ${WMO[h.weather_code[i]] || ''}, rain chance ${h.precipitation_probability[i] ?? '?'}%`);
  return { text: `Now (${c.time.replace('T', ' ')} local time): ${c.temperature_2m}°C, feels like ${c.apparent_temperature}°C, ${WMO[c.weather_code] || 'unknown sky'}, humidity ${c.relative_humidity_2m}%, wind ${c.wind_speed_10m} km/h, rain now ${c.precipitation} mm.\nNext 24 hours: ${next.join('; ')}.\nDays: ${d.time.map((t, i) => `${day(t)}: ${Math.round(d.temperature_2m_min[i])} to ${Math.round(d.temperature_2m_max[i])}°C, ${WMO[d.weather_code[i]] || ''}, rain chance ${d.precipitation_probability_max[i] ?? '?'}%, ${d.precipitation_sum[i]} mm`).join('; ')}.\nSunrise ${d.sunrise[0].slice(11)}, sunset ${d.sunset[0].slice(11)}.`, source: { title: 'Weather data by Open-Meteo.com', url: 'https://open-meteo.com/' } };
}
async function metNorway(p) {
  const w = await get(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${p.lat.toFixed(2)}&lon=${p.lon.toFixed(2)}`, { keep: 900_000 }), t = w.properties.timeseries, sky = x => (x?.summary?.symbol_code || '').replace(/_(day|night|polartwilight)$/, '').replace('partlycloudy', 'partly cloudy').replace('clearsky', 'clear sky').replace('lightrain', 'light rain').replace('heavyrain', 'heavy rain').replace('showers', ' showers');
  const now = t[0].data, i = now.instant.details, next = t.slice(1, 25).filter((_, k) => k % 3 === 2).map(x => `${x.time.slice(5, 16).replace('T', ' ')} UTC ${Math.round(x.data.instant.details.air_temperature)}°C ${sky(x.data.next_1_hours || x.data.next_6_hours)}`), days = {}; for (const x of t) { const d = days[x.time.slice(0, 10)] ??= { lo: 99, hi: -99, mm: 0, sky: '' }, a = x.data.instant.details.air_temperature; d.lo = Math.min(d.lo, a); d.hi = Math.max(d.hi, a); d.mm += x.data.next_1_hours?.details.precipitation_amount ?? x.data.next_6_hours?.details.precipitation_amount ?? 0; d.sky ||= sky(x.data.next_12_hours || x.data.next_6_hours); }
  return { text: `Forecast for this hour (${t[0].time} UTC): ${i.air_temperature}°C, ${sky(now.next_1_hours || now.next_6_hours)}, humidity ${i.relative_humidity}%, wind ${Math.round(i.wind_speed * 3.6)} km/h, rain ${now.next_1_hours?.details.precipitation_amount ?? 0} mm in the next hour.\nNext hours: ${next.join('; ')}.\nDays (UTC): ${Object.entries(days).slice(0, 7).map(([k, d]) => `${day(k)}: ${Math.round(d.lo)} to ${Math.round(d.hi)}°C, ${d.sky}, ${d.mm.toFixed(1)} mm`).join('; ')}.`, source: { title: 'Weather data from MET Norway', url: 'https://www.met.no/en' } };
}
export async function weather(place, req) {
  let p; try { p = await where(place, req); } catch { return { text: 'WEATHER: the weather service did not answer. Say that it could not be reached and to try again in a minute.' }; }
  if (!p) return { unknown: !!place, text: place ? `WEATHER: no place called "${place}" was found. Ask which city they mean.` : 'WEATHER: no city was given. Ask which city they mean.' };
  for (const f of [openMeteo, metNorway]) try { const w = await f(p); return { text: `LIVE WEATHER for ${p.name}${p.guess ? ' (guessed from their internet connection; name the city so they can correct it)' : ''}:\n${w.text}`, source: w.source }; } catch (e) { console.error('Weather:', f.name, e.message); }
  return { text: 'WEATHER: the weather services did not answer. Say that they could not be reached and to try again in a minute.' };
}

/* ---------- trains ---------- */
const rail = (path, keep) => get('https://api.railradar.in' + path, { headers: { authorization: 'Bearer ' + RAIL }, ms: 9000, keep });
const late = m => m == null ? 'delay not known' : m > 0 ? `${m} minutes late` : m < 0 ? `${-m} minutes early` : 'on time';
const st = x => x ? `${x.stationName} (${x.stationCode})` : '';
const clock = v => typeof v === 'number' ? `${String(Math.floor(v / 60) % 24).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}` : v ? String(v).replace(/^\d{4}-\d\d-\d\dT(\d\d:\d\d).*$/, '$1') : '';
export function trainText(d) {
  const c = d.currentLocation || {}, r = (d.route || []).filter(s => s.isHalt !== false), at = c.sequence ?? d.previousHalt?.sequence ?? 0, ahead = r.filter(s => s.sequence > at), stop = s => `${st(s)}${s.scheduledArrival ? `, scheduled ${clock(s.scheduledArrival)}` : ''}${s.expectedArrival ? `, expected ${clock(s.expectedArrival)}` : ''}${s.delayArrival != null ? `, ${late(s.delayArrival)}` : ''}${s.platform ? `, platform ${s.platform}` : ''}`, end = r.at(-1);
  return [`LIVE TRAIN STATUS: ${d.trainNumber} ${d.trainName || d.train?.name || ''}, started ${d.startDate}, from ${d.train?.source?.name || '?'} to ${d.train?.destination?.name || '?'}.`, `Status: ${d.status || 'unknown'}${d.isLive === false ? ' (not a live position, based on the timetable)' : ''}. Now ${c.status ? c.status.replace(/-/g, ' ') + ' ' : 'near '}${st(c) || 'an unknown place'}${c.distanceFromLastStationKm ? `, ${c.distanceFromLastStationKm} km past the last station` : ''}. ${late(c.delayMinutes ?? d.delayMinutes)}.`, d.nextHalt && `Next stop: ${st(d.nextHalt)}.`, ahead.length && `Stops ahead: ${ahead.slice(0, 6).map(stop).join('; ')}.`, end && ahead.length > 6 && `Last stop: ${stop(end)}.`, d.exceptions?.length && `Changes to this run: ${JSON.stringify(d.exceptions).slice(0, 400)}.`, `Last updated ${d.lastUpdatedAt || 'unknown'}. Mention how old this is, and that it is not official.`].filter(Boolean).join('\n');
}
export async function train({ number, name, date }) {
  const official = 'the official NTES site or app';
  if (!RAIL) return { text: `TRAINS: live train status is not switched on in this app yet. Say so in one line and suggest ${official}. Do not guess where the train is.` };
  try {
    if (!number) { const l = (await rail('/v1/lookup/search/trains?' + new URLSearchParams({ q: name, limit: '5' }), 86_400_000)).data || []; if (!l.length) return { text: `TRAINS: no train called "${name}" was found. Ask for the 5-digit train number.` }; const same = l.filter(x => x.name.toLowerCase() === name.toLowerCase()); if (l.length > 1 && same.length !== 1) return { text: `TRAINS: several trains match "${name}". Ask which one, listing: ${l.map(x => `${x.number} ${x.name} (${x.sourceName || x.source} to ${x.destName || x.dest})`).join('; ')}.` }; number = (same[0] || l[0]).number; }
    const d = (await rail(`/v1/trains/${number}/live?` + new URLSearchParams({ haltsOnly: 'true', ...(date && { date }) }), 60_000)).data; if (!d) throw new Error('empty');
    return { text: trainText(d), source: { title: 'Train status by RailRadar (not official)', url: `https://railradar.in/` } };
  } catch (e) {
    console.error('Train:', e.status || '', e.code || e.message);
    return { text: 'TRAINS: ' + ({ 404: `train ${number} was not found. Ask them to check the number.`, 422: `train ${number} does not start on that date. Ask for the day it left its first station.`, 401: 'the train service rejected the app’s key. Say the app owner needs to check it.', 403: 'the train service did not allow this request.', 429: `the free train limit is used up for now. Suggest ${official}.` }[e.status] || `the train service did not answer. Suggest trying again, or ${official}.`) + ' Do not guess where the train is.' };
  }
}
