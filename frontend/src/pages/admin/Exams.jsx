import { useEffect, useState } from 'react';
import { adminApi, LOBS } from '../../api.js';
import { useToast } from '../../components/Toast.jsx';
import { useConfirm } from '../../components/Confirm.jsx';
import Modal from '../../components/Modal.jsx';
import Chip from '../../components/Chip.jsx';
import DataTable from '../../components/DataTable.jsx';
import PageHead from '../../components/PageHead.jsx';

const blankQ = () => ({ text: '', answers: [{ text: '', is_correct: true }, { text: '', is_correct: false }] });
const blankExam = () => ({ title: '', lob: 'au', duration_minutes: 30, pass_percent: 80, show_correct_answers: false, is_active: true, questions: [blankQ()] });

export default function Exams() {
  const toast = useToast();
  const confirm = useConfirm();
  const [exams, setExams] = useState([]);
  const [editing, setEditing] = useState(null);

  const load = () => adminApi.get('/exams').then((d) => setExams(d.exams)).catch((e) => toast.error(e.message));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function open(id, copy = false) {
    try {
      const ex = await adminApi.get(`/exams/${id}`);
      setEditing(copy ? { ...ex, id: undefined, title: `${ex.title} (copy)`, has_attempts: false } : ex);
    } catch (e) { toast.error(e.message); }
  }

  async function remove(ex) {
    const hasResults = ex.completed_count > 0;
    const ok = await confirm({
      title: `Delete "${ex.title}"?`,
      message: hasResults ? `This also deletes its ${ex.completed_count} result${ex.completed_count === 1 ? '' : 's'} and every token issued for it.` : 'Its questions and any unused tokens are deleted with it.',
      confirmLabel: 'Delete exam', danger: true,
    });
    if (!ok) return;
    try { await adminApi.del(`/exams/${ex.id}${hasResults ? '?force=true' : ''}`); toast.success('Exam deleted'); load(); } catch (e) { toast.error(e.message); }
  }

  const columns = [
    { key: 'title', label: 'Exam' },
    { key: 'lob', label: 'LOB', render: (e) => LOBS[e.lob], sortValue: (e) => LOBS[e.lob] },
    { key: 'question_count', label: 'Questions', className: 'num' },
    { key: 'duration_minutes', label: 'Time limit', className: 'num', render: (e) => `${e.duration_minutes} min` },
    { key: 'pass_percent', label: 'Pass mark', className: 'num', render: (e) => `${e.pass_percent}%` },
    { key: 'token_count', label: 'Tokens', className: 'num' },
    { key: 'completed_count', label: 'Completed', className: 'num' },
    { key: 'is_active', label: 'Status', render: (e) => <Chip tone={e.is_active ? 'ok' : 'muted'}>{e.is_active ? 'Active' : 'Disabled'}</Chip>, sortValue: (e) => e.is_active },
    {
      key: 'actions', label: '', className: 'actions-col',
      render: (e) => (
        <>
          <button className="btn ghost small" onClick={() => open(e.id)}>Edit</button>
          <button className="btn ghost small" onClick={() => open(e.id, true)}>Duplicate</button>
          <button className="btn ghost small danger" onClick={() => remove(e)}>Delete</button>
        </>
      ),
    },
  ];

  return (
    <>
      <PageHead title="Exams"><button className="btn primary" onClick={() => setEditing(blankExam())}>New exam</button></PageHead>
      <DataTable columns={columns} rows={exams} initialSort={{ key: 'title', dir: 'asc' }} empty="No exams yet. Create one to start issuing tokens." />
      {editing && <ExamForm initial={editing} onClose={() => setEditing(null)} onSaved={(msg) => { setEditing(null); toast.success(msg); load(); }} />}
    </>
  );
}

