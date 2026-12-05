import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { adminApi, fmtClock, fmtDate, LOBS } from '../../api.js';
import { useToast } from '../../components/Toast.jsx';
import Chip from '../../components/Chip.jsx';
import PageHead from '../../components/PageHead.jsx';

export default function Overview() {
  const toast = useToast();
  const [stats, setStats] = useState(null);
  const [live, setLive] = useState([]);
  const [recent, setRecent] = useState([]);
  const [now, setNow] = useState(Date.now());

  const load = useCallback(async () => {
    try {
      const [s, l, r] = await Promise.all([adminApi.get('/stats'), adminApi.get('/tokens?status=in_progress'), adminApi.get('/results')]);
      setStats(s); setLive(l); setRecent(r.slice(0, 8)); setNow(Date.now());
    } catch (e) { toast.error(e.message); }
  }, [toast]);

  useEffect(() => {
    load();
    const poll = setInterval(load, 30000);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => { clearInterval(poll); clearInterval(tick); };
  }, [load]);

  if (!stats) return <PageHead title="Overview" />;

  const figures = [
    [stats.exams, 'Exams'],
    [stats.users, 'Users'],
    [stats.tokensUnused, 'Tokens waiting'],
    [stats.completed, 'Completed'],
    [stats.completed ? `${Math.round((stats.passed / stats.completed) * 100)}%` : '—', 'Pass rate'],
    [stats.averagePercent != null ? `${stats.averagePercent}%` : '—', 'Average score'],
  ];

  return (
    <>
      <PageHead title="Overview" />

      {stats.exams === 0 && (
        <section className="first-run">
          <h2>Start with an exam</h2>
          <p>Create an exam with its questions and time limit, add your users, then generate tokens to hand out.</p>
          <Link className="btn primary" to="/admin/exams">Create an exam</Link>
        </section>
      )}

      <dl className="figures">
        {figures.map(([value, label]) => (
          <div key={label}><dd>{value}</dd><dt>{label}</dt></div>
        ))}
      </dl>

      <div className="split">
        <section>
          <div className="section-head"><h2>Taking an exam now</h2><span className="muted">{live.length}</span></div>
          {live.length ? (
            <ul className="feed">
              {live.map((t) => {
                const secs = t.deadline_at ? Math.round((new Date(t.deadline_at) - now) / 1000) : null;
                return (
                  <li key={t.id}>
                    <div><strong>{t.user_name}</strong><span className="muted">{t.exam_title}</span></div>
                    <div className="feed-end">{secs === null ? '' : secs > 0 ? <span className="clock">{fmtClock(secs)}</span> : <Chip tone="warn">Overdue</Chip>}</div>
                  </li>
                );
              })}
            </ul>
          ) : <p className="muted empty-line">Nobody is in an exam right now.</p>}
        </section>

        <section>
          <div className="section-head"><h2>Latest results</h2><Link to="/admin/results">See all</Link></div>
          {recent.length ? (
            <ul className="feed">
              {recent.map((r) => (
                <li key={r.id}>
                  <div><strong>{r.user_name}</strong><span className="muted">{r.exam_title}, {LOBS[r.lob]}, {fmtDate(r.submitted_at)}</span></div>
                  <div className="feed-end"><span className="score-inline">{r.percent}%</span><Chip tone={r.timed_out ? 'warn' : r.passed ? 'ok' : 'bad'}>{r.timed_out ? 'Timed out' : r.passed ? 'Pass' : 'Fail'}</Chip></div>
                </li>
              ))}
            </ul>
          ) : <p className="muted empty-line">Results show up here as soon as someone submits.</p>}
        </section>
      </div>
    </>
  );
}
