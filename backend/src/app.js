const fs = require('fs');
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const config = require('./config');
const { ping } = require('./db/client');

const examRoutes = require('./routes/examRoutes');
const adminRoutes = require('./routes/adminRoutes');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1); // Vercel and most hosts put one proxy in front; req.ip is the real client
app.use(helmet());

if (config.corsOrigin) {
  // Only needed when the frontend is served from a different origin. Same-origin deployments skip this.
  app.use(require('cors')({ origin: config.corsOrigin }));
}

app.use(express.json({ limit: '2mb' }));
app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

app.get('/api/health', async (_req, res) => {
  await ping();
  res.json({ ok: true });
});
app.use('/api/exam', examRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api', notFound);

// Self-hosting: serve the built React app too. On Vercel the static files are served by the platform instead.
const dist = path.join(__dirname, '../../frontend/dist');
if (!process.env.VERCEL && fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.use((req, res, next) => (req.method === 'GET' ? res.sendFile(path.join(dist, 'index.html')) : next()));
}

app.use(errorHandler);

module.exports = app;
