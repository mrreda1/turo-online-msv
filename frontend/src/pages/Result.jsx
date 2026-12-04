import { Navigate, useLocation, useNavigate } from 'react-router-dom';

export default function Result() {
  const { state } = useLocation();
  const nav = useNavigate();
  const r = state?.result;
  if (!r) return <Navigate to="/" replace />;

  return (
    <main className="result">
      <section className={`score ${r.passed ? 'pass' : 'fail'}`}>
        <p className="verdict">{r.passed ? 'Passed' : 'Not passed'}</p>
        <p className="big">{r.score} / {r.total}</p>
        <p>{r.percent}% · pass mark {r.passPercent}%</p>
        {r.timedOut && <p className="error">Time ran out before your answers were received, so this attempt was not graded.</p>}
      </section>

      <section>
        <h2>Your answers</h2>
        <ol className="review">
          {r.review.map((q) => (
            <li key={q.questionId} className={q.isCorrect ? 'ok' : 'bad'}>
              <p>{q.question}</p>
              <p className="tag">{q.isCorrect ? 'Correct' : q.answered ? 'Incorrect' : 'Not answered'}</p>
              {!q.isCorrect && q.correctAnswer && <p className="muted">Correct answer: {q.correctAnswer}</p>}
            </li>
          ))}
        </ol>
      </section>
      <button className="btn" onClick={() => nav('/')}>Done</button>
    </main>
  );
}
