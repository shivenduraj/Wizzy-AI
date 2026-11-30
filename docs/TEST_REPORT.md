# Nexora AI – Functional & Security Test Report

## Automated Test Suite (Jest + Supertest + MongoDB Memory Server)

| # | Test Scenario | Expected Result | Status |
|---|---|---|---|
| 1 | Health check (`GET /api/health`) | Returns `200 OK` with service status | Passed |
| 2 | User registration with valid data | Creates user (`201`), returns JWT, hashes password with bcryptjs | Passed |
| 3 | Invalid registration & duplicate email | Returns `400` for invalid fields and `409` for duplicate email | Passed |
| 4 | User login (valid & invalid credentials) | Returns `200` + JWT on valid login, `401` on wrong password | Passed |
| 5 | Protected route access control | Returns `401` for missing, invalid, or expired JWT tokens | Passed |
| 6 | AI input validation | Rejects empty/whitespace and >5000 char inputs with `400` | Passed |
| 7 | AI generation & MongoDB persistence | Returns `200` with AI response and saves record to `AIHistory` | Passed |
| 8 | AI provider failure handling | Returns `502` gracefully without exposing stack traces | Passed |
| 9 | User-level data isolation | User B cannot view or delete User A's history (`404`) | Passed |
| 10 | User profile retrieval & update | `GET` and `PUT /api/users/profile` return updated user data | Passed |

## Security Controls Verified
- Passwords hashed with `bcryptjs` (12 salt rounds); password field excluded by default (`select: false`).
- `helmet()` HTTP security headers enabled on all Express responses.
- `cors()` restricted to configured `CORS_ORIGINS`.
- `express-rate-limit` applied to `/api/auth/register`, `/api/auth/login`, and `/api/ai/*`.
- Secrets (`JWT_SECRET`, `MONGO_URI`, `GEMINI_API_KEY`) loaded from `.env` and excluded from Git via `.gitignore`.
