const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const ctrl = require('../controllers/examTakerController');

const limiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many attempts. Wait a minute and try again.' },
});

router.post('/start', limiter, ctrl.start);
router.post('/submit', limiter, ctrl.submit);

module.exports = router;
