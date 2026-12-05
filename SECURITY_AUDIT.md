# Wizzy AI — Security Assessment & Hardening Report

## 1. Executive Security Summary

A full-stack red-team security assessment was conducted against the **Wizzy AI** local codebase (`Node.js / Express`, `MongoDB / Mongoose`, `Vanilla JS / Tailwind CSS`), covering authentication, session management, access control (BOLA/BFLA), injection vectors, file/document processing, AI/LLM-specific threats, secrets management, and dependency security.

- **7 confirmed security weaknesses** (1 High, 4 Medium, 2 Low) were identified, remediated directly in the codebase, and verified with automated regression tests.
- **Dependency Audit (`npm audit --omit=dev`)**: **0 vulnerabilities** across 110 production packages (455 total).
- **Git Secret Scan**: **0** `.env` or secret files committed in git history.
- **Final Verification**: **60 / 60** automated Jest tests passing (`50` in `api.test.js` + `10` in `security.test.js`).

---

## 2. Application Attack Surface

| Surface | Endpoints / Files | Auth / Guard |
| :--- | :--- | :--- |
| **Public Auth & OAuth** | `/api/auth/{register,login,forgot-password,reset-password,google,github,oauth/providers}` | `authLimiter` (25 req / 15m) + OAuth HMAC `state` |
| **Public Read-Only** | `/api/health`, `/api/history/shared/:shareId` | `authLimiter` on `/shared/:shareId` |
| **AI Generation & Chat** | `/api/ai/{stream,chat/stream,image-analyze,generate,summarize,rewrite,grammar,ask,creative,enhance-prompt,quota,providers}` | `protect` (JWT + `tokenVersion`), `aiLimiter`, `dailyQuotaGuard` |
| **Image Studio** | `/api/images`, `/api/images/generate`, `/api/images/:id` | `protect`, `aiLimiter` + `dailyQuotaGuard` on `/generate`, `userId` scoping |
| **AI Agents & Workflows** | `/api/agents/*`, `/api/workflows/*`, `/api/schedules/*` | `protect`, `aiLimiter` + `dailyQuotaGuard` on execution, DAG cycle guard, `userId` scoping |
| **Documents, Data, Memory, Slides** | `/api/documents/*`, `/api/data/*`, `/api/memory/*`, `/api/presentations/*` | `protect`, `userId` ownership isolation, sensitive-data regex guard |
| **Admin Dashboard** | `/api/admin/{health,users,users/:id/role}` | `protect` + `authorize('admin')` RBAC |
| **Frontend Client** | `frontend/*.html`, `frontend/js/*.js` | `escapeHtml`, sandboxed `iframe` (`sandbox="allow-scripts"`), local-only BYOK key storage |

---

## 3. Vulnerabilities Discovered & Severity

| ID | Severity | Vulnerability | Location | Status |
| :--- | :--- | :--- | :--- | :--- |
| **VULN-01** | **High** | Password reset `resetToken` exposed in JSON response whenever `NODE_ENV !== 'production'` (e.g. `development` or unset) | `backend/controllers/authController.js` | **FIXED** |
| **VULN-02** | **Medium** | OAuth start/callback lacked cryptographic `state` parameter (Login CSRF) | `backend/controllers/authController.js` | **FIXED** |
| **VULN-03** | **Medium** | Missing global NoSQL `$`-operator and prototype-pollution (`__proto__`) request sanitizer | `backend/server.js` | **FIXED** |
| **VULN-04** | **Medium** | Unescaped regex metacharacters in Admin user search (`$regex` ReDoS risk) | `backend/controllers/adminController.js` | **FIXED** |
| **VULN-05** | **Medium** | Indirect prompt-injection boundary & API-key echo redaction missing on RAG/Research/LLM outputs | `backend/controllers/aiController.js`, `backend/services/aiService.js` | **FIXED** |
| **VULN-06** | **Low** | Missing public-HTTPS / private-IP SSRF validation on upstream AI Horde image download URL | `backend/services/imageService.js` | **FIXED** |
| **VULN-07** | **Low** | Public `/api/history/shared/:shareId` lacked rate limiting & `trust proxy` was unset | `backend/routes/historyRoutes.js`, `backend/server.js` | **FIXED** |

---

## 4. Reproduction Evidence (Synthetic Accounts)

