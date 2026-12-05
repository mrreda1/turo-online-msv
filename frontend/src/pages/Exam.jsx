import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { examApi, fmtClock, LOBS } from '../api.js';
import Modal from '../components/Modal.jsx';

const load = (key, fallback) => {
  try { return JSON.parse(sessionStorage.getItem(key)) ?? fallback; } catch { return fallback; }
};

export default function Exam() {
  const location = useLocation();
  const nav = useNavigate();
  const token = sessionStorage.getItem('examToken');
  const [session, setSession] = useState(location.state?.session || null);
  const [error, setError] = useState('');

  // Page refreshed mid-exam: pick the attempt back up from the server.
  useEffect(() => {
    if (session) return;
    if (!token) return nav('/', { replace: true });
    examApi.start(token).then(
      (d) => (d.finished ? nav('/result', { replace: true, state: { result: d.result } }) : setSession(d)),
      (e) => setError(e.message)
    );
  }, [session, token, nav]);

  if (error) {
    return (
      <main className="page-narrow">
        <p className="error-text" role="alert">{error}</p>
        <button className="btn" onClick={() => nav('/')}>Back to token entry</button>
      </main>
    );
  }
  if (!session) return <main className="page-narrow"><p className="muted">Loading your exam</p></main>;
  return <Runner session={session} token={token} />;
}

