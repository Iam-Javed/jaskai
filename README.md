# Voice answers

Ask by voice, recording or text and get a direct answer. Questions on the left 30%, a terminal with the answers on the right 70%.

```
 mic ─── browser speech recognition ──┐
 recording ── /api/transcribe ──▶ OpenAI speech-to-text ── /api/extract ─┐
 typing ──────────────────────────────┴──▶ /api/ask ──▶ Claude or OpenAI ┴─▶ streamed answer
```

## Modes

| Mode | What it does |
|---|---|
| Ask | Answers spoken, typed or recorded questions |
| Meeting | Live captions of a call, the meaning in simple English, and replies drafted only from your own scrum notes |
| Practice | Speaks scrum or DevOps interview lines in a US or UK voice, scores your reply and brings weak topics back |

Meeting mode needs `GROQ_API_KEY` or `OPENAI_API_KEY`. Use Chrome or Edge on Windows or Linux, with the meeting open in a browser tab. The app is a normal visible window. Tell people on the call that you use captions, and check your company's rules. Captions are never saved: they are gone when you close or reload the page.

Install it as an app: open the site in Chrome or Edge and press the install icon in the address bar.

Static page plus five Vercel Functions. No build step and no npm dependencies. `public/vad` holds the voice detector and its runtime (both MIT).

## Environment variables

Set these in Vercel under **Settings > Environment Variables**, then redeploy.

| Name | Needed | What it does |
|---|---|---|
| `APP_PASSCODE` | Yes | Locks the app. Use a long one: whoever has it spends your API credit |
| `GROQ_API_KEY` | One of the three | Free plan: answers, recordings and captions, with daily limits and no web search |
| `ANTHROPIC_API_KEY` | One of the three | Answers from Claude |
| `OPENAI_API_KEY` | One of the three | Answers from ChatGPT, and recording uploads |
| `GROQ_MODEL`, `CLAUDE_MODEL`, `OPENAI_MODEL`, `TRANSCRIBE_MODEL` | No | Change the models |

## Run locally

```bash
cp .env.example .env   # fill in the keys
npm run dev            # http://localhost:3000, Node 24
npm test               # uses a mock AI, costs nothing
```

## Good to know

- Hearing has two settings. **Accurate** records speech and sends each sentence to Whisper (Groq) or OpenAI, with a list of DevOps terms plus your own words. **Browser** uses the browser's speech recognition, which may send audio to Google or Apple.
- A voice detector (Silero, runs in your browser) tells speech from background noise. Listening stops 2 seconds after the voice ends; the answer is prepared during that pause.
- On Groq, if one model's limit is used up, the next model takes over.
- If the app is unsure what it heard, it puts the text in the box for you to check instead of answering.
- Recordings are converted to 16 kHz mono in the browser and sent in 2-minute parts, because Vercel accepts 4.5 MB per request.
- Questions, answers, your name, scrum notes and the passcode are saved only in your browser. Text is sent to the AI you choose when it is needed.
- Tell people before you record them.
