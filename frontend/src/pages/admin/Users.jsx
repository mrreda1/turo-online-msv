import { useEffect, useState } from 'react';
import { adminApi } from '../../api.js';
import Modal from '../../components/Modal.jsx';

const empty = { employee_id: '', name: '', email: '' };

export default function Users() {
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState(null);
  const [bulk, setBulk] = useState('');
  const [showBulk, setShowBulk] = useState(false);
  const [search, setSearch] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const load = () => adminApi.get('/users').then(setUsers).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  async function save(e) {
    e.preventDefault();
    setError(''); setMsg('');
    try {
      if (editing) await adminApi.put(`/users/${editing}`, form);
      else await adminApi.post('/users', form);
      setForm(empty); setEditing(null);
      setMsg(editing ? 'User updated' : 'User added');
      load();
    } catch (err) { setError(err.message); }
  }

  async function importBulk() {
    setError(''); setMsg('');
    const rows = bulk.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
      const [employee_id, name, email] = l.split(/[,\t;]/).map((x) => x.trim());
      return { employee_id, name, email };
    });
    try {
      const r = await adminApi.post('/users/bulk', { users: rows });
      setMsg(`Added ${r.created.length} user(s)${r.errors.length ? `, ${r.errors.length} failed:\n` + r.errors.map((x) => x.error).join('\n') : ''}`);
      setBulk(''); setShowBulk(false); load();
    } catch (err) { setError(err.message); }
  }

  async function remove(u) {
    if (!window.confirm(`Delete ${u.name}? Their tokens and results are deleted too.`)) return;
    try { await adminApi.del(`/users/${u.id}`); load(); } catch (err) { setError(err.message); }
  }

  const q = search.toLowerCase();
  const shown = users.filter((u) => `${u.employee_id} ${u.name} ${u.email}`.toLowerCase().includes(q));

  return (
    <>
      <div className="row"><h1>Users</h1><button className="btn" onClick={() => setShowBulk(true)}>Import list</button></div>
      <form className="card form-row" onSubmit={save}>
        <label>Employee ID<input inputMode="numeric" pattern="[0-9]+" value={form.employee_id} onChange={(e) => setForm({ ...form, employee_id: e.target.value })} required /></label>
        <label>Name<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>
        <label>Email<input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></label>
        <button className="btn primary">{editing ? 'Save changes' : 'Add user'}</button>
        {editing && <button type="button" className="btn ghost" onClick={() => { setEditing(null); setForm(empty); }}>Cancel</button>}
      </form>
      {error && <p className="error" role="alert">{error}</p>}
      {msg && <pre className="notice">{msg}</pre>}

      <input className="search" placeholder="Search by ID, name or email" value={search} onChange={(e) => setSearch(e.target.value)} />
      <div className="table-wrap">
        <table>
          <thead><tr><th>Employee ID</th><th>Name</th><th>Email</th><th></th></tr></thead>
          <tbody>
            {shown.map((u) => (
              <tr key={u.id}>
                <td>{u.employee_id}</td><td>{u.name}</td><td>{u.email}</td>
                <td className="actions">
                  <button className="btn ghost" onClick={() => { setEditing(u.id); setForm({ employee_id: u.employee_id, name: u.name, email: u.email }); window.scrollTo(0, 0); }}>Edit</button>
                  <button className="btn ghost danger" onClick={() => remove(u)}>Delete</button>
                </td>
              </tr>
            ))}
            {!shown.length && <tr><td colSpan="4" className="muted">No users yet. Add one above or import a list.</td></tr>}
          </tbody>
        </table>
      </div>

      {showBulk && (
        <Modal title="Import users" onClose={() => setShowBulk(false)}>
          <p className="muted">One user per line: employee ID, name, email. Commas, tabs or semicolons work, so you can paste straight from a spreadsheet.</p>
          <textarea rows="10" value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder={'100234, Sara Ali, sara@example.com'} />
          <button className="btn primary" onClick={importBulk} disabled={!bulk.trim()}>Import users</button>
        </Modal>
      )}
    </>
  );
}
