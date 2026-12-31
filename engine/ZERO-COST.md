# What JaskAi depends on, and what it costs

Checked on 31 December 2026. Rule: nothing here may start to charge by itself. Free plans change, so read the provider's page before you rely on a limit.

| Part | What it does | Cost | What happens at the limit | Without it |
|---|---|---|---|---|
| Vercel Hobby | Runs the app | ₹0, personal and non-commercial use | The app pauses, no bill | Any Node 24 host, `npm run dev` |
| MongoDB Atlas free cluster | Accounts, limits, log, documents | ₹0 | Writes stop, no bill | MongoDB on your own computer |
| GitHub | Code and the self-improvement worker | ₹0 for a public repository | It waits | Not needed to answer |
| Gemini free plan | Main answers, photos, voice | ₹0 as long as billing is off | The next service answers | Own engine (no voice) |
| Groq free plan | Private chats, spoken words, second answers | ₹0 | The next service answers | Own engine and own Whisper |
| Vercel AI Gateway, free models | Spare | ₹0 as long as no credits are bought | The next service answers | Not needed |
| OpenRouter, Mistral, Cloudflare | More spares, only if a key is set | ₹0 without a card | The next service answers | Not needed |
| MiniLM (Jask Embed) | Searches documents | ₹0, runs inside the app | None | Already our own |
| Jask Engine: Ollama and Qwen3.5 | Own answers, photos, code, thinking | ₹0 and your electricity | People wait in line | Free services |
| Tailscale Funnel | Reaches the engine from outside | ₹0, Personal plan, non-commercial | Slower | Another tunnel with HTTPS |
| Tavily free plan, Wikipedia | Web search | ₹0 | Wikipedia only | Answers without live facts |

**Would cost money, so it is not used:** GPU servers, Hugging Face Spaces with an own model (needs a paid plan to create), OpenAI and Anthropic APIs (off unless the owner sets a key), Vercel Pro, a larger database.

**If JaskAi is sold or earns money,** Vercel Hobby and Tailscale Personal no longer fit: both are for non-commercial use.
