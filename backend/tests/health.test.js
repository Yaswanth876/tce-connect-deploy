/** @jest-environment ./tests/environment.js */
const request = require('supertest');
const { validateEnv, normalizeOrigin, EnvValidationError } = require('../src/config/env');

const { app, connection, setEnv } = global.database;
jest.setTimeout(60000);

describe('GET /health, CORS, env validation, and rate limits', () => {
  let restoreEnv = null;

  afterEach(() => {
    app.locals.dbReady = undefined;
    if (restoreEnv) {
      restoreEnv();
      restoreEnv = null;
    }
  });

  test('returns 200 {"status":"ok"} with minimal payload and no auth when connected', async () => {
    const res = await request(app).get('/health').expect(200);
    expect(res.body).toEqual({ status: 'ok' });
    expect(Object.keys(res.body)).toEqual(['status']);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  test('returns 503 {"status":"starting"} and CORS headers when initializing', async () => {
    restoreEnv = setEnv({
      NODE_ENV: 'production',
      FRONTEND_URL: 'https://tce-connect.vercel.app',
    });
    app.locals.dbReady = false;

    const res = await request(app)
      .get('/health')
      .set('Origin', 'https://tce-connect.vercel.app')
      .expect(503);

    expect(res.body).toEqual({ status: 'starting' });
    expect(Object.keys(res.body)).toEqual(['status']);
    expect(res.headers['access-control-allow-origin']).toBe('https://tce-connect.vercel.app');
    expect(res.headers['cache-control']).toBe('no-store');
  });

  test('returns 503 {"status":"starting"} when MongoDB is disconnected', async () => {
    const originalDescriptor = Object.getOwnPropertyDescriptor(connection, 'readyState');
    Object.defineProperty(connection, 'readyState', {
      configurable: true,
      get: () => 0,
    });
    try {
      const res = await request(app)
        .get('/health')
        .set('Origin', 'http://localhost:8080')
        .expect(503);
      expect(res.body).toEqual({ status: 'starting' });
      expect(res.headers['access-control-allow-origin']).toBe('http://localhost:8080');
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(connection, 'readyState', originalDescriptor);
      } else {
        delete connection.readyState;
      }
    }
  });

  test('gates /api routes with 503 while dbReady is false', async () => {
    app.locals.dbReady = false;
    const res = await request(app).get('/api/events').expect(503);
    expect(res.body).toEqual({ error: 'Server is starting' });
  });

  test('CORS allows only FRONTEND_URL in production and also localhost in development', async () => {
    restoreEnv = setEnv({
      NODE_ENV: 'production',
      FRONTEND_URL: 'https://tce-connect.vercel.app/',
    });

    const prodAllowed = await request(app)
      .get('/health')
      .set('Origin', 'https://tce-connect.vercel.app')
      .expect(200);
    expect(prodAllowed.headers['access-control-allow-origin']).toBe('https://tce-connect.vercel.app');

    const prodBlockedLocal = await request(app)
      .get('/health')
      .set('Origin', 'http://localhost:8080')
      .expect(200);
    expect(prodBlockedLocal.headers['access-control-allow-origin']).toBeUndefined();

    const prodBlockedOther = await request(app)
      .get('/health')
      .set('Origin', 'https://evil.example.com')
      .expect(200);
    expect(prodBlockedOther.headers['access-control-allow-origin']).toBeUndefined();

    restoreEnv();
    restoreEnv = setEnv({ NODE_ENV: 'development' });
    const devLocal = await request(app)
      .get('/health')
      .set('Origin', 'http://localhost:5173')
      .expect(200);
    expect(devLocal.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });

  test('/health is excluded from auth rate limits', async () => {
    for (let i = 0; i < 40; i += 1) {
      const res = await request(app).get('/health');
      expect(res.status).toBe(200);
    }
  });

  test('API routes include standard rate-limit headers', async () => {
    const res = await request(app).get('/api/clubs').expect(200);
    expect(res.headers['ratelimit-limit']).toBeDefined();
    expect(res.headers['ratelimit-remaining']).toBeDefined();
  });

  test('auth routes enforce stricter rate limit (429)', async () => {
    const isolatedApp = app.createApp();
    let lastStatus = 0;
    for (let i = 0; i < 31; i += 1) {
      const res = await request(isolatedApp)
        .post('/api/users/login')
        .send({ email: 'not-an-email', password: '' });
      lastStatus = res.status;
    }
    expect(lastStatus).toBe(429);
  });

  test('validateEnv fails with clear messages for missing or invalid env vars', () => {
    expect(() => validateEnv({})).toThrow(EnvValidationError);
    expect(() => validateEnv({})).toThrow(/JWT_SECRET/);
    expect(() => validateEnv({})).toThrow(/MONGODB_URI/);

    expect(() =>
      validateEnv({
        NODE_ENV: 'production',
        JWT_SECRET: 'super-secret-value-not-leaked',
        MONGODB_URI: 'mongodb://127.0.0.1:27017/test',
      })
    ).toThrow(/FRONTEND_URL/);

    try {
      validateEnv({
        NODE_ENV: 'production',
        JWT_SECRET: 'super-secret-value-not-leaked',
        MONGODB_URI: 'mongodb://127.0.0.1:27017/test',
        FRONTEND_URL: 'ftp://invalid.example.com',
      });
      throw new Error('Expected validateEnv to throw');
    } catch (err) {
      expect(err).toBeInstanceOf(EnvValidationError);
      expect(err.message).toMatch(/FRONTEND_URL/);
      expect(err.message).not.toContain('super-secret-value-not-leaked');
    }

    expect(() =>
      validateEnv({
        NODE_ENV: 'production',
        JWT_SECRET: 'ok',
        MONGODB_URI: 'mongodb://127.0.0.1:27017/test',
        FRONTEND_URL: 'https://tce-connect.vercel.app',
        PORT: 'not-a-port',
      })
    ).toThrow(/PORT/);

    expect(() =>
      validateEnv({
        NODE_ENV: 'production',
        JWT_SECRET: 'ok',
        MONGODB_URI: 'mongodb://127.0.0.1:27017/test',
        FRONTEND_URL: 'https://tce-connect.vercel.app',
        PORT: '10000',
      })
    ).not.toThrow();

    expect(normalizeOrigin('https://tce-connect.vercel.app/')).toBe('https://tce-connect.vercel.app');
    expect(normalizeOrigin('javascript:alert(1)')).toBe('');
  });
});
