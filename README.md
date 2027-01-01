# JaskAi

Ask by voice, recording or text and get a short, direct answer on screen. Also has live meeting captions in simple English, and practice for US and UK accents.

**Live app:** https://jaskai.vercel.app (free trial, then an account) · **Release:** JaskAi 4

## What it does

| Mode | What you get |
|---|---|
| **Ask** | Tap once and speak. It stops 2 seconds after the voice ends and prints the answer. You can also type, or upload a recording to have every question in it answered |
| **Meeting** | Live captions of a call, the meaning in simple English, idioms explained, and reply ideas based only on your own notes |
| **Practice** | Speaks scrum or DevOps interview lines in a US or UK voice, scores your reply and brings weak topics back |

**Photos:** add up to 3 photos, or take one, and ask about them: a question paper, a bill, an error screen, a plant. They are made smaller on the device, which also removes their location data, and are kept only in your browser. Google's free AI looks at them; in a private chat an open model on Groq does. JaskAi does not say who a person in a photo is.

**Deep research:** in the + menu. It plans, searches the web several times, reads the best pages, looks for what is missing and writes a report with numbered sources. 5 a day (`RESEARCH_RUNS`).

**Assistants:** a mock interviewer, a patient teacher, an English partner, a mail writer and a code reviewer, or your own with a name and instructions. They work in chats and voice calls and follow your account.

**Apps:** "make a tic tac toe game" gives a page that opens in the chat, in a sealed frame without network, and can be saved as a file. Answers can also hold tables and small charts, be read aloud, and be saved for Word.

**Jask engine:** answers come from Jask Prime (best), Jask Swift (quickest), Jask Voice, Jask Vision and Jask Max. This is JaskAi's own system for picking a model for each question; it is built on models from other AI companies, which are listed in the app under Settings, *Where your data goes*.

**AI on this device:** in Settings. A person picks a small open model (Qwen3.5 0.8B, 533 MB, or 2B, 1.28 GB), sees what it needs and whether their device fits, and downloads it once from Hugging Face. Then their own browser answers, on WebGPU where there is one, otherwise slowly on the processor: as a spare when there is no internet or the free limits are used up, or always. It is much weaker than the online AI and says so. The model runs in a frame of its own whose rules let it reach only the download site, not JaskAi's server. Built on [wllama](https://github.com/ngxson/wllama) (MIT), kept in `public/local`.

**An own engine on a computer (optional, nothing depends on it):** JaskAi can also run on an open-weight model on your own computer (Ollama and Qwen3.5), with the roles Jask Core, Reason, Code and Vision. Admin shows its state, speed and line, and an Independent mode uses no outside AI service at all. Setup: [engine/README.md](engine/README.md). Costs of every part: [engine/ZERO-COST.md](engine/ZERO-COST.md). Test it with `npm run eval engine`.

**Chats** can be renamed, pinned, searched, branched from any answer and saved as a file. An answer that was stopped or cut off goes on with *Continue*.

**When a free limit is used up:** the next free service answers: Gemini, Groq, then free models on Vercel's AI Gateway (Vercel asks for a payment card on file, so without one this step is skipped), OpenRouter, Mistral and Cloudflare if their keys are set. Private chats stay with Groq.

**API tokens:** people with the "API tokens" privilege make tokens (`jsk_…`) in Settings and use JaskAi from their own programs: `POST /v1/chat/completions` with `jask-swift-4` or `jask-prime-4`, streamed or not. Only a fingerprint of a token is stored. The keys of the services behind it never leave the server. 20 requests a minute, and each counts towards the person's daily limit.

**Temporary chat:** not saved in the browser, the log or the memory. The AI services still read it to answer.

**It improves itself:** the super admin writes a wish under Admin, Improve, or lets JaskAi pick one small improvement a day. A worker on GitHub Actions writes the code with the free Gemini model, runs all tests in a container without internet or keys, and opens the page in a real browser. Every update then waits for the super admin's tap. Under Admin, Improve, updates of the page can be allowed to go live by themselves; changes to server code always wait. After a release the live app is checked, and a bad update is taken back at once. It cannot change sign-in, privileges, the database, the portfolio part, its own rules or the existing tests. Details: `lib/build.mjs` and `scripts/improve.mjs`.

