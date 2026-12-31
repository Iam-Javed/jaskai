// Documents a person adds, and finding the right passages in them (RAG). A file becomes short pieces, each piece gets an
// embedding, and a question brings back the pieces that fit best by meaning and by words. The text is stored encrypted.
import { inflateRawSync } from 'node:zlib';
import { randomUUID } from 'node:crypto';
import { Binary } from 'mongodb';
import { Bad } from './http.mjs';
import { col } from './db.mjs';
import { embed, near } from './embed.mjs';
import { seal, unseal } from './connect.mjs';
export const LIMIT = { docs: 25, pieces: 700, all: 30_000, bytes: 4_300_000 }; // all: for everyone together, about 40 MB, so the free database stays small

/* ---------- files to text ---------- */
function unzip(b, name) { // one entry of a zip file, such as the text part of a Word document
  let e = b.length - 22; while (e >= 0 && b.readUInt32LE(e) !== 0x06054b50) e--; if (e < 0) return null; let p = b.readUInt32LE(e + 16);
  for (let i = b.readUInt16LE(e + 10); i > 0 && p + 46 < b.length && b.readUInt32LE(p) === 0x02014b50; i--) { const how = b.readUInt16LE(p + 10), size = b.readUInt32LE(p + 20), n = b.readUInt16LE(p + 28), at = b.readUInt32LE(p + 42);
    if (b.toString('utf8', p + 46, p + 46 + n) === name) { const s = at + 30 + b.readUInt16LE(at + 26) + b.readUInt16LE(at + 28), d = b.subarray(s, s + size); return how === 8 ? inflateRawSync(d, { maxOutputLength: 30e6 }) : d; } p += 46 + n + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32); } return null;
}
// An Excel workbook as text: each sheet by its name, one line for each row. Formulas give their last result.
const plain = x => x.replace(/<rPh[\s\S]*?<\/rPh>/g, '').replace(/<[^>]+>/g, '').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Math.min(+n, 0x10ffff))).replace(/&(amp|lt|gt|quot|apos);/g, (_, k) => ENT[k]), DATE = n => new Date(Math.round((n - 25569) * 86_400_000)).toISOString().replace(/T00:00:00.000Z$/, '').slice(0, 16).replace('T', ' ');
export function sheets(b) {
  const file = n => unzip(b, n)?.toString('utf8') || '', book = file('xl/workbook.xml'); if (!book) throw 0; const words = [...file('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => plain(m[1])), rel = Object.fromEntries([...file('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\b[^>]*>/g)].map(([r]) => [/\bId="([^"]+)"/.exec(r)?.[1], /\bTarget="([^"]+)"/.exec(r)?.[1]]));
  const style = file('xl/styles.xml'), own = new Set([...style.matchAll(/<numFmt\b[^>]*numFmtId="(\d+)"[^>]*formatCode="([^"]*)"/g)].filter(m => /[dy]/i.test(m[2].replace(/&quot;.*?&quot;|\[[^\]]*\]/g, ''))).map(m => +m[1])), days = [...(/<cellXfs[\s\S]*?<\/cellXfs>/.exec(style)?.[0] || '').matchAll(/<xf\b[^>]*numFmtId="(\d+)"/g)].map(m => +m[1] >= 14 && +m[1] <= 17 || +m[1] === 22 || own.has(+m[1]));
  const col = r => [.../^[A-Z]+/.exec(r)[0]].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1; let out = '';
  for (const [tag] of book.matchAll(/<sheet\b[^>]*>/g)) { const at = rel[/r:id="([^"]+)"/.exec(tag)?.[1]], x = at && file(at.startsWith('/') ? at.slice(1) : 'xl/' + at); if (!x) continue; out += `[sheet ${plain(/\bname="([^"]*)"/.exec(tag)?.[1] || '')}]\n`;
    for (const [, row] of x.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) { const line = []; for (const [, a, v = ''] of row.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) { const r = /\br="([A-Z]+\d+)"/.exec(a)?.[1], i = r ? col(r) : line.length; if (i > 200) continue; const t = /\bt="(\w+)"/.exec(a)?.[1], n = plain(/<v>([\s\S]*?)<\/v>/.exec(v)?.[1] || ''); line[i] = t === 's' ? words[+n] ?? '' : t === 'inlineStr' ? plain(v) : t === 'b' ? n === '1' ? 'yes' : 'no' : n && (!t || t === 'n') && days[+/\bs="(\d+)"/.exec(a)?.[1]] && +n > 0 && +n < 2_958_466 ? DATE(+n) : n; }
      if (line.some(Boolean)) out += Array.from(line, c => c ?? '').join(' | ').replace(/( \| )+$/, '') + '\n'; if (out.length > 3e6) throw new Bad(413, 'That workbook is too large. Save the sheet you need as a CSV file.'); } out += '\n'; }
  return out;
}
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
export async function read(name, bytes) {
  const ext = name.toLowerCase().split('.').pop(); let t = '';
  try {
    if (ext === 'pdf') { const { extractText, getDocumentProxy } = await import('unpdf'), pdf = await getDocumentProxy(new Uint8Array(bytes)); if (pdf.numPages > 400) throw new Bad(413, 'That PDF has more than 400 pages. Add a smaller part.'); t = (await extractText(pdf, { mergePages: false })).text.map((x, i) => `[page ${i + 1}]\n${x}`).join('\n\n'); if (t.replace(/\[page \d+\]|\s/g, '').length < 40) throw new Bad(400, 'This PDF holds only pictures of pages, so there is no text to read.'); }
    else if (ext === 'docx') { const x = unzip(Buffer.from(bytes), 'word/document.xml'); if (!x) throw 0; t = x.toString('utf8').replace(/<w:tab\/>/g, '\t').replace(/<w:br[^>]*>/g, '\n').replace(/<\/w:tc>/g, ' | ').replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '').replace(/&(amp|lt|gt|quot|apos);/g, (_, k) => ENT[k]); }
    else if (ext === 'pptx') { const b = Buffer.from(bytes), say = x => x ? [...x.toString('utf8').matchAll(/<a:p\b[^>]*>([\s\S]*?)<\/a:p>/g)].map(m => plain([...m[1].matchAll(/<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>|<a:br\s*\/?>/g)].map(r => r[1] ?? '\n').join(''))).filter(x => x.trim()).join('\n') : ''; for (let i = 1; i <= 500; i++) { const x = unzip(b, `ppt/slides/slide${i}.xml`); if (!x) break; const rel = unzip(b, `ppt/slides/_rels/slide${i}.xml.rels`)?.toString('utf8') || '', note = /notesSlides\/(notesSlide\d+\.xml)/.exec(rel)?.[1], n = note ? say(unzip(b, 'ppt/notesSlides/' + note)).replace(/^\d+$/gm, '').trim() : ''; t += `[slide ${i}]\n${say(x)}${n ? `\nSpeaker notes: ${n}` : ''}\n\n`; if (t.length > 3e6) break; } if (!t) throw 0; if (!t.replace(/\[slide \d+\]|\s/g, '')) throw new Bad(400, 'These slides hold only pictures, so there is no text to read.'); }
    else if (ext === 'xlsx') t = sheets(Buffer.from(bytes));
    else if (/^(txt|md|csv|tsv|json|ya?ml|log|xml|html?|js|ts|py|java|go|sh|tf|sql|ini|conf|properties)$/.test(ext)) { t = new TextDecoder('utf-8').decode(bytes); if (/^html?$/.test(ext)) t = t.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' '); }
    else throw new Bad(400, 'Add a PDF, Word (.docx), Excel (.xlsx), PowerPoint (.pptx), text, CSV or code file.');
  } catch (e) { if (e instanceof Bad) throw e; throw new Bad(400, 'That file could not be read. It may be damaged or locked with a password.'); }
  return t.replace(/\r/g, '').replace(/[\u0000-\u0008\u000b-\u001f\ufffd]/g, '').replace(/[ \t]{3,}/g, '  ').replace(/\n{3,}/g, '\n\n').trim();
}
export function pieces(text, size = 340, lap = 60) { // cut at paragraphs and sentences, with a little overlap so nothing falls between two pieces
  const out = []; let i = 0; while (i < text.length) { let j = Math.min(text.length, i + size); if (j < text.length) { const w = text.slice(i, j), k = Math.max(w.lastIndexOf('\n\n'), w.lastIndexOf('. ') + 1, w.lastIndexOf('\n')); j = i + (k > size * .5 ? k : w.lastIndexOf(' ') > size * .5 ? w.lastIndexOf(' ') : size); } const p = text.slice(i, j).trim(); if (p.length > 20) out.push(p); if (j >= text.length) break; i = Math.max(i + 1, j - lap); } return out;
}

/* ---------- storing ---------- */
const read1 = (box, id) => { try { return unseal(box, id); } catch { return ''; } }; // empty when the app's own key has changed
const memo = new Map(), forget = uid => memo.delete(uid);
export const list = async uid => (await (await col('docs')).find({ uid }).sort({ at: -1 }).toArray()).map(d => ({ id: d._id, name: read1(d.name, d._id) || 'Unreadable, remove it', n: d.n, done: d.done, at: d.at }));
export async function add(uid, name, bytes) {
  name = String(name || 'file').replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(-120); if (!bytes.byteLength || bytes.byteLength > LIMIT.bytes) throw new Bad(413, 'Files can be up to 4 MB.');
  const docs = await col('docs'), chunks = await col('chunks'); if (await docs.countDocuments({ uid }) >= LIMIT.docs) throw new Bad(409, `You can keep ${LIMIT.docs} documents. Remove one first.`);
  const p = pieces(await read(name, bytes)), cut = p.length > LIMIT.pieces, list = p.slice(0, LIMIT.pieces); if (!list.length) throw new Bad(400, 'There is no text in that file.');
  if (await chunks.estimatedDocumentCount() + list.length > LIMIT.all) throw new Bad(507, 'The space for documents is full. The app owner can make room.');
  const id = randomUUID(); await docs.insertOne({ _id: id, uid, name: seal(name, id), n: list.length, done: 0, at: new Date() });
  await chunks.insertMany(list.map((t, i) => ({ _id: `${id}:${i}`, uid, doc: id, i, box: seal(t, `${id}:${i}`) }))); forget(uid); return { id, n: list.length, cut };
}
// Embeddings take time, so the page asks for them a few at a time and shows the progress.
export async function index(uid, id) {
  const docs = await col('docs'), chunks = await col('chunks'), d = await docs.findOne({ _id: String(id), uid }); if (!d) throw new Bad(404, 'That document is gone.');
  const todo = await chunks.find({ uid, doc: d._id, v: { $exists: false } }).sort({ i: 1 }).limit(40).toArray(); if (todo.length) { const v = await embed(todo.map(c => unseal(c.box, c._id))); await chunks.bulkWrite(todo.map((c, i) => ({ updateOne: { filter: { _id: c._id }, update: { $set: { v: new Binary(Buffer.from(v[i].buffer)) } } } }))); }
  const done = d.n - await chunks.countDocuments({ uid, doc: d._id, v: { $exists: false } }); await docs.updateOne({ _id: d._id }, { $set: { done } }); forget(uid); return { n: d.n, done };
}
export async function drop(uid, id) { await (await col('chunks')).deleteMany({ uid, doc: String(id) }); await (await col('docs')).deleteOne({ _id: String(id), uid }); forget(uid); }

/* ---------- finding ---------- */
const STOP = new Set('the a an and or of to in on for is are was were be with that this it as at by from my your our we you i do does did how what when where which who why can could should would will about tell me please any there have has had not'.split(' '));
const terms = t => (t.toLowerCase().match(/[\p{L}\p{M}\p{N}]{2,}/gu) || []).filter(w => !STOP.has(w)).map(w => w.length > 4 ? w.replace(/(ing|ed|es|s)$/, '') : w);
export function byWords(q, texts) { // BM25: rare words that appear often in a short text count most
  const ts = texts.map(terms), avg = ts.reduce((n, t) => n + t.length, 0) / (ts.length || 1) || 1, qs = [...new Set(terms(q))], df = new Map(qs.map(w => [w, ts.filter(t => t.includes(w)).length]));
  return ts.map(t => qs.reduce((s, w) => { const f = t.filter(x => x === w).length, n = df.get(w); return f ? s + Math.log(1 + (ts.length - n + .5) / (n + .5)) * f * 2.2 / (f + 1.2 * (.25 + .75 * t.length / avg)) : s; }, 0));
}
async function shelf(uid) { // one person's pieces, kept in memory for 5 minutes
  const h = memo.get(uid); if (h && h.until > Date.now()) return h; const docs = await list(uid), names = new Map(docs.map(d => [d.id, d.name])), rows = docs.length ? await (await col('chunks')).find({ uid, v: { $exists: true } }).sort({ doc: 1, i: 1 }).toArray() : [];
  const s = { docs, until: Date.now() + 300_000, rows: rows.map(c => ({ doc: names.get(c.doc) || 'document', id: c.doc, i: c.i, text: read1(c.box, c._id), v: new Int8Array(Uint8Array.from(c.v.buffer).buffer) })) }; if (memo.size > 40) memo.clear(); memo.set(uid, s); return s;
}
export const has = async uid => (await shelf(uid)).rows.length > 0;
export async function find(uid, q, { k = 5, room = 5000, sure = 0 } = {}) {
  const { rows, docs } = await shelf(uid); if (!rows.length) return { text: '', docs: [], best: 0 };
  const [e] = await embed([q.slice(0, 1000)]), m = rows.map(r => near(e, r.v)), w = byWords(q, rows.map(r => r.text)), order = s => s.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).map(x => x[1]), score = new Float64Array(rows.length);
  order(m).slice(0, 40).forEach((i, r) => { score[i] += 1 / (20 + r); }); order(w).slice(0, 40).forEach((i, r) => { if (w[i] > 0) score[i] += 1 / (20 + r); }); // both lists vote
  // Words count too: most of the question's own words together in one passage is as good a sign as the meaning.
  const qs = [...new Set(terms(q))], cover = qs.length > 1 ? Math.max(...rows.map(r => { const t = new Set(terms(r.text)); return qs.filter(x => t.has(x)).length / qs.length; })) : 0;
  const best = Math.max(...m, cover >= .6 ? .5 : 0), named = docs.some(d => { const n = d.name.toLowerCase().replace(/\.\w+$/, ''); return n.length > 3 && q.toLowerCase().includes(n); }); if (best < sure && !named) return { text: '', docs: [], best };
  const got = new Set(order([...score]).slice(0, k)); for (const i of [...got].slice(0, 2)) for (const j of [i - 1, i + 1]) if (rows[j]?.id === rows[i].id) got.add(j); // with what stands around the best two
  const top = [...got].sort((a, b) => rows[a].doc.localeCompare(rows[b].doc) || rows[a].i - rows[b].i); let text = ''; const used = new Set(); for (const i of top) { const s = `[${rows[i].doc}, part ${rows[i].i + 1}]\n${rows[i].text}\n\n`; if (text.length + s.length > room) break; text += s; used.add(rows[i].doc); } return { text: text.trim(), docs: [...used], best };
}

/* ---------- comparing two documents ---------- */
// Code finds what is different, statement by statement, so nothing is missed because a model did not notice it. The model only explains.
export const glue = list => list.reduce((t, p) => { if (!t) return p; for (let k = Math.min(90, p.length, t.length); k > 8; k--) if (t.endsWith(p.slice(0, k))) return t + p.slice(k); return t + '\n' + p; }, '');
const states = t => t.replace(/\[(?:page|slide|sheet)[^\]]*\]/g, '\n').split(/\n+|(?<=[.!?;])\s+(?=[\p{Lu}\d"“(])/u).map(x => x.replace(/\s+/g, ' ').trim()).filter(x => x.length > 2), key = x => x.toLowerCase().replace(/[^\p{L}\p{M}\p{N}%₹$€£.,-]+/gu, ' ').replace(/[.,-]+(?=\s|$)/g, '').trim(), bagOf = x => new Set(key(x).split(' '));
export function differences(a, b) {
  const A = states(a), B = states(b), ka = new Set(A.map(key)), kb = new Set(B.map(key)), onlyA = [...new Set(A.filter(x => !kb.has(key(x))))], onlyB = [...new Set(B.filter(x => !ka.has(key(x))))], changed = [], used = new Set();
  const rest = onlyA.slice(0, 1500).filter(x => { const p = bagOf(x); let best = 0, at = -1; onlyB.slice(0, 1500).forEach((y, i) => { if (used.has(i)) return; const q = bagOf(y); let n = 0; for (const w of p) if (q.has(w)) n++; const s = n / Math.max(p.size, q.size); if (s > best) { best = s; at = i; } }); if (best < .5) return true; used.add(at); changed.push([x, onlyB[at]]); return false; });
  return { same: A.filter(x => kb.has(key(x))).length, changed, onlyA: rest, onlyB: onlyB.filter((_, i) => !used.has(i)) };
}
export async function pair(uid, ids) {
  const out = []; for (const id of ids) { const d = await (await col('docs')).findOne({ _id: String(id), uid }); if (!d) throw new Bad(404, 'One of the documents is gone.'); const c = await (await col('chunks')).find({ uid, doc: d._id }).sort({ i: 1 }).toArray(); out.push({ name: read1(d.name, d._id) || 'document', text: glue(c.map(x => read1(x.box, x._id))) }); } return out;
}
