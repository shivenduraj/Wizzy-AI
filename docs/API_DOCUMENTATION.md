# Nexora AI – REST API Documentation

Base URL (Local): `http://localhost:5000/api`  
Base URL (Production): `https://<your-render-service>.onrender.com/api`

All private endpoints require the header:
`Authorization: Bearer <jwt_token>`

---

## 1. Health Check
- **GET `/api/health`**
  - **Auth:** Public
  - **Response (`200 OK`):** `{ "status": "ok", "service": "Nexora AI Backend", "timestamp": "..." }`

---

## 2. Authentication Endpoints

### Register User
- **POST `/api/auth/register`**
- **Auth:** Public (Rate-limited)
- **Body:** `{ "name": "Alex Rivera", "email": "alex@example.com", "password": "password123" }`
- **Response (`201 Created`):** `{ "message": "Registration successful.", "token": "...", "user": { "id", "name", "email", "createdAt" } }`
- **Errors:** `400` validation error, `409` duplicate email

### Login User
- **POST `/api/auth/login`**
- **Auth:** Public (Rate-limited)
- **Body:** `{ "email": "alex@example.com", "password": "password123" }`
- **Response (`200 OK`):** `{ "message": "Login successful.", "token": "...", "user": { "id", "name", "email", "createdAt" } }`
- **Errors:** `400` missing fields, `401` invalid credentials

### Get Current User
- **GET `/api/auth/me`**
- **Auth:** Bearer Token
- **Response (`200 OK`):** `{ "user": { "id", "name", "email", "createdAt" } }`

---

## 3. Generative AI Endpoints
All AI endpoints require a valid Bearer token, are rate-limited, enforce a `5000` character limit, and automatically save successful generations to MongoDB.

- **POST `/api/ai/generate`** – AI Text Generation (`{ "text": "..." }`)
- **POST `/api/ai/summarize`** – Text Summarization (`{ "text": "..." }`)
- **POST `/api/ai/rewrite`** – Content Rewriting (`{ "text": "...", "tone": "Professional" }`)
- **POST `/api/ai/grammar`** – Grammar Correction (`{ "text": "..." }`)
- **POST `/api/ai/ask`** – Question Answering (`{ "text": "..." }`)
- **POST `/api/ai/creative`** – Creative Content Generation (`{ "text": "..." }`)

**Success Response (`200 OK`):**
```json
{
  "feature": "AI Text Generation",
  "response": "...",
  "historyId": "...",
  "createdAt": "..."
}
```

---

## 4. History Endpoints

- **GET `/api/history?limit=50`** – Get logged-in user's AI history (newest first).
- **GET `/api/history/:id`** – Get a specific history record owned by the user (`404` if not found or owned by another user).
- **DELETE `/api/history/:id`** – Delete a specific history record owned by the user.

---

## 5. User Profile Endpoints

- **GET `/api/users/profile`** – Get user profile.
- **PUT `/api/users/profile`** – Update `name` and/or `email` (`409` if email already in use).
