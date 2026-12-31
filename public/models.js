// The models a person can download for their own device, what they need, and how much of a chat fits into them. Exact versions, so a file can never change unnoticed.
const MB = 1e6, HF = (repo, rev, f) => `https://huggingface.co/${repo}/resolve/${rev}/${f}`;
export const MODELS = [
  { id: 'light', name: 'Light', what: 'Short answers, rewriting, simple questions. It makes mistakes often', weights: 'Qwen3.5 0.8B', size: 532517120, ram: 1.3, mem: 3, url: HF('unsloth/Qwen3.5-0.8B-GGUF', '6ab461498e2023f6e3c1baea90a8f0fe38ab64d0', 'Qwen3.5-0.8B-Q4_K_M.gguf') },
  { id: 'better', name: 'Better', what: 'Clearer answers and simple code. Still far below the online AI', weights: 'Qwen3.5 2B', size: 1280835840, ram: 2.4, mem: 7, url: HF('unsloth/Qwen3.5-2B-GGUF', 'f6d5376be1edb4d416d56da11e5397a961aca8ae', 'Qwen3.5-2B-Q4_K_M.gguf') },
];
export const gb = n => n >= 1e9 ? (n / 1e9).toFixed(2) + ' GB' : Math.round(n / MB) + ' MB';
// What this device can do with a model. Browsers tell little, so it is a guess, and says so.
export function verdict(m, d) {
  if (!d.wasm) return { ok: false, tone: 'no', text: 'This browser is too old to run a model.' };
  if (d.free != null && d.free < m.size * 1.15) return { ok: false, tone: 'no', text: `Not enough free storage: it needs ${gb(m.size * 1.15)}, the browser may use ${gb(Math.max(0, d.free))}.` };
  if (d.mem && d.mem < m.mem) return { ok: false, tone: 'no', text: `This device has about ${d.mem} GB of memory. It would probably stop in the middle.` };
  if (!d.gpu && m.id !== 'light') return { ok: false, tone: 'no', text: 'Needs WebGPU, which this browser does not offer. On the processor alone it would be too slow.' };
  if (d.gpu && d.buffer && d.buffer < 256 * MB) return { ok: m.id === 'light', tone: m.id === 'light' ? 'slow' : 'no', text: 'The graphics chip gives a browser too little memory for this model.' };
  if (!d.gpu) return { ok: true, tone: 'slow', text: 'Works, but slowly: there is no WebGPU here, so only the processor is used.', speed: d.phone ? '1 to 5' : '3 to 12' };
  if (d.phone) return m.id === 'light' ? { ok: true, tone: 'fair', text: 'Should work on a newer phone. It uses battery and warms the phone.', speed: '5 to 20' } : { ok: true, tone: 'slow', text: 'Only for strong phones. The page may close if memory runs out.', speed: '2 to 10' };
  return { ok: true, tone: 'good', text: 'Should work well here.', speed: m.id === 'light' ? '20 to 80' : '8 to 40' };
}
export const size = t => { let a = 0, o = 0; for (const c of t) c.charCodeAt(0) < 128 ? a++ : o++; return a / 3.6 + o * 1.3; }; // tokens, roughly. Indian scripts need many more
export function fit(messages, room) { const last = messages.at(-1); let c = last.content; if (size(c) > room) { const k = room / size(c); c = c.slice(0, Math.floor(c.length * k * .7)) + '\n[…]\n' + c.slice(-Math.floor(c.length * k * .25)); } let left = room - size(c); const keep = [{ role: last.role, content: c }]; for (let i = messages.length - 2; i > 0; i -= 2) { const s = size(messages[i].content) + size(messages[i - 1].content) + 12; if (s > left) break; left -= s; keep.unshift(messages[i - 1], messages[i]); } return keep; }
