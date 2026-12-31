// Checks that do not ask an AI: every sum in an answer is worked out again, and every figure is looked up in the text it should
// come from. A model can sound sure and be wrong; these cannot be talked into anything. What they cannot judge, they leave out.
import { calc } from './agent.mjs';
const NUM = '[₹$€£]?\\s?\\d[\\d,]*(?:\\.\\d+)?%?', OP = '\\s*(?:[+\\-−–×*/÷^]|x(?=\\s*[₹$€£\\d(]))\\s*', PART = `\\(*\\s?${NUM}\\s?\\)*`;
const SUM = new RegExp(`(?<![\\w.:,])(${PART}(?:${OP}${PART})+)\\s*(=|≈)\\s*[₹$€£]?\\s?([-−]?\\d[\\d,]*(?:\\.\\d+)?)(%?)`, 'g');
export const plainText = t => String(t).replace(/```[\s\S]*?(```|$)/g, ' ').replace(/`[^`\n]*`/g, ' ').replace(/\\(?:times|cdot)/g, '×').replace(/\\div/g, '÷').replace(/\\approx/g, '≈').replace(/\\[()[\]]|\*\*|\$\$|\\[,;! ]/g, '');
const n = s => +String(s).replace(/[,\s₹$€£%]/g, '').replace('−', '-'), places = s => (String(s).split('.')[1] || '').replace(/\D/g, '').length;
export function sums(text) {
  const t = plainText(text), out = []; for (const m of t.matchAll(SUM)) {
    const before = t.slice(Math.max(0, m.index - 6), m.index), after = t.slice(m.index + m[0].length); // only a part of a longer expression, or a unit that changes the size: not ours to judge
    if (/[+\-−–×*/÷^(=≈]\s*$|\dx\s*$/.test(before) || /^\s*[×*/÷^+]|^\s*[-−–]\s*\d|^\s*(lakh|lac|crore|million|billion|thousand|trillion|k|cr|mn|bn|[ap]m)\b|^[:\w]/i.test(after) && !/^\s*(k?g|km|m|cm|l|ml|hours?|h|min|s|rs|rupees)\b/i.test(after)) continue;
    let e = m[1].replace(/[₹$€£]/g, '').replace(/[−–]/g, '-').replace(/x/g, '*'); if (/[+-]\s*\(*[\d,.]+%/.test(e)) continue; const open = (e.match(/\(/g) || []).length, close = (e.match(/\)/g) || []).length; if (open !== close) continue; // "100 - 20%" means different things to different people
    let v; try { v = calc(e); } catch { continue; } const said = n(m[3]), d = places(m[3]), slack = Math.max(10 ** -d * 1.01, m[2] === '≈' ? Math.abs(v) * .03 : 0), near = x => Math.abs(x - said) <= (Number.isInteger(x) && !d && m[2] === '=' ? 1e-6 : slack);
    const ok = m[4] ? near(v * 100) || near(v) : near(v); out.push({ sum: m[0].replace(/\s+/g, ' ').replace(/,\s*$/, '').trim().slice(0, 80), ok, right: ok ? undefined : +(m[4] ? v * 100 : v).toPrecision(10) });
  } return out.slice(0, 60);
}
export const wrongSums = text => sums(text).filter(x => !x.ok);

/* ---------- figures that are in no source ---------- */
const FIG = /(?<![\w.])\d[\d,]*(?:\.\d+)?/g, SCALE = [1, 1e3, 1e5, 1e6, 1e7, 1e9, 1e-3, 1e-5, 1e-6, 1e-7, 1e-9, 100, .01];
export function unfounded(answer, ...from) { // figures and links of the answer that none of the texts has, also not rounded or in lakhs instead of rupees
  const src = from.join('\n'), have = [...new Set((src.match(FIG) || []).map(n))].filter(Number.isFinite), t = plainText(answer).replace(/\[\d+(?:,\s*\d+)*\]/g, ' ').replace(/^\s*\d+[.)]\s/gm, ' '), good = new Set(sums(t).filter(x => x.ok).map(x => n(x.sum.split(/[=≈]/).pop()))), miss = [];
  for (const m of t.replace(/https?:\/\/\S+/g, ' ').matchAll(FIG)) { const v = n(m[0]), d = places(m[0]); if (!Number.isFinite(v) || Number.isInteger(v) && v <= 12 || good.has(v)) continue; if (!have.some(h => SCALE.some(k => Math.abs(h * k - v) <= .5 * 10 ** -d + 1e-9 && (k === 1 || h * k >= 1) || k === 1 && v >= 1000 && Math.abs(h - v) / v < .006))) miss.push(m[0].replace(/,$/, '')); }
  const links = [...String(answer).matchAll(/https?:\/\/[^\s)\]>"'`]+/g)].map(m => m[0].replace(/[.,;:!?*]+$/, '')).filter(u => !src.includes(u.replace(/\/$/, '')));
  return { figures: [...new Set(miss)].slice(0, 6), links: [...new Set(links)].slice(0, 4) };
}
// A report with numbered sources: each number must point to a source that exists.
export const badCites = (text, count) => [...new Set([...String(text).matchAll(/\[(\d{1,3}(?:,\s*\d{1,3})*)\]/g)].flatMap(m => m[1].split(',').map(Number)).filter(i => i < 1 || i > count))].slice(0, 6);

/* ---------- which questions deserve more work ---------- */
const COUNT = /\b(how (?:many|much|long|far|old|fast)|calculate|compute|solve|total|average|mean|median|percent(?:age)?|discount|interest|emi|ratio|proportion|probability|chances?|speed|distance|area|volume|profit|loss|remainder|equation|integral|derivative|simplify|evaluate|split|each|per)\b|%/i, LOGIC = /\b(prove|puzzle|riddle|logic(?:al)?|deduce|if and only if|knights? and knaves?|who is (?:the )?(?:oldest|youngest|tallest|shortest|lying)|always (?:lies|tells)|sits? (?:next|opposite)|older than|taller than|next (?:number|term)|sequence)\b/i;
export const isHard = q => { const t = String(q); if (t.length < 12 || t.length > 6000 || /```/.test(t)) return false; const figures = (t.match(/\d[\d,.]*/g) || []).length; return LOGIC.test(t) || figures >= 2 && COUNT.test(t) || /\d\s*[+×*/÷^]\s*\d.*[+\-×*/÷^]\s*\d/.test(t); };
export const readJson = t => { const s = String(t), a = s.indexOf('{'), b = s.lastIndexOf('}'); try { return JSON.parse(s.slice(a, b + 1)); } catch { return null; } };