function Runner({ session, token }) {
  const nav = useNavigate();
  const { exam, examinee, questions } = session;
  const total = questions.length;
  const ansKey = `answers:${token}`;
  const flagKey = `flags:${token}`;

  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState(() => load(ansKey, {}));
  const [flags, setFlags] = useState(() => new Set(load(flagKey, [])));
  const [left, setLeft] = useState(session.remainingSeconds);
  const [reviewing, setReviewing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [announce, setAnnounce] = useState('');
  const deadline = useRef(Date.now() + session.remainingSeconds * 1000);
  const sent = useRef(false);
  const gridRef = useRef(null);
  const answersRef = useRef(answers);
  answersRef.current = answers;

  const q = questions[current];
  const answered = useMemo(() => questions.filter((x) => answers[x.id]).length, [questions, answers]);
  const unansweredIdx = questions.map((x, i) => (answers[x.id] ? -1 : i)).filter((i) => i >= 0);
  const flaggedIdx = questions.map((x, i) => (flags.has(x.id) ? i : -1)).filter((i) => i >= 0);

  const submit = useCallback(async () => {
    if (sent.current) return;
    sent.current = true;
    setSubmitting(true);
    setError('');
    try {
      const { result } = await examApi.submit(token, answersRef.current);
      sessionStorage.removeItem(ansKey);
      sessionStorage.removeItem(flagKey);
      sessionStorage.removeItem('examToken');
      nav('/result', { replace: true, state: { result, exam, examinee } });
    } catch (e) {
      sent.current = false;
      setSubmitting(false);
      setError(e.message);
    }
  }, [token, ansKey, flagKey, nav, exam, examinee]);

  useEffect(() => {
    const id = setInterval(() => {
      const s = Math.max(0, Math.round((deadline.current - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) { clearInterval(id); setReviewing(false); submit(); }
    }, 500);
    return () => clearInterval(id);
  }, [submit]);

  useEffect(() => {
    if (left === 300) setAnnounce('Five minutes left.');
    if (left === 60) setAnnounce('One minute left.');
  }, [left]);

  useEffect(() => {
    const warn = (e) => { if (!sent.current) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  const choose = useCallback((qid, aid) => {
    setAnswers((prev) => {
      const next = { ...prev, [qid]: aid };
      sessionStorage.setItem(ansKey, JSON.stringify(next));
      return next;
    });
  }, [ansKey]);

  const toggleFlag = useCallback((qid) => {
    setFlags((prev) => {
      const next = new Set(prev);
      next.has(qid) ? next.delete(qid) : next.add(qid);
      sessionStorage.setItem(flagKey, JSON.stringify([...next]));
      return next;
    });
  }, [flagKey]);

  const go = useCallback((i) => setCurrent(Math.min(total - 1, Math.max(0, i))), [total]);

  useEffect(() => { window.scrollTo(0, 0); }, [current]);

  // On narrow screens the navigator is a scrolling strip; keep the current tile centred in it.
  useEffect(() => {
    const grid = gridRef.current;
    const tile = grid?.querySelector('.tile.cur');
    if (grid && tile && grid.scrollWidth > grid.clientWidth) {
      grid.scrollTo({ left: tile.offsetLeft - grid.clientWidth / 2 + tile.clientWidth / 2, behavior: 'smooth' });
    }
  }, [current]);

  useEffect(() => {
    const onKey = (e) => {
      if (reviewing || submitting || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); go(current + 1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); go(current - 1); }
      else if (/^[a-eA-E1-5]$/.test(e.key)) {
        const idx = /\d/.test(e.key) ? Number(e.key) - 1 : e.key.toLowerCase().charCodeAt(0) - 97;
        if (q.answers[idx]) { e.preventDefault(); choose(q.id, q.answers[idx].id); }
      } else if (e.key === 'f' || e.key === 'F') { e.preventDefault(); toggleFlag(q.id); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [current, q, reviewing, submitting, go, choose, toggleFlag]);

  const tone = left <= 60 ? 'low' : left <= 300 ? 'warn' : '';
  const timePct = Math.min(100, (left / (exam.durationMinutes * 60)) * 100);
  const tileClass = (i) => `tile${i === current ? ' cur' : ''}${answers[questions[i].id] ? ' done' : ''}${flags.has(questions[i].id) ? ' flag' : ''}`;
  const tileLabel = (i) => `Question ${i + 1}${answers[questions[i].id] ? ', answered' : ', not answered'}${flags.has(questions[i].id) ? ', flagged' : ''}`;

  return (
    <div className="exam-shell">
      <header className="exam-head">
        <div className="exam-title">
          <h1>{exam.title}</h1>
          <p>{LOBS[exam.lob]} exam, {examinee.name} (ID {examinee.employeeId})</p>
        </div>
        <div className="exam-right">
          <div className={`timer ${tone}`} role="timer" aria-label="Time remaining">{fmtClock(left)}</div>
          <button className="btn primary" onClick={() => setReviewing(true)} disabled={submitting}>Review and submit</button>
        </div>
        <div className={`time-bar ${tone}`} aria-hidden="true"><i style={{ width: `${timePct}%` }} /></div>
      </header>
      <p className="visually-hidden" aria-live="assertive">{announce}</p>

      {error && (
        <div className="alert-bar" role="alert">
          <span>{error}</span>
          <button className="btn small" onClick={submit}>Try again</button>
        </div>
      )}

      <div className="exam-layout">
        <nav className="navigator" aria-label="Question navigator">
          <p className="nav-count"><strong>{answered}</strong> of {total} answered</p>
          <div className="nav-grid" ref={gridRef}>
            {questions.map((x, i) => (
              <button key={x.id} className={tileClass(i)} onClick={() => go(i)} aria-label={tileLabel(i)} aria-current={i === current ? 'step' : undefined}>{i + 1}</button>
            ))}
          </div>
          <ul className="legend">
            <li><i className="tile done" aria-hidden="true" />Answered</li>
            <li><i className="tile flag" aria-hidden="true" />Flagged</li>
            <li><i className="tile" aria-hidden="true" />Not answered</li>
          </ul>
        </nav>

        <section className="q-panel" aria-labelledby="q-title">
          <div className="q-head">
            <h2 id="q-title">Question {current + 1} <span>of {total}</span></h2>
            <button className={`flag-btn${flags.has(q.id) ? ' on' : ''}`} aria-pressed={flags.has(q.id)} onClick={() => toggleFlag(q.id)}>
              {flags.has(q.id) ? 'Flagged for review' : 'Flag for review'}
            </button>
          </div>
          <fieldset className="opts" disabled={submitting}>
            <legend className="q-text">{q.text}</legend>
            {q.answers.map((a, i) => (
              <label key={a.id} className={`opt${answers[q.id] === a.id ? ' picked' : ''}`}>
                <input type="radio" name={`q-${q.id}`} checked={answers[q.id] === a.id} onChange={() => choose(q.id, a.id)} />
                <span className="opt-key" aria-hidden="true">{String.fromCharCode(65 + i)}</span>
                <span className="opt-text">{a.text}</span>
              </label>
            ))}
          </fieldset>
          <div className="q-actions">
            <button className="btn" onClick={() => go(current - 1)} disabled={current === 0}>Previous</button>
            {current < total - 1
              ? <button className="btn primary" onClick={() => go(current + 1)}>Next</button>
              : <button className="btn primary" onClick={() => setReviewing(true)}>Review and submit</button>}
          </div>
          <p className="hint">Keyboard: A to E choose an answer, left and right arrows move, F flags.</p>
        </section>
      </div>

      {reviewing && (
        <Modal title="Review before submitting" onClose={() => setReviewing(false)}>
          <p className="review-line">You have answered <strong>{answered}</strong> of {total} questions.</p>
          {!!unansweredIdx.length && (
            <div>
              <p className="muted">Not answered</p>
              <div className="tile-row">{unansweredIdx.map((i) => <button key={i} className={tileClass(i)} aria-label={tileLabel(i)} onClick={() => { go(i); setReviewing(false); }}>{i + 1}</button>)}</div>
            </div>
          )}
          {!!flaggedIdx.length && (
            <div>
              <p className="muted">Flagged for review</p>
              <div className="tile-row">{flaggedIdx.map((i) => <button key={i} className={tileClass(i)} aria-label={tileLabel(i)} onClick={() => { go(i); setReviewing(false); }}>{i + 1}</button>)}</div>
            </div>
          )}
          <div className="modal-actions">
            <button className="btn" onClick={() => setReviewing(false)}>Keep working</button>
            <button className="btn primary" onClick={() => { setReviewing(false); submit(); }} disabled={submitting}>Submit exam</button>
          </div>
        </Modal>
      )}

      {submitting && (
        <div className="overlay" role="alert">
          <p>{left === 0 ? 'Time is up. Submitting your answers' : 'Submitting your answers'}</p>
        </div>
      )}
    </div>
  );
}