function ExamForm({ initial, onClose, onSaved }) {
  const [exam, setExam] = useState(initial);
  const [error, setError] = useState('');
  const [showImport, setShowImport] = useState(false);
  const [json, setJson] = useState('');
  const locked = !!initial.has_attempts;
  const set = (patch) => setExam((e) => ({ ...e, ...patch }));

  const setQ = (qi, patch) => set({ questions: exam.questions.map((q, i) => (i === qi ? { ...q, ...patch } : q)) });
  const setA = (qi, ai, patch) => setQ(qi, { answers: exam.questions[qi].answers.map((a, i) => (i === ai ? { ...a, ...patch } : a)) });
  const markCorrect = (qi, ai) => setQ(qi, { answers: exam.questions[qi].answers.map((a, i) => ({ ...a, is_correct: i === ai })) });
  const move = (qi, dir) => {
    const to = qi + dir;
    if (to < 0 || to >= exam.questions.length) return;
    const qs = [...exam.questions];
    [qs[qi], qs[to]] = [qs[to], qs[qi]];
    set({ questions: qs });
  };

  function importJson() {
    try {
      const parsed = JSON.parse(json);
      const arr = Array.isArray(parsed) ? parsed : parsed.questions;
      const qs = arr.map((r) => (r.answers
        ? { text: r.text, answers: r.answers.map((a) => ({ text: a.text, is_correct: !!a.is_correct })) }
        : { text: r.q, answers: r.options.map((o, i) => ({ text: o, is_correct: i === r.answer })) }));
      set({ questions: qs });
      setShowImport(false); setJson(''); setError('');
    } catch { setError('That JSON could not be read. Each question needs "q", "options" and "answer" (the position of the correct option, starting at 0).'); }
  }

  async function save(e) {
    e.preventDefault();
    setError('');
    const body = {
      title: exam.title, lob: exam.lob, duration_minutes: Number(exam.duration_minutes), pass_percent: Number(exam.pass_percent),
      show_correct_answers: exam.show_correct_answers, is_active: exam.is_active,
      ...(locked ? {} : { questions: exam.questions.map((q) => ({ text: q.text, answers: q.answers.map((a) => ({ text: a.text, is_correct: a.is_correct })) })) }),
    };
    try {
      if (exam.id) await adminApi.put(`/exams/${exam.id}`, body); else await adminApi.post('/exams', body);
      onSaved(exam.id ? 'Exam updated' : 'Exam created');
    } catch (err) { setError(err.message); }
  }

  return (
    <Modal title={exam.id ? 'Edit exam' : 'New exam'} onClose={onClose} wide>
      <form onSubmit={save} className="stack">
        <div className="field-grid">
          <label className="field span2">Title<input value={exam.title} onChange={(e) => set({ title: e.target.value })} required /></label>
          <label className="field">LOB
            <select value={exam.lob} onChange={(e) => set({ lob: e.target.value })}>{Object.entries(LOBS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          </label>
          <label className="field">Time limit in minutes<input type="number" min="1" max="600" value={exam.duration_minutes} onChange={(e) => set({ duration_minutes: e.target.value })} required /></label>
          <label className="field">Pass mark in percent<input type="number" min="0" max="100" value={exam.pass_percent} onChange={(e) => set({ pass_percent: e.target.value })} required /></label>
        </div>
        <div className="checks">
          <label><input type="checkbox" checked={exam.is_active} onChange={(e) => set({ is_active: e.target.checked })} /> Active, so tokens can start it</label>
          <label><input type="checkbox" checked={exam.show_correct_answers} onChange={(e) => set({ show_correct_answers: e.target.checked })} /> Show the correct answers to examinees after they submit</label>
        </div>

        <div className="section-head">
          <h3>Questions <span className="muted">{exam.questions.length}</span></h3>
          {!locked && <button type="button" className="btn small" onClick={() => setShowImport(!showImport)}>Paste from JSON</button>}
        </div>
        {locked && <p className="note">This exam already has attempts, so its questions are locked to keep old results accurate. Duplicate the exam to change them.</p>}
        {showImport && (
          <div className="stack import-box">
            <textarea rows="6" value={json} onChange={(e) => setJson(e.target.value)} placeholder='[{ "q": "Question text", "options": ["First", "Second"], "answer": 0 }]' aria-label="Questions as JSON" />
            <div><button type="button" className="btn primary small" onClick={importJson} disabled={!json.trim()}>Replace questions</button></div>
          </div>
        )}

        {exam.questions.map((q, qi) => (
          <fieldset key={qi} className="q-edit" disabled={locked}>
            <legend>Question {qi + 1}</legend>
            <textarea rows="2" value={q.text} onChange={(e) => setQ(qi, { text: e.target.value })} placeholder="Question text" aria-label={`Question ${qi + 1} text`} required />
            {q.answers.map((a, ai) => (
              <div key={ai} className="ans-row">
                <input type="radio" name={`correct-${qi}`} checked={a.is_correct} onChange={() => markCorrect(qi, ai)} aria-label={`Answer ${ai + 1} is correct`} title="Correct answer" />
                <input value={a.text} onChange={(e) => setA(qi, ai, { text: e.target.value })} placeholder={`Answer ${ai + 1}`} aria-label={`Question ${qi + 1}, answer ${ai + 1}`} required />
                {q.answers.length > 2 && (
                  <button type="button" className="btn ghost small danger" onClick={() => {
                    const answers = q.answers.filter((_, i) => i !== ai);
                    if (!answers.some((x) => x.is_correct)) answers[0] = { ...answers[0], is_correct: true };
                    setQ(qi, { answers });
                  }}>Remove</button>
                )}
              </div>
            ))}
            <div className="q-tools">
              <button type="button" className="btn ghost small" onClick={() => setQ(qi, { answers: [...q.answers, { text: '', is_correct: false }] })}>Add answer</button>
              <span className="spacer" />
              <button type="button" className="btn ghost small" onClick={() => move(qi, -1)} disabled={qi === 0}>Move up</button>
              <button type="button" className="btn ghost small" onClick={() => move(qi, 1)} disabled={qi === exam.questions.length - 1}>Move down</button>
              {exam.questions.length > 1 && <button type="button" className="btn ghost small danger" onClick={() => set({ questions: exam.questions.filter((_, i) => i !== qi) })}>Remove question</button>}
            </div>
          </fieldset>
        ))}
        {!locked && <div><button type="button" className="btn" onClick={() => set({ questions: [...exam.questions, blankQ()] })}>Add question</button></div>}

        {error && <p className="error-text" role="alert">{error}</p>}
        <div className="modal-actions"><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary">{exam.id ? 'Save changes' : 'Create exam'}</button></div>
      </form>
    </Modal>
  );
}
