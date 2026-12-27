# JaskAi

Ask by voice, recording or text and get a short, direct answer on screen. Also has live meeting captions in simple English, and practice for US and UK accents.

**Live app:** https://jaskai.vercel.app (free trial, then an account) · **Current version:** 3.9.0

## What it does

| Mode | What you get |
|---|---|
| **Ask** | Tap once and speak. It stops 2 seconds after the voice ends and prints the answer. You can also type, or upload a recording to have every question in it answered |
| **Meeting** | Live captions of a call, the meaning in simple English, idioms explained, and reply ideas based only on your own notes |
| **Practice** | Speaks scrum or DevOps interview lines in a US or UK voice, scores your reply and brings weak topics back |

**Links:** paste a link in a question and JaskAi reads it first. Web pages, files, commits, pull requests and whole repositories on GitHub, GitLab and Bitbucket work when they are public. A repository is fetched into memory, kept for 10 minutes and never saved. For long content it reads the parts closest to the question.

**Pictures and maps:** ask for a picture, such as "Draw a peacock at sunrise", and it is made by AI. Each person gets 3 a day unless the super admin changes it; a failed one does not count. Maps are real ones from Wikimedia Commons, not AI drawings, and do not count. The description goes to the picture service (Cloudflare or Pollinations.ai); the picture is kept only in your browser. Pictures of real people, sexual or violent content and fake documents are refused.

**Live data:** anything that changes with time, such as news, prices, scores, who holds a post, versions or what is special today, is looked up before the answer, with its sources. If the AI is about to say that it cannot check, the app searches and asks again. The search query goes to Tavily, or Wikipedia if Tavily does not answer. Everyone with Ask has this.

**Connectors:** each person can connect their own Jira, Bitbucket and Google Calendar. Access is read-only and needs the "Connectors" privilege. Keys are encrypted in the database and never sent back to the browser. What comes from these apps does not go to Google's free AI plan or to web search, and is not written to the activity log. Files that usually hold secrets are skipped, and keys found in code are hidden. Jira and Bitbucket connect with one Atlassian login when it is set up (see Setup), or with an API token. For WhatsApp, a person saves their number and the people they write to; the app prepares the message, opens the right chat, and the person presses send; it can also read a chat that the person exports. New calendar events are prepared the same way.

**Voice conversation:** press the wave button and talk. JaskAi answers with a natural voice, can be interrupted, follows English, Telugu, Hindi, Tamil and mixes of them, and looks up live facts while talking. The browser gets a single-use pass for Google's Live API that expires in minutes and is locked to JaskAi's instructions; the API key stays on the server. The voice is an Indian woman's by default; say "male voice" or "British accent" and it changes during the call. No voice copies a real person. What was said is added to the chat. Questions about Jira, Bitbucket, Calendar or documents move to a private line (speech to text, Groq, a voice of the device) for the rest of the call, which is also used when the live service is busy.

**Singing:** say or type "sing a song" and it sings at once, in the language and mood you want. The voice model only speaks the words; JaskAi's own singing engine, on your device, puts each syllable on a note of a raga and on the beat, holds the vowels, and plays tanpura, tabla and flute. It makes up a new song each time. Words of film and album songs belong to their writers, so for those it sings a new song with the same feeling. It needs the live voice; in private chats it writes the song instead.

**Mimicry:** "mimic me" plays you back as a friendly roast, made from how you really talk in the chat. It copies the manner, not your voice. It also plays characters, such as a news reader or a strict teacher, but not real, named people.

**Name a song:** in the + menu, or ask "what song is this?" in text or in a call. It listens for 12 seconds, describes the music, checks the words it heard on the web, and says how sure it is. It is not a fingerprint service, so songs without clear singing can stay unnamed. The recording goes to Google's free AI and is not saved.

