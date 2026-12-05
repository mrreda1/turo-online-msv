import { NavLink, Navigate, Outlet, useNavigate } from 'react-router-dom';
import { getAdminToken, setAdminToken } from '../../api.js';

const links = [
  ['/admin', 'Overview', true],
  ['/admin/results', 'Results'],
  ['/admin/exams', 'Exams'],
  ['/admin/tokens', 'Tokens'],
  ['/admin/users', 'Users'],
];

export default function AdminLayout() {
  const nav = useNavigate();
  if (!getAdminToken()) return <Navigate to="/login-as-admin" replace />;

  return (
    <div className="admin">
      <nav className="rail" aria-label="Admin">
        <span className="rail-brand">Exam admin</span>
        {links.map(([to, label, end]) => <NavLink key={to} to={to} end={end}>{label}</NavLink>)}
        <button className="rail-out" onClick={() => { setAdminToken(null); nav('/login-as-admin'); }}>Sign out</button>
      </nav>
      <main className="main"><Outlet /></main>
    </div>
  );
}
