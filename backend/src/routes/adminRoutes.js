const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const requireAdmin = require('../middleware/auth');
const auth = require('../controllers/authController');
const users = require('../controllers/userController');
const exams = require('../controllers/examController');
const tokens = require('../controllers/tokenController');
const results = require('../controllers/resultController');

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Try again in 15 minutes.' },
});

router.post('/login', loginLimiter, auth.login);

router.use(requireAdmin);
router.get('/me', auth.me);
router.get('/stats', results.stats);

router.get('/users', users.list);
router.post('/users', users.create);
router.post('/users/bulk', users.bulkCreate);
router.put('/users/:id', users.update);
router.delete('/users/:id', users.remove);

router.get('/exams', exams.list);
router.post('/exams', exams.create);
router.get('/exams/:id', exams.get);
router.put('/exams/:id', exams.update);
router.delete('/exams/:id', exams.remove);

router.get('/tokens', tokens.list);
router.get('/tokens/export.csv', tokens.exportCsv);
router.post('/tokens/bulk', tokens.bulkCreate);
router.post('/tokens/:id/reset', tokens.reset);
router.delete('/tokens/:id', tokens.remove);

router.get('/results', results.list);
router.get('/results/export.csv', results.exportCsv);
router.get('/results/:id', results.detail);
router.delete('/results/:id', results.remove);

module.exports = router;
