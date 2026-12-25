# Voice answers

Ask by voice, recording or text and get a direct answer. Questions on the left 30%, a terminal with the answers on the right 70%.

```
 mic ─── browser speech recognition ──┐
 recording ── /api/transcribe ──▶ OpenAI speech-to-text ── /api/extract ─┐
 typing ──────────────────────────────┴──▶ /api/ask ──▶ Claude or OpenAI ┴─▶ streamed answer
```

Static page plus four Vercel Functions. No build step and no npm dependencies.

## Environment variables

Set these in Vercel under **Settings > Environment Variables**, then redeploy.

| Name | Needed | What it does |
|---|---|---|
| `APP_PASSCODE` | Yes | Locks the app. Use a long one: whoever has it spends your API credit |
| `ANTHROPIC_API_KEY` | One of the two | Answers from Claude |
| `OPENAI_API_KEY` | One of the two | Answers from ChatGPT, and recording uploads |
| `CLAUDE_MODEL`, `OPENAI_MODEL`, `TRANSCRIBE_MODEL` | No | Change the models |

## Run locally

```bash
cp .env.example .env   # fill in the keys
npm run dev            # http://localhost:3000, Node 24
npm test               # uses a mock AI, costs nothing
```

## Good to know

- Live voice works in Chrome, Edge and Safari. The browser may send the audio to Google or Apple to turn it into text.
- Recordings are converted to 16 kHz mono in the browser and sent in 2-minute parts, because Vercel accepts 4.5 MB per request.
- Questions, answers and the passcode are saved only in your browser.
- Tell people before you record them.