**Links:** paste a link in a question and JaskAi reads it first. Web pages, files, commits, pull requests and whole repositories on GitHub, GitLab and Bitbucket work when they are public. A repository is fetched into memory, kept for 10 minutes and never saved. For long content it reads the parts closest to the question.

**Pictures and maps:** ask for a picture, such as "Draw a peacock at sunrise", and it is made by AI. Each person gets 3 a day unless the super admin changes it; a failed one does not count. Maps are real ones from Wikimedia Commons, not AI drawings, and do not count. The description goes to the picture service (Cloudflare or Pollinations.ai); the picture is kept only in your browser. Pictures of real people, sexual or violent content and fake documents are refused.

**Live data:** anything that changes with time, such as news, prices, scores, who holds a post, versions or what is special today, is looked up before the answer, with its sources. If the AI is about to say that it cannot check, the app searches and asks again. The search query goes to Tavily, or Wikipedia if Tavily does not answer. Everyone with Ask has this.

**Connectors:** each person can connect their own Jira, Bitbucket and Google Calendar. Access is read-only and needs the "Connectors" privilege. Keys are encrypted in the database and never sent back to the browser. What comes from these apps does not go to Google's free AI plan or to web search, and is not written to the activity log. Files that usually hold secrets are skipped, and keys found in code are hidden. Jira and Bitbucket connect with one Atlassian login when it is set up (see Setup), or with an API token. For WhatsApp, a person saves their number and the people they write to; the app prepares the message, opens the right chat, and the person presses send; it can also read a chat that the person exports. New calendar events are prepared the same way.

**More apps (MCP):** Notion, GitHub, Jira and Confluence, Linear, Canva, Figma, Zapier, Sentry, Vercel, Supabase, Cloudflare, Neon, PostHog, Intercom, Hugging Face, and any other app by its MCP address. The login is on the app's own page. JaskAi uses only the tools that read. Ask about an app by its name, or switch on Agent. What comes back is treated like a private chat.

**Voice conversation:** press the wave button and talk. JaskAi answers with a natural voice, can be interrupted, follows English, Telugu, Hindi, Tamil and mixes of them, and looks up live facts while talking. The browser gets a single-use pass for Google's Live API that expires in minutes and is locked to JaskAi's instructions; the API key stays on the server. The voice is an Indian woman's by default; say "male voice" or "British accent" and it changes during the call. No voice copies a real person. What was said is added to the chat. Questions about Jira, Bitbucket, Calendar or documents move to a private line (speech to text, Groq, a voice of the device) for the rest of the call, which is also used when the live service is busy.

**Privacy while sharing:** Meeting captions use only the sound of the shared tab. Its picture is cut to 16 × 16 and switched off, and no code reads it. Keys, passwords, card numbers and e-mail addresses are taken out of captions and notes before they are shown or go to the AI. The sound itself goes to the speech service first. Names and chats are covered during captions. With *Privacy screen* in Settings, everything is covered while another window is in use. JaskAi itself stays visible.

**Songs:** "sing a song" plays one of JaskAi's own songs inside the app, in a chat or during a call. The songs are files in `public/songs`, listed in `list.json`. "Play" and the name of a song plays the original in YouTube's own visible player. Until songs are added, JaskAi says that it has none yet.

**Slow or broken internet:** the app opens from the device. A question asked without a network is kept and goes out by itself when it is back, also after the app was closed; asking again is not counted twice. Until then it shows a similar answer from earlier chats, and does sums, the time and the date itself. Calls stay open for up to 10 minutes. Practice keeps three lines ready. On a slow network, speech is sent in a quarter of the size, chats are zipped, and calls use a light mode.

