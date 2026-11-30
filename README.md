# Nexora AI – Intelligent Full Stack Web Application

Nexora AI is a full-stack, AI-enabled web platform built with **HTML5, CSS3, JavaScript, Bootstrap 5**, **Node.js, Express.js**, **MongoDB & Mongoose**, **JWT Authentication**, and **Google Gemini / OpenAI Generative AI APIs**.

---

## Features
- **User Authentication & Profile Management:** Secure registration, login, JWT-protected routes, and profile editing.
- **6 Specialized AI Tools:**
  1. AI Text Generation
  2. Text Summarization
  3. Content Rewriting (with selectable tone/style)
  4. Grammar Correction
  5. Question Answering
  6. Creative Content Generation
- **Personal AI History:** Every generation is stored in MongoDB per user, with search, feature filtering, modal inspection, copy, download, and delete.
- **Security Hardening:** `bcryptjs` password hashing, `helmet` security headers, `cors` origin allowlisting, `express-rate-limit`, and centralized error handling.

---

## Project Structure
```text
Nexora-AI/
├── frontend/
│   ├── index.html
│   ├── register.html
│   ├── login.html
│   ├── dashboard.html
│   ├── workspace.html
│   ├── history.html
│   ├── profile.html
│   ├── css/style.css
│   └── js/{config,auth,dashboard,ai,history,profile}.js
├── backend/
│   ├── config/database.js
│   ├── controllers/{auth,ai,history,user}Controller.js
│   ├── middleware/{auth,error,rateLimit}Middleware.js
│   ├── models/{User,AIHistory}.js
│   ├── routes/{auth,ai,history,user}Routes.js
│   ├── services/aiService.js
│   ├── tests/api.test.js
│   ├── server.js
│   ├── package.json
│   └── .env.example
├── docs/
│   ├── API_DOCUMENTATION.md
│   └── TEST_REPORT.md
├── render.yaml
├── vercel.json
└── .gitignore
```

---

## Local Setup & Execution

### 1. Backend Setup
```bash
cd backend
npm install
cp .env.example .env
```
Edit `backend/.env` and set:
- `MONGO_URI` (local MongoDB or MongoDB Atlas connection string)
- `JWT_SECRET` (a strong random secret)
- `GEMINI_API_KEY` (from Google AI Studio) or `OPENAI_API_KEY` (with `AI_PROVIDER=openai`)

Start the backend server:
```bash
npm run dev   # or npm start
```
Backend runs at `http://localhost:5000` (health check: `GET /api/health`).

### 2. Frontend Setup
Serve the `frontend/` directory with any static server (e.g., VS Code Live Server on port `5500` or `npx serve frontend -l 5500`):
```bash
npx serve frontend -l 5500
```
Open `http://localhost:5500` in your browser. `frontend/js/config.js` automatically targets `http://localhost:5000/api` when running locally.

### 3. Run Automated Tests
```bash
cd backend
npm test
```

---

## Cloud Deployment Guide

### 1. Database (MongoDB Atlas)
1. Create a free M0 cluster on [MongoDB Atlas](https://www.mongodb.com/atlas).
2. Create a database user and allow network access (`0.0.0.0/0` for Render).
3. Copy the connection string into `MONGO_URI`.

### 2. Backend (Render)
1. Push this repository to GitHub.
2. Create a **New Web Service** on [Render](https://render.com) (or use `render.yaml` Blueprint).
3. Set Root Directory to `backend`, Build Command to `npm install`, Start Command to `npm start`.
4. Add environment variables: `NODE_ENV=production`, `MONGO_URI`, `JWT_SECRET`, `GEMINI_API_KEY`, `CORS_ORIGINS=https://your-frontend.vercel.app`.
5. Verify `https://<your-render-app>.onrender.com/api/health`.

### 3. Frontend (Vercel or Netlify)
1. Update `PRODUCTION_API_URL` in `frontend/js/config.js` with your Render backend URL (`https://<your-render-app>.onrender.com/api`).
2. Deploy the `frontend/` directory on [Vercel](https://vercel.com) or [Netlify](https://www.netlify.com).
3. Update `CORS_ORIGINS` on Render to match your live Vercel/Netlify domain.

---

## Documentation
- [REST API Documentation](docs/API_DOCUMENTATION.md)
- [Functional & Security Test Report](docs/TEST_REPORT.md)
