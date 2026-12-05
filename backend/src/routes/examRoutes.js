const router = require('express').Router();
const { limit } = require('../middleware/rateLimit');
const ctrl = require('../controllers/examTakerController');

// Generous on purpose: a whole room of agents often shares one office IP.
// Guessing tokens is stopped separately by the wrong-token counter in the controller.
const general = limit({ name: 'exam', max: 300, windowMs: 60 * 1000, message: 'Too many requests. Wait a moment and try again.' });

router.post('/lookup', general, ctrl.lookup);
router.post('/start', general, ctrl.start);
router.post('/submit', general, ctrl.submit);

module.exports = router;
