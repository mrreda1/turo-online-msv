# Exam platform

Token-based exam site. Express + SQLite (MVC) API, React frontend.
Correct answers live only in the database and never reach the browser; grading happens on the server.

## Run it

```bash
npm run install:all
cp backend/.env.example backend/.env     # set JWT_SECRET (and ADMIN_* if you want different credentials)
npm run seed                             # optional: imports the AU Transfer of Liability exam (25 questions)

# development (two terminals)
npm run dev:api                          # http://localhost:4000
npm run dev:web                          # http://localhost:5173 (proxies /api)

# production (single process)
npm run build && npm start               # API + built React app on http://localhost:4000
```

Admin login: `/login-as-admin` — username `admin`, password `Turo@adm!n$kangaroo`
(override with `ADMIN_USERNAME` / `ADMIN_PASSWORD` in `backend/.env`; change the JWT secret before deploying).

## Flow

1. Admin adds users (employee ID digits only, name, email), creates an exam (LOB, time limit, pass mark, questions), then generates tokens for selected users.
2. The token list (user → token) can be downloaded as CSV or printed to hand out.
3. Examinee opens `/`, enters the token, and the exam loads with a server-enforced timer. Question and answer order is shuffled per attempt.
4. Submitting POSTs the chosen answer IDs to `/api/exam/submit`; the server grades against the DB, stores the attempt, and returns the score.
5. Admin reviews everything under Results (filter by exam / LOB / person, per-question detail, CSV export).

## Rules enforced by the server

- Tokens are single-use. Refreshing mid-exam resumes the same attempt with the remaining time.
- The deadline is stored server-side. A submission later than `SUBMIT_GRACE_SECONDS` (default 30) after the deadline is recorded as timed out and not graded.
- Bulk token generation skips users who already have an unused/in-progress token for that exam. Completed users can be issued a new token for a retake.
- Questions are locked once an exam has attempts (so results stay accurate); title, time, pass mark and active flag stay editable.
- Exam "Show correct answers" is off by default; when off, examinees only see which questions were right or wrong.
- Admin login is rate-limited; exam endpoints are rate-limited too.
- `EMPLOYEE_ID_LENGTH` in `.env` fixes the digit count (0 = any length).

## Structure (MVC)

```
backend/src
  models/        SQL access (user, exam, token, attempt)
  controllers/   request handling + validation
  routes/        /api/exam/*  and  /api/admin/*
  middleware/    admin JWT auth, error handling
  db/            schema.sql, database.js, seed.js
frontend/src
  pages/         Home (token), Exam, Result, admin/*
```

## Importing questions

Admin → Exams → Import JSON, or `npm run seed path/to/file.json`. Format:
`{ "lob": "au", "title": "...", "duration_minutes": 30, "questions": [{ "q": "...", "options": ["A","B"], "answer": 0 }] }`