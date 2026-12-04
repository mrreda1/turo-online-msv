const HttpError = require('./httpError');

/**
 * Accepts either
 *   { text, answers: [{ text, is_correct }] }
 * or the legacy quiz format
 *   { q, options: [...], answer: <index> }
 * and returns the first shape, validated.
 */
function normalizeQuestions(list) {
  if (!Array.isArray(list) || list.length === 0) {
    throw new HttpError(400, 'At least one question is required');
  }
  return list.map((raw, i) => {
    const n = i + 1;
    const text = String(raw.text ?? raw.q ?? '').trim();
    if (!text) throw new HttpError(400, `Question ${n}: text is required`);

    let answers;
    if (Array.isArray(raw.answers)) {
      answers = raw.answers.map((a) => ({ text: String(a.text ?? '').trim(), is_correct: !!a.is_correct }));
    } else if (Array.isArray(raw.options)) {
      answers = raw.options.map((o, idx) => ({ text: String(o).trim(), is_correct: idx === Number(raw.answer) }));
    } else {
      throw new HttpError(400, `Question ${n}: answers are required`);
    }

    if (answers.length < 2) throw new HttpError(400, `Question ${n}: at least 2 answers are required`);
    if (answers.some((a) => !a.text)) throw new HttpError(400, `Question ${n}: answers cannot be empty`);
    if (answers.filter((a) => a.is_correct).length !== 1) {
      throw new HttpError(400, `Question ${n}: exactly one answer must be marked correct`);
    }
    return { text, answers };
  });
}

module.exports = { normalizeQuestions };