**Several people:** in a call, JaskAi keeps a list of what each person asked, can be interrupted by anyone, and answers everybody in one reply, in order. It notices by itself whether one person or several are talking, and then gives the next one a little more time to join in. Voices are not stored or recognised, and nothing is learned about anyone in a group.

**Memes:** when someone is joking, JaskAi joins in with a meme that fits, from tech, Indian and worldwide meme culture, in words, by voice or as a card it draws itself. It stops when the talk turns serious.

**Mimicry:** "mimic me" plays you back as a friendly roast, made from how you really talk in the chat. It copies the manner, not your voice. It also plays characters, such as a news reader or a strict teacher, but not real, named people.

**Name a song:** in the + menu, or ask "what song is this?" in text or in a call. It listens for 12 seconds, describes the music, checks the words it heard on the web, and says how sure it is. It is not a fingerprint service, so songs without clear singing can stay unnamed. The recording goes to Google's free AI and is not saved.

**Learning:** JaskAi remembers what a signed-in person tells it about themselves and how they like their answers, in every later chat and call. They can see, add, delete or switch it off in Settings. Passwords, codes, long numbers and private chats are never learned from. Wishes, complaints and thumbs down reach the super admin under Admin, Learning, without names; one tap turns a note into a rule for everyone. The AI models themselves are not retrained.

**Thinking:** pick Quick, Balanced or Deep in the + menu. *Balanced* sends questions with sums or logic to the best model and has a calculator work out every sum again; only a wrong one costs a second AI call. *Deep* solves the question with two models, compares them, has a second model look for mistakes, and corrects them before you see the answer. Under the answer, *Checked* says what was checked and what is not certain. Figures and links that are in none of the sources are named. The checks are code (`lib/check.mjs`), not another AI's opinion.

**Team:** in the + menu. Nine roles work on one goal: planner, research, coding, analysis, security, testing, review, documentation and a coordinator. Tasks that need nothing run side by side. Security uses fixed rules, sums are worked out again by code, and the review is done by another AI model than the writer when one is free. Tests of JavaScript run in your own browser, in the sealed frame. 5 runs a day (`TEAM_RUNS`). It needs the "Agent and documents" privilege and is not available in private chats. Details: `lib/team.mjs`.

**Code:** in the menu. A workspace for projects of several files, on a phone or a computer. Write, search in all files, open and save a zip, and press Run: web pages and JavaScript run in the sealed frame, which has no network, no storage and no way into the app. Say what you want, and JaskAi shows its changes line by line; nothing changes until you accept, and everything can be undone. Its changes are first checked for syntax and unsafe code. Tests are lines such as `await check('adds', () => add(1, 2) === 3)` in a file named `*.test.js`. Projects are kept only in your browser. When you ask JaskAi, the files that matter go to the AI service that answers; `.env` files and keys are never opened. Editing and running need no account. Details: `public/project.js`, `lib/work.mjs`.

**Tasks:** in the menu. A question that JaskAi asks by itself: every day, Monday to Friday or once a week, in the morning, at midday, in the evening or at night. The results wait in the app, with a number in the menu. It looks things up and writes; it never sends, buys or deletes anything. 3 for each person and 60 in all; deep research at most weekly. A task pauses after 7 results that nobody opened. The free plan of Vercel wakes the app four times a day, at any minute of the hour, so times are approximate. A call from outside can only start what is due anyway. Details: `lib/jobs.mjs`.

**GitHub in Code:** the menu of Code has *Open from GitHub*. It reads a public repository, a file or a pull request, leaves out `.env` files and keys, and never writes to GitHub. For a pull request the review question is filled in for you.

