// The greeting on the home screen: by the clock of the person's own device, with a random line each visit.
export const LINES = {
  midnight: ['Hello, night owl 🦉', 'Still up, legend?', 'Midnight mode: on 🌙', 'Vampire hours 🧛', 'Batman shift 🦇', 'Sleep is loading… 😴', 'The moon says hi 🌚', 'Ghosts are asleep. You?', '404: sleep not found', 'Chai o’clock ☕'],
  dawn: ['Dawn patrol 🌅', 'Up before the sun?', 'Hello, early bird 🐦', 'Beat the rooster 🐓', 'Fresh dawn, fresh brain', 'The sun is loading… 🌄'],
  morning: ['Good morning ☀️', 'Rise and shine 🌞', 'Morning, superstar', 'Brain booting up… ☕', 'Fresh day, who dis?', 'Hello, sunshine 🌻'],
  afternoon: ['Good afternoon', 'Post-lunch survivor 🍛', 'Nap or conquer? 😏', 'Afternoon, champion', 'Halfway hero 💪', 'Sun is flexing 😎'],
  evening: ['Good evening', 'Golden hour vibes 🌇', 'Snack time, boss? 🍿', 'Evening, rockstar 🎸', 'Main character hour ✨', 'Chai and chill? ☕'],
  night: ['Night mode: on 🌙', 'Hello, stargazer ✨', 'One last quest? 🎮', 'Late show begins 🎬', 'Moonlight club 🌜', 'Night shift, boss? 😎'],
};
export const slot = h => h < 5 ? 'midnight' : h < 6 ? 'dawn' : h < 12 ? 'morning' : h < 17 ? 'afternoon' : h < 21 ? 'evening' : 'night';
// The name goes before the closing mark or picture: "Still up, legend?" → "Still up, legend, Asha?"
export const withName = (line, name) => { if (!name) return line; const [, text, end] = /^(.*?)((?:…|\?)?(?:\s*\p{Extended_Pictographic}\uFE0F?)*)$/u.exec(line); return `${text}, ${name}${end}`; };
let now = '', line = '';
export function greeting(name = '', h = new Date().getHours()) { // one line for as long as that part of the day lasts, never the same twice in a row
  const s = slot(h); if (s !== now) { let last = ''; try { last = localStorage.getItem('hi') || ''; } catch {} const all = LINES[s].filter(x => x !== last); now = s; line = all[Math.random() * all.length | 0]; try { localStorage.setItem('hi', line); } catch {} }
  return withName(line, name);
}
// What stands on the home screen: the festival wish while its show plays, otherwise the greeting. The first name is kept on the device until they sign out, so it is there at once.
const KEY = 'jaskai-name'; let wish = '', who = ''; try { who = localStorage.getItem(KEY) || ''; } catch {}
export const text = () => wish ? wish + (who ? ', ' + who : '') : greeting(who);
export const call = name => { who = String(name || '').trim().split(/\s+/)[0]; try { who ? localStorage.setItem(KEY, who) : localStorage.removeItem(KEY); } catch {} return text(); };
export const setWish = w => { const changed = wish !== w; wish = w; return changed; };