1. **VULN-01**: Calling `POST /api/auth/forgot-password` with `{ "email": "resettarget@gmail.com" }` while `NODE_ENV=development` previously returned `resetToken` in the HTTP 200 JSON body, allowing unauthenticated password reset. Verified blocked after fix (`SEC-06`: `res.body.resetToken === undefined`).
2. **VULN-02**: Calling `GET /api/auth/google/callback?code=abc&state=forged_state` previously bypassed state verification. Verified blocked after fix (`SEC-07`: redirects with `oauth_error=`).
3. **VULN-03**: Sending `{ "email": { "$ne": "" }, "password": { "$ne": "" } }` to `/api/auth/login` and `__proto__` on `/api/auth/register`. Verified sanitized (`SEC-05`).
4. **VULN-04**: Sending `search=(a+)+$` to `/api/admin/users` as an admin. Verified metacharacters escaped (`SEC-10`).
5. **VULN-05**: Passing `AIza...` / `sk-...` strings through `redactSecrets()` and `<UNTRUSTED_CONTEXT>` framing for RAG/Research (`SEC-09`).

---

## 5. Security Fixes Implemented

1. **`authController.js`**: Restricted `resetToken` response exposure strictly to `process.env.NODE_ENV === 'test'`. Added HMAC-signed short-lived `state` JWT (`signOAuthState` / `verifyOAuthState`) to Google and GitHub OAuth flows.
2. **`server.js`**: Enabled `app.set('trust proxy', 1)` for accurate IP rate-limiting behind reverse proxies and added recursive `sanitizePayload()` middleware stripping `$`-prefixed keys, `.` keys, and `__proto__`/`constructor`/`prototype`.
3. **`adminController.js`**: Escaped regex metacharacters (`/[.*+?^${}()|[\]\\]/g`) and capped search length to 80 characters in `listUsers`.
4. **`aiService.js` & `aiController.js`**: Added `redactSecrets()` on non-streaming AI outputs and wrapped retrieved RAG document chunks and web research snippets in `<UNTRUSTED_CONTEXT>` delimiters with anti-exfiltration instructions.
5. **`imageService.js`**: Added `isSafePublicHttpsUrl()` rejecting non-HTTPS and private/loopback IP ranges (`127.*`, `10.*`, `192.168.*`, `169.254.*`, `172.16-31.*`, `::1`).
6. **`historyRoutes.js`**: Applied `authLimiter` to public `GET /api/history/shared/:shareId`.

---

## 6. Failed Security Tests

- **0 failed security tests** after remediation (`10 / 10` passing in `backend/tests/security.test.js`, `50 / 50` passing in `backend/tests/api.test.js`).

---

## 7. Remaining Risks & Needs Attention

- **JWT Storage in Browser (`localStorage` / `sessionStorage`)**: **NEEDS ATTENTION (Informational)** — Standard for decoupled SPA/static Vercel + Render deployments; XSS defenses (`escapeHtml`, no `eval`, sandboxed `iframe`) mitigate token theft, and migrating to `HttpOnly; Secure; SameSite=Lax` cookies is recommended if frontend and backend share a root domain later.
- **SSE Query Token (`GET /api/agents/:id/stream?token=...`)**: **NEEDS ATTENTION (Low)** — Browser `EventSource` cannot send custom `Authorization` headers; token is verified against `tokenVersion` on the backend. Avoid logging query strings in reverse-proxy access logs.
- **Multi-Tab Rate Limiting on Render**: In-memory `express-rate-limit` resets on container restart; acceptable for single-instance free-tier hosting.

---

## 8. Dependency Audit Results

Command: `cd backend && npm audit --omit=dev --json`
- **Critical**: `0`
- **High**: `0`
- **Moderate**: `0`
- **Low**: `0`
- **Total Production Dependencies**: `110`

---

## 9. Production Security Recommendations

1. Set `NODE_ENV=production` and a strong 64-character random `JWT_SECRET` in Render environment variables.
2. Set `CORS_ORIGINS` strictly to your deployed frontend origin (never `*`).
3. Restrict MongoDB Atlas Network Access and rotate `GEMINI_API_KEY` / OAuth secrets periodically.
4. Keep `backend/tests/security.test.js` in CI so every pull request runs all 10 security regression checks.

---

## 10. Final Verification Status Matrix

| Control Area | Status |
| :--- | :--- |
| Authentication, Password Hashing & Token Revocation | **PASS** |
| Password Reset & OAuth CSRF Protection | **FIXED** |
| BOLA / IDOR & RBAC Access Control | **PASS** |
| NoSQL Injection, Prototype Pollution & ReDoS | **FIXED** |
| AI Prompt-Injection Framing & Key Redaction | **FIXED** |
| File / Avatar Upload & Sandboxed Code Preview | **PASS** |
| SSRF & Public Route Rate Limiting | **FIXED** |
| Dependency Security (`npm audit`) & Secret Hygiene | **PASS** |
