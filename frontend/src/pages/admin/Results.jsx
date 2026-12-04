import { useEffect, useState } from 'react';
import { adminApi, fmtDate, LOBS } from '../../api.js';
import Modal from '../../components/Modal.jsx';

export default function Results() {
  const [rows, setRows] = useState([]);
  const [exams, setExams] = useState([]);
  const [examId, setExamId] = useState('');
  const [lob, setLob] = useState('');
  const [search, setSearch] = useState('');
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState('');

  const qs = () => new URLSearchParams({ ...(examId && { examId }), ...(lob && { lob }), ...(search.trim() && { search: search.trim() }) });

  useEffect(() => { adminApi.get('/exams').then((d) => setExams(d.exams)).catch(() => {}); }, []);
  useEffect(() => {
    const id = setTimeout(() => adminApi.get(`/results?${qs()}`).then(setRows).catch((e) => setError(e.message)), 200);
    return () => clearTimeout(id);
  }, [examId, lob, search]); // eslint-disable-line react-hooks/exhaustive-deps

  async function open(id) {
    try { setDetail(await adminApi.get(`/results/${id}`)); } catch (e) { setError(e.message); }
  }

  return (
    <>
      <div className="row">
        <h1>Results</h1>
        <button className="btn" onClick={() => adminApi.download(`/results/export.csv?${qs()}`, 'results.csv').catch((e) => setError(e.message))}>Export CSV</button>
      </div>
      <div className="form-row">
        <label>Exam<select value={examId} onChange={(e) => setExamId(e.target.value)}><option value="">All exams</option>{exams.map((ex) => <option key={ex.id} value={ex.id}>{ex.title}</option>)}</select></label>
        <label>LOB<select value={lob} onChange={(e) => setLob(e.target.value)}><option value="">All LOBs</option>{Object.entries(LOBS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label>Search<input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="ID, name or email" /></label>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="table-wrap">
        <table>
          <thead><tr><th>Employee</th><th>Exam</th><th>Score</th><th>Result</th><th>Submitted</th><th></th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{r.employee_id} · {r.user_name}</td><td>{r.exam_title} ({LOBS[r.lob]})</td>
                <td>{r.score}/{r.total} ({r.percent}%)</td>
                <td><span className={`pill ${r.passed ? 'pass' : 'fail'}`}>{r.passed ? 'Pass' : 'Fail'}</span>{r.timed_out ? ' · timed out' : ''}</td>
                <td>{fmtDate(r.submitted_at)}</td>
                <td className="actions">
                  <button className="btn ghost" onClick={() => open(r.id)}>Details</button>
                  <button className="btn ghost danger" onClick={async () => { if (window.confirm('Delete this result? The token stays marked as used.')) { await adminApi.del(`/results/${r.id}`).catch((e) => setError(e.message)); setRows(rows.filter((x) => x.id !== r.id)); } }}>Delete</button>
                </td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan="6" className="muted">No results yet.</td></tr>}
          </tbody>
        </table>
      </div>
      {detail && (
        <Modal title={`${detail.user_name} · ${detail.exam_title}`} onClose={() => setDetail(null)} wide>
          <p>{detail.score}/{detail.total} ({detail.percent}%) · {detail.passed ? 'Pass' : 'Fail'} · started {fmtDate(detail.started_at)} · submitted {fmtDate(detail.submitted_at)}</p>
          <ol className="review">
            {detail.responses.map((r) => (
              <li key={r.question_id} className={r.is_correct ? 'ok' : 'bad'}>
                <p>{r.question}</p>
                <p className="muted">Chosen: {r.chosen || 'Not answered'}</p>
                {!r.is_correct && <p className="muted">Correct: {r.correct}</p>}
              </li>
            ))}
          </ol>
        </Modal>
      )}
    </>
  );
}
