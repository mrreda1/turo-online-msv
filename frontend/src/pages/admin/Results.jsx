import { useEffect, useMemo, useState } from 'react';
import { adminApi, fmtClock, fmtDate, fmtDuration, LOBS } from '../../api.js';
import { useToast } from '../../components/Toast.jsx';
import { useConfirm } from '../../components/Confirm.jsx';
import Chip from '../../components/Chip.jsx';
import Modal from '../../components/Modal.jsx';
import DataTable from '../../components/DataTable.jsx';
import PageHead from '../../components/PageHead.jsx';

const verdict = (r) => (r.timed_out ? ['Timed out', 'warn'] : r.passed ? ['Pass', 'ok'] : ['Fail', 'bad']);

export default function Results() {
  const toast = useToast();
  const confirm = useConfirm();
  const [rows, setRows] = useState([]);
  const [exams, setExams] = useState([]);
  const [examId, setExamId] = useState('');
  const [lob, setLob] = useState('');
  const [search, setSearch] = useState('');
  const [detail, setDetail] = useState(null);
  const [analysis, setAnalysis] = useState(null);

  const query = () => new URLSearchParams({ ...(examId && { examId }), ...(lob && { lob }), ...(search.trim() && { search: search.trim() }) });

  useEffect(() => { adminApi.get('/exams').then((d) => setExams(d.exams)).catch((e) => toast.error(e.message)); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const fetchRows = () => adminApi.get(`/results?${query()}`).then(setRows).catch((e) => toast.error(e.message));
  useEffect(() => {
    const id = setTimeout(fetchRows, 200);
    return () => clearTimeout(id);
  }, [examId, lob, search]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setAnalysis(null);
    if (examId) adminApi.get(`/results/analysis?examId=${examId}`).then(setAnalysis).catch(() => {});
  }, [examId, rows.length]);

  const exam = exams.find((e) => String(e.id) === examId);
  const graded = rows.filter((r) => !r.timed_out);
  const summary = useMemo(() => {
    if (!rows.length) return null;
    const avg = graded.length ? Math.round((graded.reduce((s, r) => s + r.percent, 0) / graded.length) * 10) / 10 : null;
    const times = rows.map((r) => (new Date(r.submitted_at) - new Date(r.started_at)) / 1000).filter((n) => n >= 0);
    const avgTime = times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : null;
    return { count: rows.length, passRate: Math.round((rows.filter((r) => r.passed).length / rows.length) * 100), avg, avgTime };
  }, [rows, graded]);

  async function open(id) {
    try { setDetail(await adminApi.get(`/results/${id}`)); } catch (e) { toast.error(e.message); }
  }
  async function remove(r) {
    if (!(await confirm({ title: 'Delete this result?', message: `${r.user_name}'s result for ${r.exam_title} is removed. Their token stays marked as used.`, confirmLabel: 'Delete result', danger: true }))) return;
    try { await adminApi.del(`/results/${r.id}`); toast.success('Result deleted'); fetchRows(); } catch (e) { toast.error(e.message); }
  }

  const columns = [
    { key: 'employee_id', label: 'Employee ID', className: 'num nowrap' },
    { key: 'user_name', label: 'Name', className: 'nowrap' },
    { key: 'exam_title', label: 'Exam', render: (r) => <>{r.exam_title} <span className="muted">{LOBS[r.lob]}</span></> },
    {
      key: 'percent', label: 'Score',
      render: (r) => (
        <span className="score-cell">
          <span className="minibar"><i className={r.passed ? 'ok' : 'bad'} style={{ width: `${r.percent}%` }} /><b style={{ left: `${r.pass_percent}%` }} /></span>
          <span className="num">{r.score}/{r.total}</span>
        </span>
      ),
    },
    { key: 'passed', label: 'Result', render: (r) => <Chip tone={verdict(r)[1]}>{verdict(r)[0]}</Chip> },
    { key: 'taken', label: 'Time taken', className: 'num', render: (r) => fmtDuration(r.started_at, r.submitted_at), sortValue: (r) => new Date(r.submitted_at) - new Date(r.started_at) },
    { key: 'submitted_at', label: 'Submitted', className: 'nowrap', render: (r) => fmtDate(r.submitted_at) },
    {
      key: 'actions', label: '', className: 'actions-col',
      render: (r) => (
        <>
          <button className="btn ghost small" onClick={() => open(r.id)}>Details</button>
          <button className="btn ghost small danger" onClick={() => remove(r)}>Delete</button>
        </>
      ),
    },
  ];

  return (
    <>
      <PageHead title="Results">
        <button className="btn" onClick={() => adminApi.download(`/results/export.csv?${query()}`, 'results.csv').catch((e) => toast.error(e.message))}>Export CSV</button>
      </PageHead>

      <div className="filters">
        <select value={examId} onChange={(e) => setExamId(e.target.value)} aria-label="Exam"><option value="">All exams</option>{exams.map((ex) => <option key={ex.id} value={ex.id}>{ex.title}</option>)}</select>
        <select value={lob} onChange={(e) => setLob(e.target.value)} aria-label="LOB"><option value="">All LOBs</option>{Object.entries(LOBS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <input className="search" type="search" placeholder="Search by name, ID or email" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search results" />
      </div>

      {summary && (
        <dl className="figures tight">
          <div><dd>{summary.count}</dd><dt>Attempts</dt></div>
          <div><dd>{summary.passRate}%</dd><dt>Pass rate</dt></div>
          <div><dd>{summary.avg != null ? `${summary.avg}%` : '—'}</dd><dt>Average score</dt></div>
          <div><dd>{summary.avgTime != null ? fmtClock(summary.avgTime) : '—'}</dd><dt>Average time taken</dt></div>
        </dl>
      )}

      {exam && graded.length > 0 && <Analysis rows={graded} passPercent={exam.pass_percent} questions={analysis} />}

      <DataTable columns={columns} rows={rows} initialSort={{ key: 'submitted_at', dir: 'desc' }} empty="No results match. They appear here as soon as someone submits." />

      {detail && <Detail d={detail} onClose={() => setDetail(null)} />}
    </>
  );
}

function Analysis({ rows, passPercent, questions }) {
  const bins = Array.from({ length: 10 }, () => 0);
  rows.forEach((r) => { bins[Math.min(9, Math.floor(r.percent / 10))] += 1; });
  const max = Math.max(...bins, 1);
  const missed = (questions || []).filter((q) => q.attempts > 0).sort((a, b) => a.percent - b.percent).slice(0, 6);

  return (
    <div className="analysis">
      <section>
        <h2>Score spread</h2>
        <svg className="hist" viewBox="0 0 400 150" role="img" aria-label={`Scores grouped in tens. Pass mark ${passPercent} percent.`}>
          {bins.map((n, i) => {
            const h = (n / max) * 70;
            const fail = (i + 1) * 10 <= passPercent;
            return (
              <g key={i}>
                <rect x={i * 40 + 4} y={110 - h} width="32" height={h} className={fail ? 'bad' : 'ok'} rx="2" />
                {n > 0 && <text x={i * 40 + 20} y={104 - h} textAnchor="middle" className="hist-n">{n}</text>}
              </g>
            );
          })}
          <line x1={passPercent * 4} x2={passPercent * 4} y1="20" y2="112" className="hist-pass" />
          <text x={passPercent * 4} y="12" textAnchor={passPercent > 70 ? 'end' : 'start'} dx={passPercent > 70 ? -4 : 4} className="hist-label">Pass mark {passPercent}%</text>
          {[0, 25, 50, 75, 100].map((t) => <text key={t} x={t * 4} y="132" textAnchor={t === 0 ? 'start' : t === 100 ? 'end' : 'middle'} className="hist-axis">{t}%</text>)}
        </svg>
      </section>
      <section>
        <h2>Most missed questions</h2>
        {missed.length ? (
          <ol className="missed">
            {missed.map((q) => (
              <li key={q.question_id}>
                <p>{q.text}</p>
                <div className="missed-bar"><i style={{ width: `${q.percent}%` }} /><span>{q.percent}% correct, {q.attempts} answered</span></div>
              </li>
            ))}
          </ol>
        ) : <p className="muted">Not enough answers yet.</p>}
      </section>
    </div>
  );
}

function Detail({ d, onClose }) {
  const [onlyMissed, setOnlyMissed] = useState(false);
  const list = onlyMissed ? d.responses.filter((r) => !r.is_correct) : d.responses;
  const [label, tone] = verdict(d);
  return (
    <Modal title={d.user_name} onClose={onClose} wide>
      <dl className="detail-facts">
        <div><dt>Exam</dt><dd>{d.exam_title}</dd></div>
        <div><dt>Employee ID</dt><dd>{d.employee_id}</dd></div>
        <div><dt>Score</dt><dd>{d.score}/{d.total} ({d.percent}%) <Chip tone={tone}>{label}</Chip></dd></div>
        <div><dt>Time taken</dt><dd>{fmtDuration(d.started_at, d.submitted_at)}</dd></div>
        <div><dt>Submitted</dt><dd>{fmtDate(d.submitted_at)}</dd></div>
      </dl>
      <div className="seg" role="group" aria-label="Filter answers">
        <button className={!onlyMissed ? 'on' : ''} aria-pressed={!onlyMissed} onClick={() => setOnlyMissed(false)}>All {d.responses.length}</button>
        <button className={onlyMissed ? 'on' : ''} aria-pressed={onlyMissed} onClick={() => setOnlyMissed(true)}>Missed {d.responses.filter((r) => !r.is_correct).length}</button>
      </div>
      <ol className="review">
        {list.map((r) => (
          <li key={r.question_id} className={r.is_correct ? 'ok' : 'bad'} value={d.responses.indexOf(r) + 1}>
            <p className="rq">{r.question}</p>
            <p className="rs">{r.chosen ? `Chose: ${r.chosen}` : 'Not answered'}</p>
            {!r.is_correct && <p className="ra">Correct answer: {r.correct}</p>}
          </li>
        ))}
      </ol>
    </Modal>
  );
}