**Trains:** in the menu, or `/trains.html`. All trains of India on one map, trains near you, station boards, direct trains between two places, and a 3D ride beside or inside a train (chase, front, window, side, orbit, aerial, map). Positions come from the timetable and the usual delay of each train; your browser asks [Loko](https://loko.devh.in) for live reports while the page is open and uses only those that fit the track and the clock. Your location stays on your device. It is not an official railway service and shows no platforms, seats or fares. The page costs no AI requests, and only this page may ask for your location or reach Loko. The idea follows [TrainRadar](https://trainradar.co.in) by Sarthak Aggarwal; the program here is JaskAi's own. Data and licences: `public/rail/CREDITS.txt`.

**Compare documents:** in My documents. Code finds the differences first, statement by statement, and the AI then explains what matters. Only the owner of both files can compare them.

**Projects:** give a project its own notes. They are used only in chats of that project. Everything JaskAi remembers can be changed, deleted or saved as a file.

**What works and what does not yet:** [STATUS.md](STATUS.md)

**Code:** coding questions go to the strongest free model first. Code blocks have Copy, and JavaScript and web pages have Run: they run in a sealed frame with no network, no storage and no access to the app.

**Meeting notes:** after a call, "Write notes" gives a summary, decisions, action items with owner and date, open questions and risks, ready to copy or to paste into Jira. The notes are not saved on the server and do not go to Google.

**Agent:** switch it on in the + menu and give a goal instead of a question. The AI plans, uses one tool after another (web search, links, weather, calculator, your documents, Jira, Bitbucket, Calendar), looks at each result and goes on until the goal is reached, with every step shown. It reads and prepares; it never sends, deletes or changes anything. Once it has opened something private, it stops using Google's free AI and the web for the rest of that run. Needs the "Agent and documents" privilege, 15 runs a day.

**Documents (RAG):** add PDF, Word, Excel, text or code files (25 files of 4 MB each). They are cut into passages, and an embedding model inside this app turns each into numbers that stand for its meaning. A question then finds the passages that fit by meaning and by words, and the answer names the document. Text is stored encrypted.

**Long chats:** the newest messages are sent whole, and older ones only if they belong to the question, so a long chat fits the context window of a free model.

**Weather and trains:** weather questions use live data. Questions about an Indian train's position or delay use live status when `RAILRADAR_API_KEY` is set. This is not an official Indian Railways service.

On Javed's portfolio, JaskAi also answers recruiters' questions about his work, by voice or text.

Questions show as bubbles on the right, replies as plain, easy-to-read text. In Meeting and Practice the two panes sit side by side, or one above the other on small screens.

**Festival look:** the app changes its colours by itself for 19 Indian festivals, by the date in India. Between festivals it returns to its normal look. Right after signing in, a show plays once for about 15 seconds, in the order of the ritual: lamps lit from left to right, fireworks from the ground up, petals from above, a tricolour flypast, Holi powder, a Sankranti bonfire with kites. The graphics chip draws it from real physics (`public/scenes.js`); the small 3D pictures are in `public/fest`. The sound is made in the browser (`public/sound.js`), timed to the picture, and stops when you type or use the microphone. On ordinary days none of this is loaded. There is no setting: the calendar decides. To see one early, open the app with `?festival=diwali`. Names and dates are in `public/festivals.js`; moving dates are filled in up to 2036. Ramzan, Eid and Bakrid can shift by a day with the moon sighting.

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
- **Opens at once:** a service worker keeps the app's files on the device, and the last sign-in state is shown while the server confirms it. The server runs in Mumbai (`bom1`), next to the database.
- **Limits:** on Groq, if one model's limit is used up, a second model takes over.

## Accounts and access

Without an account a person can try 2 typed questions, 2 voice questions and 2 practice rounds, and look at every section except Admin. After that an account is needed. All guests on one network share 12 tries a day, and all guests together 120.

People sign in with email and password, or with Google. If the account is in use on another device (in the last 3 days), the new device shows a number and the other one asks "Is this you?" with three numbers. After that the device is remembered for 30 days. Someone who cannot reach the other device continues with Google, which signs the other devices out. A new account can use nothing until the super admin switches something on. Everything is managed in the app, under **Admin**.

| Role | Priority | Can use | Daily limit | People and privileges |
|---|---|---|---|---|
| Super admin | P1 | Everything | None | Sees and changes everything, reads the activity log |
| Admin | P2 | All tabs | Set by the super admin; none on voice calls and songs | Hidden |
| User | P3 | Only what is switched on | Set by the super admin; 20 voice calls and songs by default | Hidden |

**AI switch:** under Admin > Overview, the super admin can turn AI answers off for everyone else, portfolio visitors included, to save tokens. The server refuses before calling any AI service, and it takes effect in about 5 seconds.

Privileges: Ask, Recordings, Meeting, Practice, Links, Pictures, Web search, GPT Instant. GPT Instant is paid, so even an admin has it only when the super admin switches it on. The server checks role, privilege and limit on every request; everyone sees Ask, Meeting and Practice, and a locked one shows a note instead of its tools. Only the super admin sees Admin.

**Safety:** passwords are hashed with scrypt, only the hash of a session cookie is stored, sign-in tries are limited, and the owner's email needs the setup code (`APP_PASSCODE`) or Google to register. Changes to access apply within about 20 seconds.

**In MongoDB** (`jaskai` database, created by itself): `users`, `sessions`, `logs`, `counters`, `settings`. Logs hold sign-ins, admin changes, questions with answers, and practice replies, and delete themselves after 90 days. Meeting captions and portfolio visitors' questions are never stored, only that they happened. At most 5 connections per server instance, to stay friendly to a shared free cluster.

## The portfolio assistant

`/api/profile-ask` and `/api/profile-hear` are the only endpoints without a passcode, so they are narrow on purpose:

- They only accept requests from the listed portfolio sites.
- It is separate from the main app: no accounts, chats, live data, links or pictures. Questions about JaskAi itself, off-topic questions and private details get a fixed reply.
- Each answer is checked before it is shown: no contact or inside details, and no skill placed under an employer that the profile does not list it for.
- Answers use only the facts the portfolio publishes in `/profile.txt`. The page cannot send its own facts or instructions.
- Questions and voice clips are limited per visitor and per day, and use a separate model from the main app.
- If anything fails, the portfolio falls back to its built-in answers.

## Tech stack

| Part | Used |
|---|---|
| Screen | HTML, CSS and JavaScript. No framework, no build step |
| Server | Node.js 24 on Vercel Functions |
| Speech to text | Whisper on Groq, or OpenAI. Browser speech recognition as backup |
| Answers | Gemini, Groq, Claude or OpenAI, whichever key is set |
| Voice detector | Silero VAD with ONNX Runtime Web |
| Practice voices | The browser's own voices |
| Accounts and logs | MongoDB Atlas, Google OpenID Connect |
| Hosting | Vercel, deployed on every push to `main` |

## Project layout

```
api/          one small file per endpoint
lib/core.mjs  AI, speech and the portfolio assistant
lib/auth.mjs  accounts, guests, roles, limits, admin
lib/db.mjs    MongoDB
lib/links.mjs reads pasted links
lib/pictures.mjs  pictures and maps
lib/portfolio.mjs  rules and checks for the portfolio assistant
lib/typo.mjs  understands misspelt key words
lib/now.mjs  date, web search, exchange rates
lib/live.mjs  weather and train status
public/       the page, styles and voice code
public/vad/   voice detector and its runtime
test/         API tests
dev.mjs       local server
```

## Setup

Set these in Vercel under **Settings > Environment Variables**, then redeploy. Never commit real values.

| Name | Needed | What it does |
|---|---|---|
| `MONGODB_URI` | Yes | Connection string of the MongoDB cluster. Without it the app runs for one person with the passcode |
| `SUPER_ADMIN_EMAIL` | Yes | The one account that is super admin |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | No | Turn on Google sign-in. Redirect URI: `https://jaskai.vercel.app/api/google` |
| `ATLASSIAN_CLIENT_ID`, `ATLASSIAN_CLIENT_SECRET` | No | One-click Jira. From developer.atlassian.com: OAuth 2.0 integration, Jira API with `read:jira-work` and `read:jira-user`, callback `https://jaskai.vercel.app/api/atlassian`, sharing on |
| `BITBUCKET_CLIENT_ID`, `BITBUCKET_CLIENT_SECRET` | No | One-click Bitbucket. From Workspace settings, OAuth consumers: the same callback, read access to account, repositories, pull requests and pipelines |
| `MONGODB_DB`, `APP_URL` | No | Another database name or app address |
| `APP_PASSCODE` | Yes | Setup code for creating the super admin with a password |
| `GROQ_API_KEY` | One of these | Answers, recordings and captions. Has a free plan with daily limits, no web search |
| `GEMINI_API_KEY` | One of these | Free answers from Google Gemini, no card needed. Google may use text sent to its free plan, so recordings, Meeting and Practice go to another service when one is set up |
| `ANTHROPIC_API_KEY` | No | Paid answers from Claude. Does nothing without `ALLOW_PAID_AI=yes` |
| `OPENAI_API_KEY` | No | Paid answers from GPT. Does nothing without `ALLOW_PAID_AI=yes` |
| `TAVILY_API_KEY` | No, but recommended | Web search for live data. Free key from tavily.com, 1,000 searches a month. Without it, a small shared allowance is used |
| `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` | For pictures | Draws pictures with Cloudflare Workers AI (free daily amount). Without them, Pollinations.ai is tried, which often refuses hosted apps |
| `RAILRADAR_API_KEY` | No | Live Indian train status. Free key from railradar.in, about 500 requests a month |
| `PROFILE_ORIGINS`, `PROFILE_URL` | No | Which sites may use the portfolio assistant, and where its facts are |
| `GROQ_MODEL`, `CLAUDE_MODEL`, `OPENAI_MODEL`, `GEMINI_MODELS`, `TRANSCRIBE_MODEL` | No | Change the models |

### Run locally

```bash
cp .env.example .env   # fill in your own values
npm run dev            # http://localhost:3000
npm test               # uses a mock AI, costs nothing
TEST_MONGODB_URI=mongodb://127.0.0.1:27017 npm test   # also tests accounts, on a throwaway database
```

## Privacy and security

- API keys stay on the server and never reach the browser.
- The server answers only signed-in people with the right privilege.
- Questions and answers in the activity log, documents and connector keys are encrypted in the database (AES-256-GCM). The super admin can still read the activity log in the app.
- Everyone can download their data, and everyone but the super admin can delete their account with everything in it, in Settings.
- It is not end-to-end encrypted: the server and the AI services have to read a question to answer it. There is no SOC 2 or other certificate.
- Links open only public internet addresses. Private and internal ones are refused, and text inside a page is treated as data, not instructions.
- What a link contains is sent to the AI service. Do not paste company code without permission.
- Settings, notes, questions, answers and practice replies are saved in the owner's MongoDB. Meeting captions are not saved at all.
- Speech clips and text are sent to the AI service you choose. With browser hearing, the browser may send audio to Google or Apple.
- The app is a normal visible window. Tell people before you caption or record them, and follow your company's rules.

## Known limits

- Answers can be wrong. Check anything important.
- Speech can be misheard, especially with noise or several people talking at once.
- Meeting mode works best in Chrome or Edge on a computer, with the call open in a browser tab.
- Free AI plans have daily limits and read only part of a long link.
- Private repositories and pages that need sign-in cannot be read.

## Versions

People see the release, now JaskAi 3. It changes only for a big step. Every build in between is a [tag](https://github.com/Iam-Javed/jaskai/tags), and [CHANGELOG.md](CHANGELOG.md) says what changed in each.

## Next

A native desktop app for Linux and Windows, for listening and speaking practice.

## Licenses and data

The embedding model in `lib/model` is all-MiniLM-L6-v2 (Apache 2.0), run by ONNX Runtime Web (MIT). PDF text is read with unpdf (MIT).

Weather data by [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0, its free service is for non-commercial use), with [MET Norway](https://www.met.no/en) as backup. Train status by [RailRadar](https://railradar.in/).

The voice detector and its runtime are MIT licensed. See `public/vad/LICENSES.txt`.
