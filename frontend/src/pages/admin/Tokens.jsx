import { useEffect, useMemo, useState } from 'react';
import { adminApi, fmtDate, LOBS } from '../../api.js';

export default function Tokens() {
  const [exams, setExams] = useState([]);
  const [users, setUsers] = useState([]);
  const [tokens, setTokens] = useState([]);
  const [examId, setExamId] = useState('');
  const [selected, setSelected] = useState(new Set());
  const [expires, setExpires] = useState('');
  const [filter, setFilter] = useState('');
  const [fExam, setFExam] = useState('');
  const [fStatus, setFStatus] = useState('');
  const [issued, setIssued] = useState(null);
  const [error, setError] = useState('');

  const loadTokens = () => {
    const p = new URLSearchParams();
    if (fExam) p.set('examId', fExam);
    if (fStatus) p.set('status', fStatus);
    return adminApi.get(`/tokens?${p}`).then(setTokens).catch((e) => setError(e.message));
  };

  useEffect(() => {
    adminApi.get('/exams').then((d) => setExams(d.exams)).catch((e) => setError(e.message));
    adminApi.get('/users').then(setUsers).catch((e) => setError(e.message));
  }, []);
  useEffect(() => { loadTokens(); }, [fExam, fStatus]); // eslint-disable-line react-hooks/exhaustive-deps

  const q = filter.toLowerCase();
  const visible = useMemo(() => users.filter((u) => `${u.employee_id} ${u.name} ${u.email}`.toLowerCase().includes(q)), [users, q]);
  const toggle = (id) => setSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const allVisibleSelected = visible.length > 0 && visible.every((u) => selected.has(u.id));

  async function generate() {
    setError('');
    try {
      const r = await adminApi.post('/tokens/bulk', { examId: Number(examId), userIds: [...selected], expiresAt: expires ? new Date(expires).toISOString() : undefined });
      setIssued(r); setSelected(new Set()); loadTokens();
    } catch (e) { setError(e.message); }
  }

  const act = async (fn) => { try { await fn(); loadTokens(); } catch (e) { setError(e.message); } };

  function csvOf(rows) {
    return ['Employee ID,Name,Token', ...rows.map((t) => `${t.employee_id},"${t.user_name.replace(/"/g, '""')}",${t.display_token}`)].join('\n');
  }

  return (
    <>
      <h1>Tokens</h1>
      <section className="card stack">
        <h3>Generate tokens</h3>
        <div className="form-row">
          <label>Exam
            <select value={examId} onChange={(e) => setExamId(e.target.value)}>
              <option value="">Select an exam</option>
              {exams.map((ex) => <option key={ex.id} value={ex.id}>{ex.title} ({LOBS[ex.lob]})</option>)}
            </select>
          </label>
          <label>Expires (optional)<input type="datetime-local" value={expires} onChange={(e) => setExpires(e.target.value)} /></label>
        </div>
        <div className="row">
          <input className="search" placeholder="Filter users" value={filter} onChange={(e) => setFilter(e.target.value)} />
          <label className="inline"><input type="checkbox" checked={allVisibleSelected} onChange={() => setSelected((s) => {
            const n = new Set(s); visible.forEach((u) => (allVisibleSelected ? n.delete(u.id) : n.add(u.id))); return n;
          })} /> Select all shown ({visible.length})</label>
        </div>
        <div className="pick-list">
          {visible.map((u) => (
            <label key={u.id} className="pick"><input type="checkbox" checked={selected.has(u.id)} onChange={() => toggle(u.id)} /> {u.employee_id} · {u.name}</label>
          ))}
          {!users.length && <p className="muted">Add users first.</p>}
        </div>
        <button className="btn primary" onClick={generate} disabled={!examId || !selected.size}>Generate {selected.size || ''} token{selected.size === 1 ? '' : 's'}</button>
      </section>

      {error && <p className="error" role="alert">{error}</p>}

      {issued && (
        <section className="card stack printable">
          <div className="row">
            <h3>New tokens ({issued.created.length})</h3>
            <div className="actions no-print">
              <button className="btn" onClick={() => {
                const url = URL.createObjectURL(new Blob(['\uFEFF' + csvOf(issued.created)], { type: 'text/csv' }));
                Object.assign(document.createElement('a'), { href: url, download: 'user-tokens.csv' }).click();
                URL.revokeObjectURL(url);
              }}>Download CSV</button>
              <button className="btn" onClick={() => window.print()}>Print list</button>
              <button className="btn ghost" onClick={() => setIssued(null)}>Dismiss</button>
            </div>
          </div>
          {!!issued.skipped.length && <p className="notice">Skipped (already have an open token): {issued.skipped.map((u) => u.name).join(', ')}</p>}
          <table>
            <thead><tr><th>Employee ID</th><th>Name</th><th>Exam</th><th>Token</th></tr></thead>
            <tbody>{issued.created.map((t) => <tr key={t.id}><td>{t.employee_id}</td><td>{t.user_name}</td><td>{t.exam_title}</td><td className="mono">{t.display_token}</td></tr>)}</tbody>
          </table>
        </section>
      )}

      <div className="row no-print">
        <h3>All tokens</h3>
        <div className="actions">
          <select value={fExam} onChange={(e) => setFExam(e.target.value)} aria-label="Filter by exam">
            <option value="">All exams</option>{exams.map((ex) => <option key={ex.id} value={ex.id}>{ex.title}</option>)}
          </select>
          <select value={fStatus} onChange={(e) => setFStatus(e.target.value)} aria-label="Filter by status">
            <option value="">Any status</option><option value="unused">Unused</option><option value="in_progress">In progress</option><option value="completed">Completed</option>
          </select>
          <button className="btn" onClick={() => adminApi.download(`/tokens/export.csv?${new URLSearchParams({ ...(fExam && { examId: fExam }), ...(fStatus && { status: fStatus }) })}`, 'tokens.csv')}>Export CSV</button>
        </div>
      </div>
      <div className="table-wrap no-print">
        <table>
          <thead><tr><th>Token</th><th>Employee</th><th>Exam</th><th>Status</th><th>Expires</th><th></th></tr></thead>
          <tbody>
            {tokens.map((t) => (
              <tr key={t.id}>
                <td className="mono">{t.display_token}</td><td>{t.employee_id} · {t.user_name}</td><td>{t.exam_title}</td>
                <td>{t.status.replace('_', ' ')}</td><td>{fmtDate(t.expires_at)}</td>
                <td className="actions">
                  {t.status === 'in_progress' && <button className="btn ghost" onClick={() => window.confirm('Discard this attempt and let the token start over?') && act(() => adminApi.post(`/tokens/${t.id}/reset`))}>Reset</button>}
                  {t.status !== 'completed' && <button className="btn ghost danger" onClick={() => window.confirm('Delete this token?') && act(() => adminApi.del(`/tokens/${t.id}`))}>Delete</button>}
                </td>
              </tr>
            ))}
            {!tokens.length && <tr><td colSpan="6" className="muted">No tokens match.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
