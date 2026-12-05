import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { adminApi, getAdminToken, setAdminToken } from '../../api.js';

export default function AdminLogin() {
  const nav = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (getAdminToken()) return <Navigate to="/admin" replace />;

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { token } = await adminApi.login(username, password);
      setAdminToken(token);
      nav('/admin', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <form onSubmit={submit} className="login-box">
        <h1>Admin sign in</h1>
        <label className="field">Username<input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoFocus /></label>
        <label className="field">Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" /></label>
        {error && <p className="error-text" role="alert">{error}</p>}
        <button className="btn primary big" disabled={busy || !username || !password}>{busy ? 'Signing in' : 'Sign in'}</button>
      </form>
    </main>
  );
}
