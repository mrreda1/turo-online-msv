import { NavLink, Navigate, Outlet, useNavigate } from 'react-router-dom';
import { getAdminToken, setAdminToken } from '../../api.js';

export default function AdminLayout() {
  const nav = useNavigate();
  if (!getAdminToken()) return <Navigate to="/login-as-admin" replace />;

  return (
    <div className="admin">
      <nav className="side">
        <strong className="brand">Exam admin</strong>
        <NavLink to="/admin" end>Overview</NavLink>
        <NavLink to="/admin/exams">Exams</NavLink>
        <NavLink to="/admin/users">Users</NavLink>
        <NavLink to="/admin/tokens">Tokens</NavLink>
        <NavLink to="/admin/results">Results</NavLink>
        <button className="btn ghost" onClick={() => { setAdminToken(null); nav('/login-as-admin'); }}>Sign out</button>
      </nav>
      <main className="content"><Outlet /></main>
    </div>
  );
}
