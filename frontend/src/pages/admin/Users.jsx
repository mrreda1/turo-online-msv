import { useEffect, useMemo, useState } from 'react';
import { adminApi } from '../../api.js';
import { useToast } from '../../components/Toast.jsx';
import { useConfirm } from '../../components/Confirm.jsx';
import Modal from '../../components/Modal.jsx';
import DataTable from '../../components/DataTable.jsx';
import PageHead from '../../components/PageHead.jsx';

const empty = { employee_id: '', name: '', email: '' };

export default function Users() {
  const toast = useToast();
  const confirm = useConfirm();
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null); // { id?, ...fields }
  const [showImport, setShowImport] = useState(false);

  const load = () => adminApi.get('/users').then(setUsers).catch((e) => toast.error(e.message));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const q = search.trim().toLowerCase();
  const shown = useMemo(() => users.filter((u) => `${u.employee_id} ${u.name} ${u.email}`.toLowerCase().includes(q)), [users, q]);

  async function remove(u) {
    const ok = await confirm({ title: `Delete ${u.name}?`, message: 'Their tokens and exam results are deleted with them.', confirmLabel: 'Delete user', danger: true });
    if (!ok) return;
    try { await adminApi.del(`/users/${u.id}`); toast.success('User deleted'); load(); } catch (e) { toast.error(e.message); }
  }

  const columns = [
    { key: 'employee_id', label: 'Employee ID', className: 'num nowrap' },
    { key: 'name', label: 'Name', className: 'nowrap' },
    { key: 'email', label: 'Email' },
    {
      key: 'actions', label: '', className: 'actions-col',
      render: (u) => (
        <>
          <button className="btn ghost small" onClick={() => setEditing({ id: u.id, employee_id: u.employee_id, name: u.name, email: u.email })}>Edit</button>
          <button className="btn ghost small danger" onClick={() => remove(u)}>Delete</button>
        </>
      ),
    },
  ];

  return (
    <>
      <PageHead title="Users">
        <button className="btn" onClick={() => setShowImport(true)}>Import list</button>
        <button className="btn primary" onClick={() => setEditing({ ...empty })}>Add user</button>
      </PageHead>
      <div className="filters"><input className="search" type="search" placeholder="Search by ID, name or email" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search users" /></div>
      <DataTable columns={columns} rows={shown} initialSort={{ key: 'name', dir: 'asc' }} empty={users.length ? 'No users match that search.' : 'No users yet. Add one, or import a list from a spreadsheet.'} />
      {editing && <UserForm initial={editing} onClose={() => setEditing(null)} onSaved={(msg) => { setEditing(null); toast.success(msg); load(); }} />}
      {showImport && <ImportUsers onClose={() => setShowImport(false)} onDone={(msg) => { setShowImport(false); toast.success(msg); load(); }} />}
    </>
  );
}

function UserForm({ initial, onClose, onSaved }) {
  const [f, setF] = useState(initial);
  const [error, setError] = useState('');
  async function save(e) {
    e.preventDefault();
    setError('');
    try {
      const body = { employee_id: f.employee_id, name: f.name, email: f.email };
      if (f.id) await adminApi.put(`/users/${f.id}`, body); else await adminApi.post('/users', body);
      onSaved(f.id ? 'User updated' : 'User added');
    } catch (err) { setError(err.message); }
  }
  return (
    <Modal title={f.id ? 'Edit user' : 'Add user'} onClose={onClose} small>
      <form onSubmit={save} className="stack">
        <label className="field">Employee ID<input inputMode="numeric" pattern="[0-9]+" title="Digits only" value={f.employee_id} onChange={(e) => setF({ ...f, employee_id: e.target.value })} required /></label>
        <label className="field">Full name<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></label>
        <label className="field">Email<input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required /></label>
        {error && <p className="error-text" role="alert">{error}</p>}
        <div className="modal-actions"><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary">{f.id ? 'Save changes' : 'Add user'}</button></div>
      </form>
    </Modal>
  );
}

function ImportUsers({ onClose, onDone }) {
  const [text, setText] = useState('');
  const [errors, setErrors] = useState([]);
  const [error, setError] = useState('');

  async function run() {
    setError(''); setErrors([]);
    const rows = text.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
      const [employee_id, name, email] = l.split(/[,\t;]/).map((x) => x.trim());
      return { employee_id, name, email };
    });
    try {
      const r = await adminApi.post('/users/bulk', { users: rows });
      if (r.errors.length) { setErrors(r.errors.map((x) => x.error)); setText(''); onDoneLater(r); }
      else onDone(`Added ${r.created.length} user${r.created.length === 1 ? '' : 's'}`);
    } catch (e) {
      setError(e.message);
    }
  }
  // Partial success: keep the dialog open so the failed rows stay visible.
  const onDoneLater = (r) => { setError(`Added ${r.created.length}. These rows were skipped:`); };

  return (
    <Modal title="Import users" onClose={() => (errors.length ? onDone('Import finished') : onClose())}>
      <p className="muted">One person per line: employee ID, name, email. Commas, tabs and semicolons all work, so you can paste straight from a spreadsheet.</p>
      <textarea rows="10" value={text} onChange={(e) => setText(e.target.value)} placeholder="100234, Sara Ali, sara@example.com" aria-label="Users to import" />
      {error && <p className="error-text" role="alert">{error}</p>}
      {!!errors.length && <ul className="problems">{errors.map((x, i) => <li key={i}>{x}</li>)}</ul>}
      <div className="modal-actions">
        <button className="btn" onClick={() => (errors.length ? onDone('Import finished') : onClose())}>{errors.length ? 'Done' : 'Cancel'}</button>
        {!errors.length && <button className="btn primary" onClick={run} disabled={!text.trim()}>Import users</button>}
      </div>
    </Modal>
  );
}
