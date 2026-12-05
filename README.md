# Wizzy AI – Comprehensive Full-Stack AI Productivity Platform

Wizzy AI is a full-stack AI productivity platform built with **HTML5, Tailwind CSS, Vanilla JavaScript**, **Node.js, Express.js**, **MongoDB & Mongoose**, **JWT + Google/GitHub OAuth**, and **free-tier AI & open-source services** (see [FREE_SERVICES.md](./FREE_SERVICES.md)).

- **Live Frontend (Vercel):** https://wizzy-ai-studio.vercel.app
- **Live Backend (Render):** https://wizzy-ai-backend.onrender.com

---

## Key Features

### AI Studios & Productivity Workspaces
- **AI Chat (`chat.html`)**: Multi-turn SSE streaming, persistent threads (`ChatThread`), **Research Mode with Citations** (Wikipedia & DuckDuckGo zero-key search), **Chat with Documents** (PDF, DOCX, TXT chunking & page-cited RAG), and **Voice AI** (Web Speech API STT/TTS).
- **Content & Coding Studio (`workspace.html`)**: Text Generation, Summarization, Rewriting, Grammar, Q&A, Creative Writing, plus **Upgraded Coding Studio** (`Generate`, `Explain`, `Debug`, `Code Review`, `Unit Tests`, multi-file context, line-by-line Diff view, and sandboxed HTML/CSS/JS preview).
- **Image Studio (`image-studio.html`)**: Text-to-image generation with styles, aspect ratios, quality, variations, gallery history, plus Multimodal Vision Image Analysis.
- **AI Agents & Multi-Agent Team (`agent.html`)**: Plan → Approve → Execute workflow engine with live SSE progress, Pause/Resume/Stop/Retry, and **Multi-Agent Collaboration** (`Researcher`, `Analyst`, `Writer`, `Coder`, `Reviewer`).
- **Data Analysis Studio (`data-studio.html`)**: Local CSV & Excel parsing (`xlsx`), missing-value & numeric statistics, interactive `Chart.js` visualizations, AI insights, and saved analyses.
- **Slides Studio (`slides.html`)**: AI Presentation Generator with editable slides, speaker notes, themes, **PPTX** export (`PptxGenJS`), and **PDF** print export.
- **Visual Workflow Builder & Scheduling (`workflows.html`)**: Drag-and-drop DAG canvas compiling into `AgentTask`, cycle detection, and timezone-aware cron scheduling.
- **AI Memory & Recommendations (`profile.html`, `dashboard.html`)**: User-controlled memory preferences (with sensitive-credential guard) and personalized tool recommendations.
- **Unified Activity History (`history.html`)**: Tabbed archive for AI Generations, Generated Images, and Agent Tasks, with voice search, Read Aloud, tags, favorites, export, and public share links (`share.html`).

### Security, Quotas & Administration
- **Authentication & Session Control:** `bcryptjs` password hashing, JWT authentication with server-side revocation (`tokenVersion`), Active Sessions & Login Activity Log, Logout All Devices, Forgot/Reset Password, and Self-Service Account Deletion.
- **Role-Based Access Control (RBAC):** `protect` + `authorize('admin')` middleware protecting `/api/admin/*`.
- **Rate Limiting & Daily Quota:** Express rate limiters (`authLimiter`, `aiLimiter`) plus per-user **Daily AI Usage Quota** (`dailyQuotaGuard`, `429` enforcement, and live workspace quota meter).
- **Admin Dashboard & System Health Panel (`admin.html`):** Live database status, server uptime, Node/heap memory metrics, Gemini key status, platform counters, top AI features, recent activity, and searchable user role management.

### Analytics, History & Sharing
- **Dashboard Usage Analytics:** Total generations, date-range filters (`7 / 15 / 30 / custom`), and usage by tool.
- **Activity History (`history.html`):** Search, feature & tag filters, favorites, custom tags (`PATCH /api/history/:id/tags`), bulk delete, JSON/CSV/Markdown/TXT export, and **Shareable Public Read-Only Links** (`share.html`).
- **PWA & Theme Support:** Installable Progressive Web App (`manifest.json`, `sw.js`) with Dark/Light theme toggle.

---

## System Architecture

```mermaid
flowchart LR
  User["Browser / PWA Client (Vercel / localhost:5501)"] -->|"REST JSON + JWT / SSE"| API["Express.js API Server (Render / localhost:5050)"]
  API -->|"Auth, RBAC, Rate Limit & Daily Quota"| MW["Middleware (protect, authorize, dailyQuotaGuard)"]
  MW -->|"Mongoose ODM"| DB[("MongoDB Atlas / Local MongoDB")]
  API -->|"HTTPS / Streaming"| AI["Google Gemini / OpenAI API"]
```

