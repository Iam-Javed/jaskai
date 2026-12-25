# JaskAi

Ask by voice, recording or text and get a short, direct answer on screen. Also has live meeting captions in simple English, and practice for US and UK accents.

**Live app:** https://jaskai.vercel.app (passcode needed) · **Current version:** 2.5.1

## What it does

| Mode | What you get |
|---|---|
| **Ask** | Tap once and speak. It stops 2 seconds after the voice ends and prints the answer. You can also type, or upload a recording to have every question in it answered |
| **Meeting** | Live captions of a call, the meaning in simple English, idioms explained, and reply ideas based only on your own notes |
| **Practice** | Speaks scrum or DevOps interview lines in a US or UK voice, scores your reply and brings weak topics back |

On Javed's portfolio, JaskAi also answers recruiters' questions about his work, by voice or text.

The screen is 30% questions and 70% terminal-style answers. On phones the two are stacked.

## How it works

```
 Mic ──▶ voice detector (in the browser) ──▶ clip of speech
                                               │
 Recording ──▶ split into parts ───────────────┤
                                               ▼
                                     /api/transcribe ──▶ speech to text
                                               │
 Typing ───────────────────────────────────────┤
                                               ▼
                                          /api/ask ──▶ AI model ──▶ streamed answer
```

- **Voice detector:** tells speech from fans, traffic and typing. It runs in the browser and sends nothing.
- **Fast answers:** the answer is prepared during the 2-second pause, so it is ready when listening stops.
- **Technical words:** speech to text gets a list of DevOps terms, plus your own words from Settings.
- **Unclear speech:** if it is unsure what it heard, it puts the text in the box to check instead of answering.
- **Limits:** on Groq, if one model's limit is used up, a second model takes over.

## The portfolio assistant

`/api/profile-ask` and `/api/profile-hear` are the only endpoints without a passcode, so they are narrow on purpose:

- They only accept requests from the listed portfolio sites.
- Answers use only the facts the portfolio publishes in `/profile.txt`. The page cannot send its own facts or instructions.
- Questions and voice clips are limited per visitor and per day, and use a separate model from the main app.
- If anything fails, the portfolio falls back to its built-in answers.

## Tech stack

| Part | Used |
|---|---|
| Screen | HTML, CSS and JavaScript. No framework, no build step |
| Server | Node.js 24 on Vercel Functions |
| Speech to text | Whisper on Groq, or OpenAI. Browser speech recognition as backup |
| Answers | Groq, Claude or OpenAI, whichever key is set |
| Voice detector | Silero VAD with ONNX Runtime Web |
| Practice voices | The browser's own voices |
| Hosting | Vercel, deployed on every push to `main` |

## Project layout

```
api/          one small file per endpoint
lib/core.mjs  all server logic
public/       the page, styles and voice code
public/vad/   voice detector and its runtime
test/         API tests
dev.mjs       local server
```

## Setup

Set these in Vercel under **Settings > Environment Variables**, then redeploy. Never commit real values.

| Name | Needed | What it does |
|---|---|---|
| `APP_PASSCODE` | Yes | Locks the app, so strangers cannot use up your AI limits or credit |
| `GROQ_API_KEY` | One of the three | Answers, recordings and captions. Has a free plan with daily limits, no web search |
| `ANTHROPIC_API_KEY` | One of the three | Answers from Claude, with web search |
| `OPENAI_API_KEY` | One of the three | Answers with web search, recordings and captions |
| `PROFILE_ORIGINS`, `PROFILE_URL` | No | Which sites may use the portfolio assistant, and where its facts are |
| `GROQ_MODEL`, `CLAUDE_MODEL`, `OPENAI_MODEL`, `TRANSCRIBE_MODEL` | No | Change the models |

### Run locally

```bash
cp .env.example .env   # fill in your own values
npm run dev            # http://localhost:3000
npm test               # uses a mock AI, costs nothing
```

## Privacy and security

- API keys stay on the server and never reach the browser.
- The server refuses to answer on Vercel until a passcode is set.
- Questions, answers, notes and settings are saved only in your browser. Meeting captions are not saved at all.
- Speech clips and text are sent to the AI service you choose. With browser hearing, the browser may send audio to Google or Apple.
- The app is a normal visible window. Tell people before you caption or record them, and follow your company's rules.

## Known limits

- Answers can be wrong. Check anything important.
- Speech can be misheard, especially with noise or several people talking at once.
- Meeting mode works best in Chrome or Edge on a computer, with the call open in a browser tab.
- Free AI plans have daily limits.

## Versions

Uses [semantic versioning](https://semver.org): fixes change the last number, features the middle one, big changes the first.

| Version | What changed |
|---|---|
| 2.5.1 | Portfolio assistant sticks more closely to the published facts |
| 2.5.0 | Renamed to JaskAi, new Mac and iPhone style design, pull to refresh, assistant for the portfolio |
| 2.4.0 | Real speech detection, 2-second stop, answers prepared during the pause, second model when a limit is reached |
| 2.3.0 | One tap per question |
| 2.2.1 | Fixed a squeezed switch on phones |
| 2.2.0 | More accurate hearing with Whisper and DevOps terms |
| 2.1.0 | Groq support |
| 2.0.1 | Shows the reason when a question cannot be answered |
| 2.0.0 | Meeting and Practice modes |
| 1.0.0 | Ask by voice, recording or text |

## Next: 3.0.0

A desktop app for Windows and Linux for English listening and speaking practice, running open AI models on the computer itself, with no API keys.

## Licenses

The voice detector and its runtime are MIT licensed. See `public/vad/LICENSES.txt`.
