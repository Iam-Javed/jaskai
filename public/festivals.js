// Which Indian festival is it? Pure data and one function, no page code, so it can be tested.
// Moving dates (yymmdd) were calculated from sun and moon positions for Delhi and checked against published 2025 to 2028
// calendars. Regions and moon sightings can differ by a day.
const MOVING = {
  holi: '260304 270322 280311 290301 300320 310309 320327 330316 340305 350324 360312',
  ugadi: '260319 270407 280327 290414 300403 310324 320411 330331 340321 350409 360328',
  rakhi: '260828 270817 280805 290824 300813 310803 320821 330810 340829 350818 360806',
  janmashtami: '260904 270825 280813 290901 300821 310810 320828 330817 340905 350826 360815',
  onam: '260826 270912 280901 290822 300909 310830 320820 330907 340828 350818 360903',
  ganesh: '260914 270904 280823 290911 300901 310920 320908 330828 340916 350905 360824',
  navratri: '261011 270930 280919 291008 300928 311017 321005 330924 341013 351002 360920',
  dussehra: '261020 271009 280927 291016 301006 311025 321014 331003 341022 351011 360929',
  diwali: '261108 271029 281017 291105 301026 311114 321102 331022 341110 351030 361018',
  gurpurab: '261124 271114 281102 291121 301110 311128 321117 331106 341125 351115 361103',
  ramzan: '260219 270209 280129 290117 300106 301227 311217 321205 331124 341113 351102 361022',
  eid: '260321 270310 280227 290215 300205 310125 320115 330104 331224 341213 351202 361120',
  bakrid: '260528 270517 280506 290425 300414 310403 320323 330313 340302 350220 360209',
};
// Only real festival days change the look; every other day is the normal app. before and after: the other days that belong
// to the festival itself, such as Christmas Eve, the days of Pongal, or Dhanteras to Bhai Dooj around Diwali.
export const FESTIVALS = {
  newyear: { on: '0101', before: 1, after: 0, hi: 'Happy New Year' },
  sankranti: { on: '0114', before: 1, after: 2, hi: 'Happy Pongal & Sankranti' },
  republic: { on: '0126', before: 0, after: 0, hi: 'Happy Republic Day' },
  holi: { before: 1, after: 0, hi: 'Happy Holi' },
  ugadi: { before: 0, after: 0, hi: 'Happy Ugadi & Gudi Padwa' },
  ramzan: { before: 0, after: 29, hi: 'Ramzan Mubarak' }, // the whole month, until Eid. Other festivals inside it still get their days
  eid: { before: 0, after: 1, hi: 'Eid Mubarak' },
  vishu: { on: '0414', before: 0, after: 0, hi: 'Happy Baisakhi, Vishu & Puthandu' },
  bakrid: { before: 0, after: 1, hi: 'Eid al-Adha Mubarak' },
  independence: { on: '0815', before: 0, after: 0, hi: 'Happy Independence Day' },
  rakhi: { before: 0, after: 0, hi: 'Happy Raksha Bandhan' },
  janmashtami: { before: 0, after: 0, hi: 'Happy Janmashtami' },
  onam: { before: 1, after: 0, hi: 'Happy Onam' },
  ganesh: { before: 0, after: 9, hi: 'Happy Ganesh Chaturthi' },
  navratri: { before: 0, after: 8, hi: 'Happy Navratri' },
  dussehra: { before: 0, after: 0, hi: 'Happy Dussehra' },
  diwali: { before: 2, after: 2, hi: 'Happy Diwali' },
  gurpurab: { before: 0, after: 0, hi: 'Happy Gurpurab' },
  christmas: { on: '1225', before: 1, after: 0, hi: 'Merry Christmas' },
};
// Other names people use, for ?festival=
const ALSO = { ramadan: 'ramzan', ramadhan: 'ramzan', ramjan: 'ramzan', eidulfitr: 'eid', eidalfitr: 'eid', idulfitr: 'eid', ramzaneid: 'eid', eidmubarak: 'eid', eidaladha: 'bakrid', eiduladha: 'bakrid', bakrideid: 'bakrid', bakraeid: 'bakrid', pongal: 'sankranti', makarsankranti: 'sankranti', lohri: 'sankranti', bihu: 'vishu', baisakhi: 'vishu', vaisakhi: 'vishu', puthandu: 'vishu', tamilnewyear: 'vishu', gudipadwa: 'ugadi', yugadi: 'ugadi', rakshabandhan: 'rakhi', krishnajanmashtami: 'janmashtami', krishnashtami: 'janmashtami', ganeshchaturthi: 'ganesh', vinayakachavithi: 'ganesh', vinayakachaturthi: 'ganesh', navaratri: 'navratri', durgapuja: 'navratri', dasara: 'dussehra', dasera: 'dussehra', vijayadashami: 'dussehra', deepavali: 'diwali', deepawali: 'diwali', dhanteras: 'diwali', gurunanakjayanti: 'gurpurab', xmas: 'christmas', newyears: 'newyear', republicday: 'republic', independenceday: 'independence' };
export function byName(name) { const n = String(name || '').toLowerCase().replace(/[^a-z]/g, ''), id = Object.hasOwn(FESTIVALS, n) ? n : Object.hasOwn(ALSO, n) ? ALSO[n] : null; return id && { id, hi: FESTIVALS[id].hi }; }
const DAY = 86_400_000, utc = s => Date.UTC(2000 + +s.slice(0, 2), +s.slice(2, 4) - 1, +s.slice(4, 6));
// The day in India, wherever the phone is.
export const indiaDay = (now = Date.now()) => Math.floor((+now + 19_800_000) / DAY) * DAY;
export const lastMoving = () => MOVING.diwali.split(' ').at(-1);
// The festival whose main day is closest wins, so two festivals in one week follow each other.
// When two share the same day (Bakrid and Baisakhi in 2030), they take turns every 3 hours.
export function festivalOn(now) {
  const today = indiaDay(now), y = new Date(today).getUTCFullYear() % 100; let best = [];
  for (const [id, f] of Object.entries(FESTIVALS)) for (const d of f.on ? [y - 1, y, y + 1].map(n => String(n).padStart(2, '0') + f.on) : MOVING[id].split(' ')) {
    const off = (today - utc(d)) / DAY; if (off < -f.before || off > f.after) continue; const far = Math.abs(off) - (off < 0 ? .1 : 0); if (!best.length || far < best[0].far) best = [{ id, hi: f.hi, far }]; else if (far === best[0].far) best.push({ id, hi: f.hi, far });
  }
  const f = best[Math.floor((+(now ?? Date.now()) + 19_800_000) / 10_800_000) % best.length]; return f ? { id: f.id, hi: f.hi } : null;
}
// Names of the festivals whose main day is today in India, without the days around them.
export function festivalsToday(now) {
  const today = indiaDay(now), y = String(new Date(today).getUTCFullYear() % 100).padStart(2, '0');
  return Object.entries(FESTIVALS).filter(([id, f]) => (f.on ? [y + f.on] : MOVING[id].split(' ')).some(d => utc(d) === today)).map(([, f]) => f.hi.replace(/^(Happy|Merry) | Mubarak$/g, ''));
}
