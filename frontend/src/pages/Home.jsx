import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { examApi } from '../api.js';

const format = (v) => {
  const c = v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
  return c.length > 5 ? `${c.slice(0, 5)}-${c.slice(5)}` : c;
};

export default function Home() {
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const nav = useNavigate();
  const ready = token.replace('-', '').length === 10;

  async function join(e) {
    e.preventDefault();
    if (!ready || busy) return;
    setError('');
    setBusy(true);
    try {
      const clean = token.replace('-', '');
      const info = await examApi.lookup(clean);
      sessionStorage.setItem('examToken', clean);
      nav('/ready', { state: { info } });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="sign">
      <form className="sign-inner" onSubmit={join}>
        <div className="plate">
          <label htmlFor="token" className="plate-top">Exam token</label>
          <input
            id="token"
            className="plate-input"
            value={token}
            onChange={(e) => setToken(format(e.target.value))}
            placeholder="XXXXX-XXXXX"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            autoFocus
            aria-invalid={!!error}
            aria-describedby={error ? 'token-error' : 'token-help'}
          />
          <span className="bolt left" aria-hidden="true" />
          <span className="bolt right" aria-hidden="true" />
        </div>
        <button className="sign-btn" disabled={!ready || busy}>{busy ? 'Checking token' : 'Continue'}</button>
        {error ? (
          <p id="token-error" className="sign-note warn" role="alert">{error}</p>
        ) : (
          <p id="token-help" className="sign-note">You can read the rules before the clock starts.</p>
        )}
      </form>
    </main>
  );
}
