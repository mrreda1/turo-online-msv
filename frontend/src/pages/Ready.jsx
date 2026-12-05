import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { examApi, fmtClock, LOBS } from '../api.js';

export default function Ready() {
  const location = useLocation();
  const nav = useNavigate();
  const token = sessionStorage.getItem('examToken');
  const [info, setInfo] = useState(location.state?.info || null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (info) return;
    if (!token) return nav('/', { replace: true });
    examApi.lookup(token).then(setInfo, (e) => setError(e.message));
  }, [info, token, nav]);

  async function begin() {
    setBusy(true);
    setError('');
    try {
      const data = await examApi.start(token);
      if (data.finished) nav('/result', { replace: true, state: { result: data.result } });
      else nav('/exam', { replace: true, state: { session: data } });
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  if (!info) {
    return (
      <main className="page-narrow">
        {error ? <><p className="error-text" role="alert">{error}</p><button className="btn" onClick={() => nav('/')}>Back to token entry</button></> : <p className="muted">Loading your exam</p>}
      </main>
    );
  }

  const { exam, examinee } = info;
  return (
    <main className="page-narrow">
      <p className="muted">{LOBS[exam.lob]} exam for {examinee.name}</p>
      <h1 className="display">{info.inProgress ? 'Welcome back' : exam.title}</h1>
      {info.inProgress && <p className="lead">{exam.title} is still open. The clock has been running, and you have <strong>{fmtClock(info.remainingSeconds)}</strong> left.</p>}

      <dl className="facts">
        <div><dt>Questions</dt><dd>{exam.questionCount}</dd></div>
        <div><dt>Time limit</dt><dd>{exam.durationMinutes} min</dd></div>
        <div><dt>Pass mark</dt><dd>{exam.passPercent}%</dd></div>
        <div><dt>Employee ID</dt><dd>{examinee.employeeId}</dd></div>
      </dl>

      <h2 className="sub">Before you begin</h2>
      <ul className="rules">
        <li>The clock starts when you press the button below, and it keeps running if you close or refresh the page.</li>
        <li>Each question has one correct answer. You can change answers and flag questions to come back to.</li>
        <li>When time runs out your answers are submitted automatically.</li>
        <li>This token works once. After you submit, your score appears right away.</li>
      </ul>

      {error && <p className="error-text" role="alert">{error}</p>}
      <div className="row-actions">
        <button className="btn primary big" onClick={begin} disabled={busy}>
          {busy ? 'Starting' : info.inProgress ? 'Resume exam' : 'Begin exam'}
        </button>
        <button className="btn ghost" onClick={() => nav('/')} disabled={busy}>Use a different token</button>
      </div>
    </main>
  );
}