**Learning:** JaskAi remembers what a signed-in person tells it about themselves and how they like their answers, in every later chat and call. They can see, add, delete or switch it off in Settings. Passwords, codes, long numbers and private chats are never learned from. Wishes, complaints and thumbs down reach the super admin under Admin, Learning, without names; one tap turns a note into a rule for everyone. The AI models themselves are not retrained.

**Deep thinking:** in the + menu. Two models solve the question separately, then the answer is written after comparing and checking both. Slower, and better for hard questions.

**Code:** coding questions go to the strongest free model first. Code blocks have Copy, and JavaScript and web pages have Run: they run in a sealed frame with no network, no storage and no access to the app.

**Meeting notes:** after a call, "Write notes" gives a summary, decisions, action items with owner and date, open questions and risks, ready to copy or to paste into Jira. The notes are not saved on the server and do not go to Google.

**Agent:** switch it on in the + menu and give a goal instead of a question. The AI plans, uses one tool after another (web search, links, weather, calculator, your documents, Jira, Bitbucket, Calendar), looks at each result and goes on until the goal is reached, with every step shown. It reads and prepares; it never sends, deletes or changes anything. Once it has opened something private, it stops using Google's free AI and the web for the rest of that run. Needs the "Agent and documents" privilege, 15 runs a day.

**Documents (RAG):** add PDF, Word, text or code files (25 files of 4 MB each). They are cut into passages, and an embedding model inside this app turns each into numbers that stand for its meaning. A question then finds the passages that fit by meaning and by words, and the answer names the document. Text is stored encrypted.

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
| `ANTHROPIC_API_KEY` | One of these | Answers from Claude, with web search |
| `OPENAI_API_KEY` | One of these | Answers from GPT Instant (`chat-latest`), with web search. Paid. Recordings and captions too, when there is no Groq key |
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

