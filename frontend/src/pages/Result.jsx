import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { LOBS } from '../api.js';

export default function Result() {
  const { state } = useLocation();
  const nav = useNavigate();
  const [onlyMissed, setOnlyMissed] = useState(false);
  const r = state?.result;
  if (!r) return <Navigate to="/" replace />;

  const missed = r.review.filter((x) => !x.isCorrect);
  const list = onlyMissed ? missed : r.review;
  const tone = r.timedOut ? 'bad' : r.passed ? 'ok' : 'bad';

  return (
    <main className="page-narrow">
      {state.exam && <p className="muted">{state.exam.title}, {LOBS[state.exam.lob]}</p>}
      <h1 className={`display verdict ${tone}`}>{r.timedOut ? 'Time ran out' : r.passed ? 'You passed' : 'Not passed this time'}</h1>

      <div className="score-row">
        <span className="score-num">{r.percent}<small>%</small></span>
        <span className="score-detail">{r.score} of {r.total} correct</span>
      </div>
      <div className="meter" role="img" aria-label={`Scored ${r.percent} percent. Pass mark ${r.passPercent} percent.`}>
        <i className={tone} style={{ width: `${r.percent}%` }} />
        <b style={{ left: `${r.passPercent}%` }} />
      </div>
      <p className="meter-note" style={{ paddingLeft: `min(${r.passPercent}%, calc(100% - 7rem))` }}>Pass mark {r.passPercent}%</p>

      {r.timedOut && <p className="error-text">Your answers arrived after the time limit, so this attempt was not graded. Speak to your trainer about a new token.</p>}

      {!r.timedOut && (
        <>
          <div className="review-head">
            <h2 className="sub">Your answers</h2>
            <div className="seg" role="group" aria-label="Filter answers">
              <button className={!onlyMissed ? 'on' : ''} onClick={() => setOnlyMissed(false)} aria-pressed={!onlyMissed}>All {r.review.length}</button>
              <button className={onlyMissed ? 'on' : ''} onClick={() => setOnlyMissed(true)} aria-pressed={onlyMissed}>Missed {missed.length}</button>
            </div>
          </div>
          {!list.length && <p className="muted">You answered every question correctly.</p>}
          <ol className="review">
            {list.map((x) => (
              <li key={x.questionId} className={x.isCorrect ? 'ok' : 'bad'} value={r.review.indexOf(x) + 1}>
                <p className="rq">{x.question}</p>
                <p className="rs">{x.isCorrect ? 'Correct' : x.answered ? 'Incorrect' : 'Not answered'}</p>
                {!x.isCorrect && x.correctAnswer && <p className="ra">Correct answer: {x.correctAnswer}</p>}
              </li>
            ))}
          </ol>
        </>
      )}
      <div className="row-actions"><button className="btn" onClick={() => nav('/')}>Finish</button></div>
    </main>
  );
}
