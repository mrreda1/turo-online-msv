import { useEffect, useMemo, useState } from 'react';
import { adminApi, fmtDate, LOBS } from '../../api.js';
import { useToast } from '../../components/Toast.jsx';
import { useConfirm } from '../../components/Confirm.jsx';
import Chip from '../../components/Chip.jsx';
import DataTable from '../../components/DataTable.jsx';
import PageHead from '../../components/PageHead.jsx';

const STATUS = { unused: ['Unused', 'muted'], in_progress: ['In progress', 'warn'], completed: ['Completed', 'ok'] };

export default function Tokens() {
  const toast = useToast();
  const confirm = useConfirm();
  const [exams, setExams] = useState([]);
  const [users, setUsers] = useState([]);
  const [tokens, setTokens] = useState([]);
  const [examId, setExamId] = useState('');
  const [openIds, setOpenIds] = useState(new Set()); // users who already hold an open token for the chosen exam
  const [selected, setSelected] = useState(new Set());
  const [expires, setExpires] = useState('');
  const [userFilter, setUserFilter] = useState('');
  const [issued, setIssued] = useState(null);
  const [fExam, setFExam] = useState('');
  const [fStatus, setFStatus] = useState('');
  const [tSearch, setTSearch] = useState('');

  const loadTokens = () => {
    const p = new URLSearchParams();
    if (fExam) p.set('examId', fExam);
    if (fStatus) p.set('status', fStatus);
    return adminApi.get(`/tokens?${p}`).then(setTokens).catch((e) => toast.error(e.message));
  };

  useEffect(() => {
    adminApi.get('/exams').then((d) => setExams(d.exams)).catch((e) => toast.error(e.message));
    adminApi.get('/users').then(setUsers).catch((e) => toast.error(e.message));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { loadTokens(); }, [fExam, fStatus]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setSelected(new Set());
    if (!examId) { setOpenIds(new Set()); return; }
    adminApi.get(`/tokens?examId=${examId}`).then((rows) =>
      setOpenIds(new Set(rows.filter((t) => t.status !== 'completed').map((t) => t.user_id)))
    ).catch((e) => toast.error(e.message));
  }, [examId]); // eslint-disable-line react-hooks/exhaustive-deps

  const uq = userFilter.trim().toLowerCase();
  const visible = useMemo(() => users.filter((u) => `${u.employee_id} ${u.name} ${u.email}`.toLowerCase().includes(uq)), [users, uq]);
  const pickable = visible.filter((u) => !openIds.has(u.id));
  const allPicked = pickable.length > 0 && pickable.every((u) => selected.has(u.id));
  const toggle = (id) => setSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  async function generate() {
    try {
      const r = await adminApi.post('/tokens/bulk', { examId, userIds: [...selected], expiresAt: expires ? new Date(expires).toISOString() : undefined });
      setIssued(r);
      setSelected(new Set());
      toast.success(`${r.created.length} token${r.created.length === 1 ? '' : 's'} generated`);
      loadTokens();
      adminApi.get(`/tokens?examId=${examId}`).then((rows) => setOpenIds(new Set(rows.filter((t) => t.status !== 'completed').map((t) => t.user_id))));
    } catch (e) { toast.error(e.message); }
  }

  function downloadIssued() {
    const esc = (s) => `"${String(s).replace(/"/g, '""')}"`;
    const csv = ['Employee ID,Name,Token', ...issued.created.map((t) => `${t.employee_id},${esc(t.user_name)},${t.display_token}`)].join('\r\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv' }));
    Object.assign(document.createElement('a'), { href: url, download: 'user-tokens.csv' }).click();
    URL.revokeObjectURL(url);
  }

  async function reset(t) {
    if (!(await confirm({ title: 'Reset this token?', message: `${t.user_name}'s current attempt is discarded and the token can be used again from the start.`, confirmLabel: 'Reset token' }))) return;
    try { await adminApi.post(`/tokens/${t.id}/reset`); toast.success('Token reset'); loadTokens(); } catch (e) { toast.error(e.message); }
  }
  async function remove(t) {
    if (!(await confirm({ title: 'Delete this token?', message: `${t.display_token} stops working immediately.`, confirmLabel: 'Delete token', danger: true }))) return;
    try { await adminApi.del(`/tokens/${t.id}`); toast.success('Token deleted'); loadTokens(); } catch (e) { toast.error(e.message); }
  }

  const tq = tSearch.trim().toLowerCase();
  const rows = tokens.filter((t) => !tq || `${t.employee_id} ${t.user_name} ${t.token}`.toLowerCase().includes(tq));
  const columns = [
    { key: 'display_token', label: 'Token', render: (t) => <span className="token-text">{t.display_token}</span> },
    { key: 'employee_id', label: 'Employee ID', className: 'num nowrap' },
    { key: 'user_name', label: 'Name', className: 'nowrap' },
    { key: 'exam_title', label: 'Exam' },
    { key: 'status', label: 'Status', render: (t) => <Chip tone={STATUS[t.status][1]}>{STATUS[t.status][0]}</Chip> },
    { key: 'expires_at', label: 'Expires', render: (t) => (t.expires_at ? fmtDate(t.expires_at) : 'No expiry') },
    {
      key: 'actions', label: '', className: 'actions-col',
      render: (t) => (
        <>
          {t.status === 'in_progress' && <button className="btn ghost small" onClick={() => reset(t)}>Reset</button>}
          {t.status !== 'completed' && <button className="btn ghost small danger" onClick={() => remove(t)}>Delete</button>}
        </>
      ),
    },
  ];

  return (
    <>
      <PageHead title="Tokens">
        <button className="btn" onClick={() => adminApi.download(`/tokens/export.csv?${new URLSearchParams({ ...(fExam && { examId: fExam }), ...(fStatus && { status: fStatus }) })}`, 'tokens.csv').catch((e) => toast.error(e.message))}>Export all as CSV</button>
      </PageHead>

      <section className="panel generator">
        <h2>Generate tokens</h2>
        <div className="gen-grid">
          <div className="stack">
            <label className="field">Exam
              <select value={examId} onChange={(e) => setExamId(e.target.value)}>
                <option value="">Choose an exam</option>
                {exams.map((ex) => <option key={ex.id} value={ex.id} disabled={!ex.is_active}>{ex.title} ({LOBS[ex.lob]}){ex.is_active ? '' : ', disabled'}</option>)}
              </select>
            </label>
            <label className="field"><span>Expires <span className="muted">(optional)</span></span><input type="datetime-local" value={expires} onChange={(e) => setExpires(e.target.value)} /></label>
            <button className="btn primary" onClick={generate} disabled={!examId || !selected.size}>
              {!examId ? 'Choose an exam first' : selected.size ? `Generate ${selected.size} token${selected.size === 1 ? '' : 's'}` : 'Select users to continue'}
            </button>
          </div>
          <div className="picker">
            <div className="picker-head">
              <input className="search" type="search" placeholder="Filter users" value={userFilter} onChange={(e) => setUserFilter(e.target.value)} aria-label="Filter users" />
              <label className="inline"><input type="checkbox" checked={allPicked} disabled={!examId || !pickable.length} onChange={() => setSelected((s) => { const n = new Set(s); pickable.forEach((u) => (allPicked ? n.delete(u.id) : n.add(u.id))); return n; })} /> Select all shown</label>
            </div>
            {!examId && <p className="muted picker-hint">Choose an exam to start selecting users.</p>}
            <ul className="pick-list">
              {visible.map((u) => {
                const has = openIds.has(u.id);
                return (
                  <li key={u.id}>
                    <label className={`pick${has ? ' off' : ''}`}>
                      <input type="checkbox" disabled={!examId || has} checked={selected.has(u.id)} onChange={() => toggle(u.id)} />
                      <span className="num">{u.employee_id}</span><span>{u.name}</span>
                      {has && <span className="muted pick-note">Has an open token</span>}
                    </label>
                  </li>
                );
              })}
              {!users.length && <li className="muted pick-empty">No users yet. Add them on the Users page first.</li>}
            </ul>
          </div>
        </div>
      </section>

      {issued && (
        <section className="panel printable">
          <div className="section-head">
            <h2>New tokens <span className="muted">{issued.created.length}</span></h2>
            <div className="page-actions no-print">
              <button className="btn" onClick={downloadIssued} disabled={!issued.created.length}>Download CSV</button>
              <button className="btn" onClick={() => window.print()} disabled={!issued.created.length}>Print list</button>
              <button className="btn ghost" onClick={() => setIssued(null)}>Dismiss</button>
            </div>
          </div>
          {!!issued.skipped.length && <p className="note">Skipped because they already hold an open token: {issued.skipped.map((u) => u.name).join(', ')}.</p>}
          <table className="tbl plain">
            <thead><tr><th>Employee ID</th><th>Name</th><th>Exam</th><th>Token</th></tr></thead>
            <tbody>{issued.created.map((t) => <tr key={t.id}><td className="num">{t.employee_id}</td><td>{t.user_name}</td><td>{t.exam_title}</td><td><span className="token-text">{t.display_token}</span></td></tr>)}</tbody>
          </table>
        </section>
      )}

      <div className="section-head no-print"><h2>All tokens</h2></div>
      <div className="filters no-print">
        <input className="search" type="search" placeholder="Search by name, ID or token" value={tSearch} onChange={(e) => setTSearch(e.target.value)} aria-label="Search tokens" />
        <select value={fExam} onChange={(e) => setFExam(e.target.value)} aria-label="Filter by exam"><option value="">All exams</option>{exams.map((ex) => <option key={ex.id} value={ex.id}>{ex.title}</option>)}</select>
        <select value={fStatus} onChange={(e) => setFStatus(e.target.value)} aria-label="Filter by status"><option value="">Any status</option><option value="unused">Unused</option><option value="in_progress">In progress</option><option value="completed">Completed</option></select>
      </div>
      <div className="no-print"><DataTable columns={columns} rows={rows} empty="No tokens match. Generate some above." /></div>
    </>
  );
}
