# Wizzy AI — Free Services & Open-Source Libraries

Wizzy AI strictly uses **free-to-use APIs, zero-key public endpoints, and open-source libraries** with **no paid subscriptions, no credit card requirements, and no automatic paid upgrades**.

---

## 1. AI & Generation Services

| Service / Library | Purpose | API Key Required? | Billing Required? | Free Limits & Notes | Fallback Behavior |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Google Gemini API** (`gemini-3.5-flash-lite` / `gemini-flash-lite-latest`) | Chat, Content Studio, Code Studio, Vision Analysis, Agent Planning & Synthesis | Yes (`GEMINI_API_KEY` via Google AI Studio) | No | Google AI Studio free tier has per-minute (RPM) and per-day (RPD) rate limits. | Automatically retries across configured free-tier Gemini model aliases on `429`/`503`/`404`. Never switches to a paid billing tier. |
| **Groq** (`llama-3.3-70b-versatile`) | Optional fast free LLM provider (selectable on UI or `.env`) | Yes (`GROQ_API_KEY` or browser BYOK) | No | Free tier at `console.groq.com` with RPM/RPD limits. | User can switch back to Gemini or another provider in UI. |
| **OpenRouter** (`meta-llama/llama-3.3-70b-instruct:free`) | Optional free community models (`:free` suffix) | Yes (`OPENROUTER_API_KEY` or browser BYOK) | No | Free `:free` models require no credit card; subject to daily free-model limits. | User can switch providers anytime in UI. |
| **Ollama** (`llama3.2`) | 100% local offline LLM execution | No (`OLLAMA_BASE_URL=http://localhost:11434`) | No | Runs locally on user's machine; requires Ollama installed locally. | Standard cloud free providers remain available. |
| **AI Horde (`aihorde.net`)** | Text-to-Image generation | No (`0000000000` anonymous key) or optional free account key | No | Community-powered Stable Diffusion workers; anonymous queue may take 5–30s depending on worker load. | Primary fallback when Pollinations returns `402` or `503`. |
| **Pollinations (`image.pollinations.ai`)** | Text-to-Image generation | No (optional `POLLINATIONS_API_KEY`) | No | Anonymous Classic API may throttle under heavy load (`HTTP 402`/`503`). | Automatically falls back to **AI Horde** (`aihorde.net`). |

---

## 2. Research & Knowledge Retrieval (Zero-Key)

| Service | Purpose | API Key Required? | Billing Required? | Free Limits & Notes | Fallback Behavior |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Wikipedia OpenSearch API** (`en.wikipedia.org/w/api.php`) | Factual research & encyclopedic citations | No | No | Public read-only API; 8s request timeout. | Continues to DuckDuckGo results or Gemini synthesis if unavailable. |
| **DuckDuckGo Instant Answer & HTML Search** (`api.duckduckgo.com`, `html.duckduckgo.com`) | Web search snippets, titles, and source URLs with `[1]` citations | No | No | Zero-key public endpoints; URLs are sanitized (`http:`/`https:` only) and `uddg` redirects are unwrapped server-side. | Falls back to Wikipedia and/or Gemini brief if network search yields 0 results. |

---

## 3. Browser-Native & Open-Source Frontend Libraries

| Library / API | Purpose | API Key Required? | Billing Required? | Compatibility & Restrictions | Fallback Behavior |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Web Speech API** (`SpeechRecognition` / `speechSynthesis`) | Voice-to-Text dictation & Read-Aloud TTS in Chat, Workspace, and Agent | No | No | Runs locally in supported browsers (Chrome, Edge, Safari). Never records automatically. | Displays a friendly compatibility toast and disables active mic state if unsupported or permission is denied. |
| **PDF.js (`3.11.174`)** | Client-side PDF text extraction in Workspace, Chat & Agent | No | No | MIT/Apache-2.0 open-source library loaded via CDN. | Supports `.txt`, `.md`, `.csv`, `.json` natively via `File.text()`. |
| **Mammoth.js (`1.8.0`)** | Client-side `.docx` text extraction for Chat with Documents | No | No | BSD-2-Clause open-source library loaded via CDN. | Supports `.txt` / `.md` / `.pdf` independently. |
| **SheetJS (`xlsx` `0.18.5`) & Chart.js (`4.4.3`)** | Client-side CSV/Excel parsing, statistics & interactive charts in Data Studio | No | No | Open-source libraries loaded via CDN; cell formula prefixes sanitized. | Pure local browser processing (5 MB cap). |
| **PptxGenJS (`3.12.0`)** | Client-side `.pptx` presentation export in Slides Studio | No | No | MIT open-source library loaded via CDN; PDF export via browser `@media print`. | Print-to-PDF remains available if PPTX CDN is blocked. |
| **Gemini `text-embedding-004` + Lexical Cosine** | Document chunk indexing & RAG retrieval | Optional (`GEMINI_API_KEY`) | No | Uses free Gemini embeddings when available (up to 15 chunks/doc). | Automatic zero-key TF/lexical scoring fallback if embedding API is unavailable or rate-limited. |
| **Tailwind CSS & Material Symbols** | Responsive UI styling & iconography | No | No | Free CDN & Google Fonts. | Standard system sans/mono font fallbacks. |

---

## 4. Infrastructure & Setup Notes

- **Database**: MongoDB (local `mongod` or MongoDB Atlas M0 Free Forever cluster).
- **Email (Optional)**: `nodemailer` SMTP configuration (`SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`) for password reset emails; falls back cleanly to dev/log output when SMTP is not configured.
- **Local Testing**: Jest + Supertest + `mongodb-memory-server` (or local `/opt/homebrew/bin/mongod` via `MONGOMS_SYSTEM_BINARY`).
- **Workflow Scheduling**: Pure Node.js in-process 60s cron ticker (`schedulerService.js`) with timezone support via `Intl.DateTimeFormat` — zero paid worker/queue services. On free sleeping hosts (e.g., Render Free Tier), background crons only fire while the server is awake; users can trigger **Run Now** anytime or use a free external cron ping.
