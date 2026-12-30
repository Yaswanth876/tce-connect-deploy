const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const { rateLimit } = require('express-rate-limit');
const { normalizeOrigin } = require('./config/env');

const DEV_ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:8080',
  'http://localhost:8081',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:8080',
  'http://127.0.0.1:8081',
];

function getAllowedOrigins() {
  const isProduction = process.env.NODE_ENV === 'production';
  const configuredOrigin = normalizeOrigin(process.env.FRONTEND_URL);
  const origins = isProduction ? [] : [...DEV_ALLOWED_ORIGINS];
  if (configuredOrigin && !origins.includes(configuredOrigin)) {
    origins.push(configuredOrigin);
  }
  return origins;
}

function createApp() {
  const app = express();
  app.disable('x-powered-by');

  if (process.env.NODE_ENV === 'production') {
    app.set('trust proxy', 1);
  }

  // CORS configuration: strictly FRONTEND_URL in production, plus localhost in non-production.
  const corsMiddleware = cors({
    origin(origin, callback) {
      // Allow requests with no Origin header (mobile apps, server-to-server, curl)
      if (!origin) return callback(null, true);
      const allowedOrigins = getAllowedOrigins();
      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  });

  app.use(corsMiddleware);

  function isDatabaseReady() {
    if (app.locals.dbReady === false) return false;
    return mongoose.connection.readyState === 1;
  }

  // Health endpoint: intentionally outside auth and strict rate limits.
  // Only exposes {"status":"ok"} (200) or {"status":"starting"} (503).
  app.get('/health', (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (isDatabaseReady()) {
      return res.status(200).json({ status: 'ok' });
    }
    return res.status(503).json({ status: 'starting' });
  });

  app.use('/health', (err, req, res, next) => {
    res.set('Cache-Control', 'no-store');
    return res.status(503).json({ status: 'starting' });
  });

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests. Please try again later.' },
  });

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many authentication attempts. Please try again later.' },
  });

  // Gate API routes while startup initialization is running or database is disconnected.
  app.use('/api', (req, res, next) => {
    if (!isDatabaseReady()) {
      return res.status(503).json({ error: 'Server is starting' });
    }
    return next();
  });

  app.use('/api', apiLimiter);
  app.use('/api/users/login', authLimiter);
  app.use('/api/users/register', authLimiter);
  app.use('/api/admin/login', authLimiter);

  app.use((req, res, next) => {
    const isEventWrite =
      (req.method === 'POST' && req.path === '/api/events') ||
      (req.method === 'PUT' && /^\/api\/events\/[a-f0-9]{24}$/i.test(req.path));
    return express.json({ limit: isEventWrite ? '8mb' : '100kb' })(req, res, next);
  });

  app.get('/', (req, res) => {
    res.send('TCE Connect Backend API is running');
  });

  // User routes
  const userRoutes = require('./routes/user');
  app.use('/api/users', userRoutes);

  // Event routes
  const eventRoutes = require('./routes/event');
  app.use('/api/events', eventRoutes);
  app.use('/api', require('./routes/team'));

  // Club routes
  const clubRoutes = require('./routes/club');
  app.use('/api/clubs', clubRoutes);

  // Admin routes
  const adminRoutes = require('./routes/admin');
  app.use('/api/admin', adminRoutes);

  // Leaderboard routes
  const leaderboardRoutes = require('./routes/leaderboard');
  app.use('/api/leaderboards', leaderboardRoutes);

  app.use((err, req, res, next) => {
    if (err.type === 'entity.too.large' || err.status === 413) {
      return res.status(400).json({ error: 'Poster file exceeds the 5 MB size limit' });
    }
    if (err.status === 400) return res.status(400).json({ error: 'Invalid request' });
    res.status(500).json({ error: 'Server error' });
  });

  app.createApp = createApp;
  return app;
}

const app = createApp();

module.exports = app;
