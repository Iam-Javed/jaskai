# Jask Engine (optional)

> Nothing in JaskAi needs this. It is only for somebody who already has a computer to spare. The way without any computer or server is *AI on this device* in Settings.

JaskAi's own inference: an open-weight model on **your own computer**, behind a small gateway (`jask-engine.mjs`, one file, no packages). No API key of another company, no server to rent, no bill. JaskAi did not train the model; it runs it.

```
JaskAi on Vercel  --HTTPS + secret key-->  tunnel  -->  gateway (port 4141)  -->  Ollama (this computer only)  -->  model
```

## What your computer can run

`node engine/jask-engine.mjs check` tells you. All models are Qwen3.5 (text, photos, tools and thinking in one model), so the computer never swaps models.

| Memory | Model | Download |
|---|---|---|
| 4 GB | `qwen3.5:0.8b` | 1.3 GB |
| 8 GB | `qwen3.5:2b` | 3.1 GB |
| 12 to 16 GB | `qwen3.5:4b` | 4 GB |
| 24 GB, or an NVIDIA card with 8 GB | `qwen3.5:9b` | 7.6 GB |
| NVIDIA card with 24 GB | `qwen3.5:27b` | 20 GB |

Without a graphics card an answer takes from several seconds to a minute or more. One question is answered at a time; up to 8 wait in line. A small model knows less than the big free services and makes more mistakes.

## Set it up once

1. Install [Ollama](https://ollama.com/download) and [Tailscale](https://tailscale.com/download) (free Personal plan, for non-commercial use, no card).
2. `node engine/jask-engine.mjs setup` downloads the model, prepares the roles and makes the secret key.
3. `node engine/jask-engine.mjs serve` starts it. With Docker instead of steps 2 and 3, and restarting by itself: `docker compose -f engine/compose.yml up -d`
4. `tailscale funnel --bg 4141` gives it a fixed `https://….ts.net` address.
5. In Vercel, add `JASK_ENGINE_URL` (that address) and `JASK_ENGINE_KEY` (from `node engine/jask-engine.mjs key`, or with Docker `docker compose -f engine/compose.yml exec engine node /app/jask-engine.mjs key`), then redeploy.
6. In JaskAi: Admin, Overview, *JaskAi's own engine*. It shows the real state. Choose:

| Choice | Who answers |
|---|---|
| **Spare** (default) | The free services. The own engine only when they are all busy |
| **First** | The own engine whenever it is free. The free services when it is off, busy or silent for 25 seconds |
| **Independent** | Only the own engine. No outside AI service is contacted by any part of the app, and nothing falls back to one |

In Independent mode voice calls, pictures, song naming and self-improvement stop. Spoken questions need a Whisper server of your own (`TRANSCRIBE_BASE_URL`). If the computer is off, people get a clear message and no answer, on the portfolio too. Web search, maps, weather and connected apps are not AI services and go on.

## Safety

- The gateway listens on this computer only; the tunnel is the one way in, and every request needs the key. After 30 wrong keys in a minute it answers "wait".
- Ollama is never reachable from outside. Callers cannot choose other models, change settings or load anything.
- No question or answer is written to a file or a log. The key is in `~/.jask-engine/engine.json`, readable by you only.
- To change the key: delete that file, run `setup` again, and put the new key in Vercel.

## Measure it

`JASK_ENGINE_URL=… JASK_ENGINE_KEY=… npm run eval engine` asks 15 fixed questions (reasoning, facts, honesty, format, code, languages, safety), checks every answer with code and prints the score and the time.

## Go back

Choose **Spare** in Admin, or remove `JASK_ENGINE_URL` in Vercel and redeploy. Everything works as before; no data changes.
