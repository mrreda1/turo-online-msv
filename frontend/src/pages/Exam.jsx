import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { examApi, LOBS } from '../api.js';

const pad = (n) => String(n).padStart(2, '0');
const clock = (s) => `${pad(Math.floor(s / 3600)) !== '00' ? pad(Math.floor(s / 3600)) + ':' : ''}${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;

export default function Exam() {
  const location = useLocation();
  const nav = useNavigate();
  const token = sessionStorage.getItem('examToken');
  const [session, setSession] = useState(location.state?.session || null);
  const [error, setError] = useState('');

  // Page refreshed: resume from the server (the clock keeps running server-side).
  useEffect(() => {
    if (session) return;
    if (!token) return nav('/', { replace: true });
    examApi.start(token).then(
      (d) => (d.finished ? nav('/result', { replace: true, state: { result: d.result } }) : setSession(d)),
      (e) => setError(e.message)
    );
  }, [session, token, nav]);

  if (error) return <main className="join"><div className="join-form"><p className="error">{error}</p><button className="btn" onClick={() => nav('/')}>Back</button></div></main>;
  if (!session) return <main className="join"><p className="muted">Loading exam…</p></main>;
  return <ExamRunner session={session} token={token} />;
}

function ExamRunner({ session, token }) {
  const nav = useNavigate();
  const { exam, examinee, questions } = session;
  const storeKey = `answers:${token}`;
  const [answers, setAnswers] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem(storeKey)) || {}; } catch { return {}; }
  });
  const [left, setLeft] = useState(session.remainingSeconds);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const deadline = useRef(Date.now() + session.remainingSeconds * 1000);
  const sent = useRef(false);
  const answersRef = useRef(answers);
  answersRef.current = answers;

  const submit = useCallback(async () => {
    if (sent.current) return;
    sent.current = true;
    setSubmitting(true);
    setError('');
    try {
      const { result } = await examApi.submit(token, answersRef.current);
      sessionStorage.removeItem(storeKey);
      sessionStorage.removeItem('examToken');
      nav('/result', { replace: true, state: { result, examinee, exam } });
    } catch (e) {
      sent.current = false;
      setSubmitting(false);
      setError(e.message);
    }
  }, [token, storeKey, nav, examinee, exam]);

  useEffect(() => {
    const id = setInterval(() => {
      const s = Math.max(0, Math.round((deadline.current - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) { clearInterval(id); submit(); }
    }, 500);
    return () => clearInterval(id);
  }, [submit]);

  function choose(qid, aid) {
    const next = { ...answers, [qid]: aid };
    setAnswers(next);
    sessionStorage.setItem(storeKey, JSON.stringify(next));
  }

  const answered = questions.filter((q) => answers[q.id]).length;
  const unanswered = questions.length - answered;
  const low = left <= 60;

  function onSubmit() {
    if (unanswered && !window.confirm(`${unanswered} question${unanswered > 1 ? 's are' : ' is'} unanswered. Submit anyway?`)) return;
    submit();
  }

  return (
    <div className="exam">
      <header className="exam-bar">
        <div>
          <strong>{exam.title}</strong>
          <span className="muted"> · {LOBS[exam.lob]} · {examinee.name}</span>
        </div>
        <div className="exam-meta">
          <span>{answered}/{questions.length} answered</span>
          <span className={`timer${low ? ' low' : ''}`} role="timer" aria-live={low ? 'polite' : 'off'}>{clock(left)}</span>
        </div>
        <div className="progress" aria-hidden="true"><div style={{ width: `${(answered / questions.length) * 100}%` }} /></div>
      </header>

      <main className="exam-body">
        {questions.map((q, i) => (
          <fieldset key={q.id} className="q" disabled={submitting}>
            <legend>Question {i + 1}</legend>
            <p className="q-text">{q.text}</p>
            {q.answers.map((a, ai) => (
              <label key={a.id} className={`opt${answers[q.id] === a.id ? ' picked' : ''}`}>
                <input type="radio" name={`q${q.id}`} checked={answers[q.id] === a.id} onChange={() => choose(q.id, a.id)} />
                <span className="letter">{String.fromCharCode(65 + ai)}</span>
                <span>{a.text}</span>
              </label>
            ))}
          </fieldset>
        ))}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary block" onClick={onSubmit} disabled={submitting}>
          {submitting ? 'Submitting…' : 'Submit exam'}
        </button>
      </main>
    </div>
  );
}
