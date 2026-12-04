import { useEffect, useState } from 'react';
import { adminApi, LOBS } from '../../api.js';
import Modal from '../../components/Modal.jsx';

const blankQ = () => ({ text: '', answers: [{ text: '', is_correct: true }, { text: '', is_correct: false }] });
const blankExam = () => ({ title: '', lob: 'au', duration_minutes: 30, pass_percent: 80, show_correct_answers: false, is_active: true, questions: [blankQ()] });

export default function Exams() {
  const [exams, setExams] = useState([]);
  const [editing, setEditing] = useState(null); // null | exam object (id optional)
  const [error, setError] = useState('');

  const load = () => adminApi.get('/exams').then((d) => setExams(d.exams)).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  async function edit(id) {
    try { setEditing(await adminApi.get(`/exams/${id}`)); } catch (e) { setError(e.message); }
  }

  async function remove(ex) {
    const warn = ex.completed_count ? ` It has ${ex.completed_count} result(s), which will also be deleted.` : '';
    if (!window.confirm(`Delete "${ex.title}"?${warn}`)) return;
    try { await adminApi.del(`/exams/${ex.id}${ex.completed_count ? '?force=true' : ''}`); load(); } catch (e) { setError(e.message); }
  }

  return (
    <>
      <div className="row"><h1>Exams</h1><button className="btn primary" onClick={() => setEditing(blankExam())}>New exam</button></div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="table-wrap">
        <table>
          <thead><tr><th>Title</th><th>LOB</th><th>Questions</th><th>Time</th><th>Pass mark</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {exams.map((ex) => (
              <tr key={ex.id}>
                <td>{ex.title}</td><td>{LOBS[ex.lob]}</td><td>{ex.question_count}</td><td>{ex.duration_minutes} min</td><td>{ex.pass_percent}%</td>
                <td>{ex.is_active ? 'Active' : 'Disabled'}</td>
                <td className="actions">
                  <button className="btn ghost" onClick={() => edit(ex.id)}>Edit</button>
                  <button className="btn ghost danger" onClick={() => remove(ex)}>Delete</button>
                </td>
              </tr>
            ))}
            {!exams.length && <tr><td colSpan="7" className="muted">No exams yet. Create one to start issuing tokens.</td></tr>}
          </tbody>
        </table>
      </div>
      {editing && <ExamForm initial={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
    </>
  );
}

function ExamForm({ initial, onClose, onSaved }) {
  const [exam, setExam] = useState(initial);
  const [error, setError] = useState('');
  const [showImport, setShowImport] = useState(false);
  const [json, setJson] = useState('');
  const locked = !!initial.has_attempts;
  const set = (patch) => setExam({ ...exam, ...patch });

  const setQ = (qi, patch) => set({ questions: exam.questions.map((q, i) => (i === qi ? { ...q, ...patch } : q)) });
  const setA = (qi, ai, patch) => setQ(qi, { answers: exam.questions[qi].answers.map((a, i) => (i === ai ? { ...a, ...patch } : a)) });
  const markCorrect = (qi, ai) => setQ(qi, { answers: exam.questions[qi].answers.map((a, i) => ({ ...a, is_correct: i === ai })) });

  function importJson() {
    try {
      const list = JSON.parse(json);
      const arr = Array.isArray(list) ? list : list.questions;
      const qs = arr.map((r) => r.answers
        ? { text: r.text, answers: r.answers.map((a) => ({ text: a.text, is_correct: !!a.is_correct })) }
        : { text: r.q, answers: r.options.map((o, i) => ({ text: o, is_correct: i === r.answer })) });
      set({ questions: qs });
      setShowImport(false); setJson(''); setError('');
    } catch { setError('Could not read that JSON. Use [{ "q": "...", "options": [...], "answer": 0 }].'); }
  }

  async function save(e) {
    e.preventDefault();
    setError('');
    const body = {
      title: exam.title, lob: exam.lob, duration_minutes: Number(exam.duration_minutes), pass_percent: Number(exam.pass_percent),
      show_correct_answers: exam.show_correct_answers, is_active: exam.is_active,
      ...(locked ? {} : { questions: exam.questions }),
    };
    try {
      if (exam.id) await adminApi.put(`/exams/${exam.id}`, body);
      else await adminApi.post('/exams', body);
      onSaved();
    } catch (err) { setError(err.message); }
  }

  return (
    <Modal title={exam.id ? 'Edit exam' : 'New exam'} onClose={onClose} wide>
      <form onSubmit={save} className="stack">
        <div className="form-row">
          <label>Title<input value={exam.title} onChange={(e) => set({ title: e.target.value })} required /></label>
          <label>LOB
            <select value={exam.lob} onChange={(e) => set({ lob: e.target.value })}>
              {Object.entries(LOBS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label>Time limit (minutes)<input type="number" min="1" max="600" value={exam.duration_minutes} onChange={(e) => set({ duration_minutes: e.target.value })} required /></label>
          <label>Pass mark (%)<input type="number" min="0" max="100" value={exam.pass_percent} onChange={(e) => set({ pass_percent: e.target.value })} required /></label>
        </div>
        <div className="checks">
          <label><input type="checkbox" checked={exam.is_active} onChange={(e) => set({ is_active: e.target.checked })} /> Active (tokens can start it)</label>
          <label><input type="checkbox" checked={exam.show_correct_answers} onChange={(e) => set({ show_correct_answers: e.target.checked })} /> Show correct answers to examinees after submitting</label>
        </div>

        <div className="row">
          <h3>Questions ({exam.questions.length})</h3>
          {!locked && <button type="button" className="btn" onClick={() => setShowImport(!showImport)}>Import JSON</button>}
        </div>
        {locked && <p className="notice">This exam already has attempts, so its questions are locked. Create a new exam to change them.</p>}
        {showImport && (
          <div className="card stack">
            <textarea rows="6" value={json} onChange={(e) => setJson(e.target.value)} placeholder='[{ "q": "Question?", "options": ["A", "B"], "answer": 0 }]' />
            <button type="button" className="btn primary" onClick={importJson} disabled={!json.trim()}>Replace questions</button>
          </div>
        )}

        {exam.questions.map((q, qi) => (
          <fieldset key={qi} className="q-edit" disabled={locked}>
            <legend>Question {qi + 1}</legend>
            <textarea rows="2" value={q.text} onChange={(e) => setQ(qi, { text: e.target.value })} placeholder="Question text" required />
            {q.answers.map((a, ai) => (
              <div key={ai} className="ans-row">
                <input type="radio" name={`correct-${qi}`} checked={a.is_correct} onChange={() => markCorrect(qi, ai)} aria-label={`Mark answer ${ai + 1} correct`} />
                <input value={a.text} onChange={(e) => setA(qi, ai, { text: e.target.value })} placeholder={`Answer ${ai + 1}`} required />
                {q.answers.length > 2 && (
                  <button type="button" className="btn ghost danger" onClick={() => {
                    const answers = q.answers.filter((_, i) => i !== ai);
                    if (!answers.some((x) => x.is_correct)) answers[0].is_correct = true;
                    setQ(qi, { answers });
                  }}>Remove</button>
                )}
              </div>
            ))}
            <div className="row">
              <button type="button" className="btn ghost" onClick={() => setQ(qi, { answers: [...q.answers, { text: '', is_correct: false }] })}>Add answer</button>
              {exam.questions.length > 1 && <button type="button" className="btn ghost danger" onClick={() => set({ questions: exam.questions.filter((_, i) => i !== qi) })}>Remove question</button>}
            </div>
          </fieldset>
        ))}
        {!locked && <button type="button" className="btn" onClick={() => set({ questions: [...exam.questions, blankQ()] })}>Add question</button>}

        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary">{exam.id ? 'Save changes' : 'Create exam'}</button>
      </form>
    </Modal>
  );
}
