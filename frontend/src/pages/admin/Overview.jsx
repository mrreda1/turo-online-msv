import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { adminApi } from '../../api.js';

export default function Overview() {
  const [s, setS] = useState(null);
  useEffect(() => { adminApi.get('/stats').then(setS).catch(() => {}); }, []);
  if (!s) return <p className="muted">Loading…</p>;

  const cards = [
    ['Exams', s.exams, '/admin/exams'],
    ['Users', s.users, '/admin/users'],
    ['Unused tokens', s.tokensUnused, '/admin/tokens'],
    ['In progress', s.tokensInProgress, '/admin/tokens'],
    ['Completed', s.completed, '/admin/results'],
    ['Pass rate', s.completed ? `${Math.round((s.passed / s.completed) * 100)}%` : '—', '/admin/results'],
    ['Average score', s.averagePercent != null ? `${s.averagePercent}%` : '—', '/admin/results'],
  ];
  return (
    <>
      <h1>Overview</h1>
      <div className="stats">
        {cards.map(([label, value, to]) => (
          <Link key={label} to={to} className="stat"><span className="n">{value}</span><span>{label}</span></Link>
        ))}
      </div>
    </>
  );
}
