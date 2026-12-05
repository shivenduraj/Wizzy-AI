# Wizzy AI — Repeatable Security Regression Tests

All automated security tests live in [`backend/tests/security.test.js`](./backend/tests/security.test.js) and run alongside [`backend/tests/api.test.js`](./backend/tests/api.test.js) via Jest + Supertest + MongoMemoryServer.

## How to Run

```bash
cd backend
npm test
```

*(On macOS with Homebrew MongoDB 9+, pass `MONGOMS_SYSTEM_BINARY=/opt/homebrew/bin/mongod npm test`.)*

---

## Test Matrix (`security.test.js`)

| ID | OWASP / Category | Attack Scenario Tested | Expected Result |
| :--- | :--- | :--- | :--- |
| **SEC-01** | API2 / Broken Auth | Unauthenticated requests to all 12 protected API endpoints (`/api/history`, `/api/chats`, `/api/documents`, `/api/images`, `/api/agents`, `/api/data`, `/api/memory`, `/api/presentations`, `/api/workflows`, `/api/schedules`, `/api/users/profile`, `/api/admin/health`) | `401 Unauthorized` |
| **SEC-02** | API5 / BFLA & Mass Assignment | Normal user registers with `role: 'admin'` and attempts `/api/admin/health` & `/api/admin/users` | Role forced to `'user'`; admin routes return `403 Forbidden` |
| **SEC-03** | Auth / Session Mgmt | Tampered JWT signature, expired JWT, and JWT revoked via `/api/auth/logout` | `401 Unauthorized` |
| **SEC-04** | API1 / BOLA (IDOR) | User A attempts to delete User B's indexed Document and AI Memory | `404 Not Found` (strict `userId` scoping) |
| **SEC-05** | A03 / Injection | NoSQL operator injection (`{"$ne": ""}`) on login + `__proto__` prototype pollution on registration | Operators stripped (`400`); `({}).polluted` remains `undefined` |
| **SEC-06** | A07 / Account Takeover | `POST /api/auth/forgot-password` when `NODE_ENV=development` | `200 OK` without `resetToken` in response JSON |
| **SEC-07** | A01 / OAuth CSRF | `GET /api/auth/google/callback` with missing or forged `state` parameter | Redirects with `oauth_error=` (no session issued) |
| **SEC-08** | File Upload & PII | SVG/XSS `data:image/svg+xml` avatar upload + API key saved into AI Memory | Rejected with `400 Bad Request` |
| **SEC-09** | LLM02 / LLM06 | AI response containing `AIza...` / `sk-...` key patterns + `calculate` tool with `process.exit(1)` | Keys scrubbed to `[REDACTED_KEY]`; code execution rejected |
| **SEC-10** | ReDoS | Admin user search with `(a+)+$` regex metacharacters | Metacharacters escaped safely; returns `200 OK` |
