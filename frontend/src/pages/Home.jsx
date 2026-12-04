import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { examApi } from '../api.js';

export default function Home() {
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const nav = useNavigate();

  async function join(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const clean = token.toUpperCase().replace(/[^A-Z0-9]/g, '');
      const data = await examApi.start(clean);
      sessionStorage.setItem('examToken', clean);
      nav(data.finished ? '/result' : '/exam', { state: data.finished ? { result: data.result } : { session: data } });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="join">
      <form onSubmit={join} className="join-form">
        <label htmlFor="token">Exam token</label>
        <input
          id="token"
          className="token-input"
          value={token}
          onChange={(e) => setToken(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 11))}
          placeholder="XXXXX-XXXXX"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          autoFocus
          aria-describedby={error ? 'token-error' : undefined}
        />
        {error && <p id="token-error" className="error" role="alert">{error}</p>}
        <button className="btn primary" disabled={busy || token.replace('-', '').length < 6}>
          {busy ? 'Checking…' : 'Start exam'}
        </button>
      </form>
    </main>
  );
}
