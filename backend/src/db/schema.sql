CREATE TABLE IF NOT EXISTS users (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id TEXT NOT NULL UNIQUE
              CHECK (length(employee_id) > 0 AND employee_id NOT GLOB '*[^0-9]*'),
  name        TEXT NOT NULL,
  email       TEXT NOT NULL UNIQUE COLLATE NOCASE,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);

CREATE TABLE IF NOT EXISTS exams (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  lob                  TEXT NOT NULL
                       CHECK (lob IN ('us','au','uk','host_claims','tier1','spanish','canada_french')),
  title                TEXT NOT NULL,
  duration_minutes     INTEGER NOT NULL CHECK (duration_minutes > 0),
  pass_percent         INTEGER NOT NULL DEFAULT 80 CHECK (pass_percent BETWEEN 0 AND 100),
  show_correct_answers INTEGER NOT NULL DEFAULT 0,
  is_active            INTEGER NOT NULL DEFAULT 1,
  created_at           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);

CREATE TABLE IF NOT EXISTS questions (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  exam_id  INTEGER NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  text     TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS answers (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  text        TEXT NOT NULL,
  is_correct  INTEGER NOT NULL DEFAULT 0,
  position    INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS tokens (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  token      TEXT NOT NULL UNIQUE,
  exam_id    INTEGER NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status     TEXT NOT NULL DEFAULT 'unused' CHECK (status IN ('unused','in_progress','completed')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  expires_at TEXT
);

CREATE TABLE IF NOT EXISTS attempts (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  token_id     INTEGER NOT NULL UNIQUE REFERENCES tokens(id) ON DELETE CASCADE,
  exam_id      INTEGER NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  started_at   TEXT NOT NULL,
  deadline_at  TEXT NOT NULL,
  submitted_at TEXT,
  score        INTEGER,
  total        INTEGER,
  percent      REAL,
  passed       INTEGER,
  timed_out    INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS attempt_responses (
  attempt_id  INTEGER NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
  question_id INTEGER NOT NULL,
  answer_id   INTEGER,
  is_correct  INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (attempt_id, question_id)
);

CREATE INDEX IF NOT EXISTS idx_questions_exam ON questions(exam_id);
CREATE INDEX IF NOT EXISTS idx_answers_question ON answers(question_id);
CREATE INDEX IF NOT EXISTS idx_tokens_exam ON tokens(exam_id);
CREATE INDEX IF NOT EXISTS idx_tokens_user ON tokens(user_id);
