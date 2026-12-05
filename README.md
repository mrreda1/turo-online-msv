# Exam platform

Token-based exam site. Express API (MVC) on MongoDB Atlas, React frontend, deployable to Vercel.
Correct answers live only in the database and never reach the browser; grading happens on the server.

## Deploy to Vercel with MongoDB Atlas

### 1. Prepare Atlas

1. **Database Access**: make sure you have a database user with read and write access.
2. **Network Access**: add `0.0.0.0/0` ("Allow access from anywhere"). Vercel functions run from changing IP addresses, so a fixed allow-list will not work on the standard plan. The connection is still TLS-encrypted and password-protected, so use a long random password for the database user. (Vercel's MongoDB Atlas integration in the Marketplace, or static IPs on a paid Vercel plan, can narrow this later.)
3. **Connect > Drivers**: copy the connection string. It looks like `mongodb+srv://<user>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority`. Replace `<password>`, URL-encoding any special characters.

Collections and indexes are created automatically on the first request. There is no migration step.

### 2. Create the Vercel project

1. Push this folder to a Git repository.
2. In Vercel choose **Add New > Project** and import it. Leave the framework as **Other**; `vercel.json` already sets the install, build and output settings.
3. Add these **Environment Variables** (Production):

| Name | Value |
| --- | --- |
| `MONGODB_URI` | the connection string from step 1 |
| `JWT_SECRET` | 32+ random characters, e.g. `openssl rand -base64 48` |
| `ADMIN_USERNAME` | `admin` |
| `ADMIN_PASSWORD` | the admin password |
| `MONGODB_DB` | optional, defaults to `exam_platform` |

The app refuses to start in production if `MONGODB_URI`, `JWT_SECRET` (32+ characters) or `ADMIN_PASSWORD` is missing, so a forgotten variable shows up as a clear error in the function logs instead of a weak default. Secrets are never stored in the repository.

4. Optional: in **Settings > Functions**, set the function region to the one closest to your Atlas cluster. It shortens every request.
5. Deploy.

### 3. Load the first exam (optional)

```bash
npm run install:all
MONGODB_URI='mongodb+srv://...' npm run seed
```

This imports the AU Transfer of Liability exam (25 questions). Any other exam can be added from the admin dashboard.

Then open `https://<your-app>.vercel.app/login-as-admin`.

## Run locally

```bash
npm run install:all
cp .env.example .env       # set MONGODB_URI (an Atlas URI works) and use MONGODB_DB=exam_platform_dev
npm run seed               # optional
npm run dev:api            # http://localhost:4000
npm run dev:web            # http://localhost:5173 (proxies /api)
```

Without `MONGODB_URI` the API tries a MongoDB on `127.0.0.1:27017`. Single process, like a normal server: `npm run build && NODE_ENV=production npm start` (needs the production variables above).

## Data model

| Collection | Contents |
| --- | --- |
| `exams` | LOB (`us`, `au`, `uk`, `host_claims`, `tier1`, `spanish`, `canada_french`), title, time limit, pass mark, flags, and the **questions with their answers embedded** (each answer carries `is_correct`) |
| `users` | employee ID (digits only, unique), name, email (unique, case-insensitive) |
| `tokens` | token, exam, user, status (`unused`, `in_progress`, `completed`), optional expiry, and the user's **attempt embedded** (start, deadline, score, per-question responses) |
| `rate_limits` | counters for login and wrong-token limits |

Because an attempt lives inside its token document, starting an exam and submitting it are single atomic updates. That is what makes a double submit safe without multi-document transactions.

## How it works

1. Admin adds users, creates an exam (LOB, time limit, pass mark, questions) and generates tokens for selected users. The user-to-token list downloads as CSV or prints.
2. Examinee opens `/`, enters the token, reads the rules, then starts. The clock runs on the server.
3. Submitting POSTs the chosen answer IDs; the server grades against the database and returns the score.
4. Admin reviews everything under Results: filters, per-question detail, score spread, most-missed questions, CSV export.

## Rules enforced by the server

- Tokens are single use. Refreshing mid-exam resumes the same attempt with the time that is left.
- The deadline is stored server-side. A submission more than `SUBMIT_GRACE_SECONDS` (default 30) after it is recorded as timed out and not graded.
- Two simultaneous submits for one token: exactly one is stored, the other gets a 409.
- Question and answer order is shuffled per attempt; forged answer IDs from other questions earn no credit.
- Bulk token generation skips users who already hold an unused or in-progress token for that exam.
- Questions are locked once an exam has attempts (title, time and pass mark stay editable).
- Rate limits are stored in the database, so they hold across serverless instances: 10 admin logins per 15 minutes per IP, and 25 wrong tokens per 10 minutes per IP. Normal exam traffic is allowed generously because a whole room may share one office IP.
- `EMPLOYEE_ID_LENGTH` fixes the digit count (0 = any length).

## Structure

```
api/index.js           Vercel entry point (exports the Express app)
vercel.json            build settings, rewrites, security headers
backend/src
  models/              data access (user, exam, token, attempt/results)
  controllers/         request handling and validation
  routes/              /api/exam/*  and  /api/admin/*
  middleware/          admin JWT auth, rate limiting, error handling
  db/                  client.js (cached connection, indexes), seed.js
frontend/src           React app (token entry, exam, result, admin)
```

## Importing questions

Admin > Exams > Paste from JSON, or `npm run seed path/to/file.json`:
`{ "lob": "au", "title": "...", "duration_minutes": 30, "questions": [{ "q": "...", "options": ["A","B"], "answer": 0 }] }`
