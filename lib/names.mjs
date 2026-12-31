// Names people can read: the version of JaskAi and of the AI models behind it.
import pkg from '../package.json' with { type: 'json' };
// Two different numbers. VERSION is the Git tag of a build and changes with every small fix. RELEASE is what people see: "JaskAi 3".
// It changes only when JaskAi becomes something clearly new, by hand, in package.json.
export const VERSION = pkg.version, RELEASE = pkg.release;
const WORD = { gpt: 'GPT', oss: 'OSS', tts: 'TTS', ai: 'AI' }, cap = w => WORD[w] || (/^\d+b$/.test(w) ? w.toUpperCase() : /^v\d/.test(w) ? w : w[0].toUpperCase() + w.slice(1));
// gemini-3.5-flash-lite: Gemini 3.5 Flash-Lite. openai/gpt-oss-120b: GPT-OSS 120B. claude-sonnet-5-6: Claude Sonnet 5.6.
export function niceName(id) {
  const s = String(id || '').replace(/^models\//, '').split('/').pop().replace(/-(?:preview|latest)$/, '').replace(/-20\d{6}$/, ''); if (!s) return ''; if (s === 'chat') return 'GPT Instant';
  return s.replace(/(\d)-(\d{1,2})(?=-|$)/, '$1.$2').split('-').filter(Boolean).map(cap).join(' ').replace('Flash Lite', 'Flash-Lite').replace('GPT OSS', 'GPT-OSS').replace(/^GPT (\d)/, 'GPT-$1');
}

// What people see. JaskAi's engine has a name of its own and picks a model of another company for each question. The app says
// so honestly when somebody asks what it is built on; the full list of services is under Settings, "Where your data goes".
export const ENGINE = { best: `Jask Prime ${RELEASE}`, fast: `Jask Swift ${RELEASE}`, voice: `Jask Voice ${RELEASE}`, vision: `Jask Vision ${RELEASE}`, max: `Jask Max ${RELEASE}` };
// The roles of JaskAi's own engine: open-weight models on the owner's computer. The names say what a model does here, not who trained it.
export const OWN = { core: 'Jask Core', reason: 'Jask Reason', code: 'Jask Code', vision: 'Jask Vision', embed: 'Jask Embed' };
export const ownName = id => { const s = String(id || '').toLowerCase(); return !s ? '' : s.startsWith('own:') ? OWN[s.slice(4)] || OWN.core : /live/.test(s) ? ENGINE.voice : /qwen|muse|vision/.test(s) ? ENGINE.vision : /claude|^chat|^gpt-(?!oss)/.test(s) ? ENGINE.max : /lite|oss|nemotron|openrouter|mistral/.test(s) ? ENGINE.fast : ENGINE.best; };
export const ownWords = t => String(t).replace(/\b(?:Gemini|Groq|OpenAI|Claude|Speech-to-text)(?:’s free plan)?\b/g, 'JaskAi');