Uses [semantic versioning](https://semver.org): fixes change the last number, features the middle one, big changes the first.

| Version | What changed |
|---|---|
| 3.9.0 | Voice calls and songs have their own daily limit: 20 for users, set by the super admin; none for admins and the super admin |
| 3.8.0 | Shows its version next to the name and the exact AI model under every answer, and answers "which model are you" exactly |
| 3.7.0 | Real singing: every syllable on a sa re ga ma note and on the beat, with tanpura, tabla and flute |
| 3.6.1 | Songs are always newly made up, never lines of film songs; mimicry leaves worries and family out; typed questions in a call are kept in the chat |
| 3.6.0 | Mimicry: "mimic me" gives a friendly roast of how you talk; characters such as a news reader or cricket commentator |
| 3.5.0 | Sings: ask for a song by voice or text and it sings at once |
| 3.4.1 | Better Telugu, Hindi and other languages: the quick second service answers only in English |
| 3.4.0 | Names songs, any language, matches the tone and mood of the speaker, free tries start again every midnight |
| 3.3.0 | Learns: remembers each person across chats, and collects wishes and problems for the owner, who can turn them into rules. Jokes back with a light roast when the talk is funny. Faster first word: two services race |
| 3.2.0 | Answers the feeling first, with the full range of human emotion in voice and text |
| 3.1.1 | Listens to the end of a sentence, follows instructions exactly and for the whole chat |
| 3.1.0 | Real Indian voices, female or male on request, and foreign accents only when asked for |
| 3.0.0 | Deep thinking, much stronger coding with Run, a five times larger context window, notes and action items for meetings, encrypted activity log, download of your own data |
| 2.25.1 | Voice calls connect at once: a setting that the voice model refuses was removed |
| 2.25.0 | Voice mode: a smooth liquid circle and a warmer voice |
| 2.24.0 | Voice conversation with a natural voice and interruptions; much better hearing of Indian English and mixed languages |
| 2.23.0 | Agent mode, documents with embeddings and search by meaning (RAG), context window for long chats, one login for Jira and Bitbucket, WhatsApp number and people |
| 2.22.0 | Connectors: Jira, Bitbucket and Google Calendar (read-only, each person connects their own), and WhatsApp messages ready to send |
| 2.21.0 | Easy-to-read conversation with message bubbles instead of terminal text. Replies like a caring elder sibling, with emojis, and remembers more of the chat |
| 2.20.1 | The free-tries note is no longer cut off for guests on wide screens |
| 2.20.0 | New layout: compact side menu that folds away, pinned chats, account at the bottom, message box in the middle until the first question. Every section fits every screen, from small phones to wide monitors. Sharp festival pictures at full screen resolution |
| 2.19.1 | Switching a phone to "Desktop site" keeps you signed in and shows a readable size |
| 2.19.0 | Festival shows look and sound real: lamps, fire, fireworks, colour powder, petals and snow with real physics, each in the order of its ritual, with matching sound |
| 2.18.1 | Answers the whole question when part of it is about the maker |
| 2.18.0 | Talks like a person and meets the mood. Shares only the maker's name and profession. Festival look on real festival days only, with no settings |
| 2.17.0 | "Is this you?": a device already signed in approves a new one by tapping the matching number. Google Authenticator is gone |
| 2.16.0 | Guests can try it without an account: 2 typed questions, 2 voice questions, 2 practice rounds. Google Authenticator is part of every sign-in |
| 2.15.4 | Hears better: whole sentences instead of pieces, no push towards technical words in Ask, a second try when unclear or in another language, and unclear words are shown for checking before they are sent |
| 2.15.3 | Sources are up to three small links under the answer |
| 2.15.2 | Says truthfully that its answers come from other companies' AI models |
| 2.15.1 | A slow Gemini no longer holds up an answer: about 5 seconds for a short one, 14 for a detailed one, then Groq answers |
| 2.15.0 | Free Gemini answers (Gemini 4 Hydrogen first), moving to the next free model by itself when a limit is reached |
| 2.14.0 | GPT Instant, the model ChatGPT uses now, as a paid choice that the super admin switches on per person. Hearing and lookups stay on the free service |
| 2.13.2 | Portfolio assistant: fewer false alarms in the answer check, reasons in the log |
| 2.13.1 | The portfolio assistant is kept fully apart: every question and answer is checked, and it speaks only about the portfolio |
| 2.13.0 | New layout with a side menu and separate chats, locked sections shown with a lock, misspelt and misheard questions understood, festival decorations once after sign-in |
| 2.12.1 | Says plainly when pictures need the Cloudflare key |
| 2.12.0 | Live data in every answer: today's date and festival, news, prices, scores, office holders, exchange rates and web search. Weather and trains are now part of Ask |
| 2.11.1 | Only the super admin can see people. The Admin role no longer has a view of them |
| 2.11.0 | Pictures on request (3 a day by default) and real maps |
| 2.10.0 | Flying symbols, corner scenes and a short tune for every festival |
| 2.9.0 | Opens at once from the device, server moved to Mumbai next to the database, Ramzan look |
| 2.8.0 | Festival looks that change by themselves, smoother answers and scrolling |
| 2.7.2 | Train numbers and clear weather questions go straight to the live lookup, also when speech is misheard |
| 2.7.1 | Fixed weather and train questions that were answered with "I cannot check" |
| 2.7.0 | Reads pasted links and public code, live weather, live Indian train status, and an AI on/off switch for the super admin |
| 2.6.0 | Accounts, Google sign-in, roles, privileges, daily limits, admin panel and activity log |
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

## Next

A native desktop app for Linux and Windows, for listening and speaking practice.

## Licenses and data

The embedding model in `lib/model` is all-MiniLM-L6-v2 (Apache 2.0), run by ONNX Runtime Web (MIT). PDF text is read with unpdf (MIT).

Weather data by [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0, its free service is for non-commercial use), with [MET Norway](https://www.met.no/en) as backup. Train status by [RailRadar](https://railradar.in/).

The voice detector and its runtime are MIT licensed. See `public/vad/LICENSES.txt`.
