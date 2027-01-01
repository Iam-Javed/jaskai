# What works, and how we know

Audit of 1 January 2027, version 4.9.0. "Tested" means automated tests with pretend AI services, plus a real browser where noted. It does not mean that every AI answer is right.

| Area | State | Evidence and limits |
|---|---|---|
| Chat, search in chats, rename, branch, continue | Works | Tests, in daily use. No folders or archive yet |
| Quick, Balanced and Deep thinking | Works | `test/v5.test.mjs`, browser. Balanced was checked on the live app with the real AI: a six-step profit question, right, 8 sums checked. Balanced checks only sums it can read; Deep uses 4 to 5 AI calls, 40 a day |
| Checks of sums, figures, links and source numbers | Works | Code, not AI. It cannot judge opinions or facts that have no source |
| Team of nine roles | Works | Each role is tested with a planted fault. 5 runs a day, up to about 3 minutes, not in private chats |
| Agent with tools | Works | `test/agent.test.mjs`. It reads and prepares, never sends or deletes |
| Memory: see, change, delete, save, per project | Works | Tests, browser. Encrypted. 120 notes, 10 projects |
| Deep research with numbered sources | Works | Tests. Cited statements are held against their sources by a second AI call; a planted false one is caught in a test with a pretend AI. The judge can also be wrong. Needs Tavily's free plan; 5 a day. No saved research sessions yet |
| Documents: PDF, Word, Excel, PowerPoint, text, code | Works | Tests. Pictures inside slides are not read |
| Compare two documents | Works | `test/execute.test.mjs`, browser. Finds changed, added and missing statements. Tables and layout are compared only as text |
| Scheduled tasks | Works in tests | `test/execute.test.mjs`, browser. Four times of day, up to an hour late. It reads and writes, it cannot send |
| GitHub in Code: repository, file, pull request | Works in tests | Public ones only, read only |
| Photos | Works, depends on others | Google's or Groq's free plan looks at them |
| Voice, dictation, captions, translation in chat | Works, depends on others | Google, Groq and the browser. No open speech model of JaskAi's own |
| AI on this device | Partly tested | The 0.8B model ran in one desktop browser at about 10 tokens a second. Phones, Safari, WebGPU and the 2B model are not tested |
| Run written code | Partly | JavaScript and web pages, sealed. Others are shown, not run |
| Coding workspace: files, editor, search, run, tests, AI changes with review and undo, zip | Works | `test/work.test.mjs`, browser at phone and desktop size with a pretend AI. Web pages and JavaScript run. TypeScript, React, Python and others can be written and changed, not run. No code completion, no Git connection. Projects live only in the browser |
| App builder | Partly | Several files from one wish, with preview. Backends and databases are written, not run |
| API and data tools | Partly | Charts and spreadsheets are read. No API tester |
| Workflows | Partly | Scheduled questions and research. No builder with several steps |
| Trains: map, near me, boards, journeys, 3D ride | Works | `test/rail.test.mjs`, browser at phone and desktop size. Times are estimates unless a live report is shown. Timetable of 20 December 2026, renewed by hand. Free terms of Loko are for lookups by people; ask them before a commercial launch |
| Self-improvement | Works, never released one yet | From 4.6.0 every update waits for the super admin, unless "Release by itself" is switched on |
| Evaluation | Partly | 15 fixed tasks by command line (`npm run eval`). No history in the app |
| Spare AI services | Partly | Google and Groq work. Vercel's gateway refuses without a payment card, so it is no spare here. OpenRouter, Mistral and Cloudflare work only once their free keys are set |
| Offline | Works | Saved chats, sums, date, and AI on this device |
| Accessibility | Partly | Labels, keyboard and reduced motion are there. No full audit with a screen reader |
| iPhone, iPad and real Android phones | Not tested by us | Only phone-sized browser windows |

Not possible for free: always-on, powerful AI of its own. The best answers come from free plans of other companies, with daily limits.
