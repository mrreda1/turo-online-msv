// Usage: npm run seed [path/to/exam.json ...]
// Imports exams written in the quiz format ({ q, options, answer }) or { text, answers }.
const fs = require('fs');
const path = require('path');
const db = require('./database');
const examModel = require('../models/examModel');
const { normalizeQuestions } = require('../utils/questions');

const files = process.argv.slice(2);
if (!files.length) files.push(path.join(__dirname, '../../seed/au-transfer-of-liability.json'));

for (const file of files) {
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  const exists = db.prepare('SELECT id FROM exams WHERE title = ? AND lob = ?').get(data.title, data.lob);
  if (exists) {
    console.log(`Skipped "${data.title}" (already exists as exam #${exists.id})`);
    continue;
  }
  const id = examModel.create(
    {
      lob: data.lob,
      title: data.title,
      duration_minutes: data.duration_minutes,
      pass_percent: data.pass_percent ?? 80,
      show_correct_answers: !!data.show_correct_answers,
      is_active: true,
    },
    normalizeQuestions(data.questions)
  );
  console.log(`Imported "${data.title}" as exam #${id} (${data.questions.length} questions)`);
}