---

## Database Schema (MongoDB / Mongoose)

```mermaid
erDiagram
  USER ||--o{ AI_HISTORY : creates
  USER ||--o{ CHAT_THREAD : owns
  USER ||--o{ PRESET : saves

  USER {
    ObjectId _id
    string name
    string email
    string password
    string role
    number tokenVersion
    string customInstructions
    array loginHistory
  }
  AI_HISTORY {
    ObjectId _id
    ObjectId userId
    string feature
    string userInput
    string aiResponse
    boolean isFavorite
    array tags
    string shareId
    boolean isPublic
  }
  CHAT_THREAD {
    ObjectId _id
    ObjectId userId
    string title
    array messages
  }
  PRESET {
    ObjectId _id
    ObjectId userId
    string label
    string feature
    string prompt
  }
```

---

## API Endpoints Summary

| Group | Endpoints | Auth |
| --- | --- | --- |
| **Health** | `GET /api/health` | Public |
| **Auth** | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password` | Public / JWT |
| **AI** | `GET /api/ai/quota`, `POST /api/ai/stream`, `POST /api/ai/chat/stream`, `POST /api/ai/image-analyze`, `POST /api/ai/enhance-prompt`, `POST /api/ai/{generate,summarize,rewrite,grammar,ask,creative}` | JWT + Quota |
| **Chats** | `GET /api/chats`, `GET /api/chats/:id`, `DELETE /api/chats/:id` | JWT (Owner) |
| **History** | `GET /api/history`, `GET /api/history/stats`, `GET /api/history/:id`, `PATCH /api/history/:id/{favorite,tags,share}`, `GET /api/history/shared/:shareId`, `DELETE /api/history/:id`, `DELETE /api/history/bulk`, `DELETE /api/history` | JWT / Public Share |
| **Presets** | `GET /api/presets`, `POST /api/presets`, `DELETE /api/presets/:id` | JWT (Owner) |
| **Users** | `GET /api/users/profile`, `PUT /api/users/profile`, `PUT /api/users/password`, `DELETE /api/users/profile`, `GET /api/users/sessions`, `POST /api/users/logout-all` | JWT |
| **Admin** | `GET /api/admin/health`, `GET /api/admin/users`, `PATCH /api/admin/users/:id/role` | JWT + Admin |

---

## Project Structure
```text
Wizzy-AI/
├── frontend/
│   ├── index.html, register.html, login.html, reset-password.html
│   ├── dashboard.html, workspace.html, history.html, profile.html, admin.html, share.html
│   ├── manifest.json, sw.js, assets/icon.svg
│   ├── css/style.css
│   └── js/{config,auth,dashboard,ai,history,profile,admin,share}.js
├── backend/
│   ├── config/database.js
│   ├── controllers/{auth,ai,chat,history,preset,user,admin}Controller.js
│   ├── middleware/{auth,error,rateLimit}Middleware.js
│   ├── models/{User,AIHistory,ChatThread,Preset}.js
│   ├── routes/{auth,ai,chat,history,preset,user,admin}Routes.js
│   ├── services/aiService.js
│   ├── tests/api.test.js
│   ├── server.js, package.json, .env.example
├── docs/
│   ├── API_DOCUMENTATION.md
│   └── TEST_REPORT.md
├── render.yaml
└── vercel.json
```

---

## Local Setup & Automated Testing

### 1. Backend Setup
```bash
cd backend
npm install
cp .env.example .env
```
Configure `backend/.env` (`PORT=5050`, `MONGO_URI`, `JWT_SECRET`, `GEMINI_API_KEY`, `CORS_ORIGINS`), then run:
```bash
npm run dev   # or npm start
```

### 2. Frontend Setup
```bash
python3 -m http.server 5501 --directory frontend
```
Open `http://localhost:5501` in your browser. `frontend/js/config.js` automatically targets `http://localhost:5050/api` when running locally.

### 3. Run Automated Tests (33 Jest + Supertest Tests)
```bash
cd backend
npm test
```
> On macOS with Homebrew MongoDB, run: `MONGOMS_SYSTEM_BINARY=/opt/homebrew/bin/mongod npm test`

---

## Documentation
- [REST API Documentation](docs/API_DOCUMENTATION.md)
- [Functional & Security Test Report](docs/TEST_REPORT.md)
