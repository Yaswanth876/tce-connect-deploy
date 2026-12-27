const { spawnSync } = require('child_process');
const path = require('path');
const { assertSafeMongoUri, UnsafeMongoUriError } = require('../src/config/database');

const LOCAL_REPLSET_URI = 'mongodb://127.0.0.1:27017/tce-connect-dev?replicaSet=rs0';
const LOCALHOST_URI = 'mongodb://localhost:27017/tce-connect-dev?replicaSet=rs0';
const ATLAS_URI = 'mongodb+srv://devuser:supersecretpass@cluster0.example.mongodb.net/tce-connect';
const REMOTE_URI = 'mongodb://devuser:supersecretpass@db.example.com:27017/tce-connect';

describe('assertSafeMongoUri', () => {
  test('allows only the dedicated Atlas development database in development mode', () => {
    const base = 'mongodb+srv://user:p%40ss@cluster0.example.mongodb.net/';
    const dev = base + 'tce-connect-dev';
    for (const uri of [dev, dev + '?retryWrites=true&w=majority']) {
      expect(assertSafeMongoUri(uri, 'development')).toBe(uri);
      expect(() => assertSafeMongoUri(uri, 'test')).toThrow(UnsafeMongoUriError);
    }
    for (const uri of [
      base, base + '?retryWrites=true', base + 'production', dev + '/other',
      dev + '?dbName=production', dev + '?DBNAME=other', base + 'other/../tce-connect-dev',
      'mongodb+srv://cluster.mongodb.net.example.com/tce-connect-dev',
    ]) {
      expect(() => assertSafeMongoUri(uri, 'development')).toThrow(UnsafeMongoUriError);
    }
  });

  test('allows local MongoDB URIs in development and when NODE_ENV is unset', () => {
    expect(assertSafeMongoUri(LOCAL_REPLSET_URI, 'development')).toBe(LOCAL_REPLSET_URI);
    expect(assertSafeMongoUri(LOCALHOST_URI, 'development')).toBe(LOCALHOST_URI);
    expect(assertSafeMongoUri('mongodb://LOCALHOST:27017/tce-connect-dev', undefined)).toBe(
      'mongodb://LOCALHOST:27017/tce-connect-dev'
    );
    expect(
      assertSafeMongoUri('mongodb://user:p@ss@127.0.0.1:27017/tce-connect-dev?replicaSet=rs0', 'test')
    ).toBe('mongodb://user:p@ss@127.0.0.1:27017/tce-connect-dev?replicaSet=rs0');
    expect(
      assertSafeMongoUri('mongodb://127.0.0.1:27017,localhost:27018/tce-connect-dev?replicaSet=rs0', 'development')
    ).toBe('mongodb://127.0.0.1:27017,localhost:27018/tce-connect-dev?replicaSet=rs0');
  });

  test('rejects Atlas URI in development without printing the URI or credentials', () => {
    let caught;
    try {
      assertSafeMongoUri(ATLAS_URI, 'development');
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(UnsafeMongoUriError);
    expect(caught.message).toMatch(/NODE_ENV/);
    expect(caught.message).not.toContain(ATLAS_URI);
    expect(caught.message).not.toContain('supersecretpass');
    expect(caught.message).not.toContain('cluster0.example.mongodb.net');
  });

  test('rejects non-local, multi-host, lookalike, IPv6, and malformed URIs in development', () => {
    const rejectedUris = [
      REMOTE_URI,
      'mongodb://127.0.0.1:27017,db.example.com:27017/tce-connect-dev?replicaSet=rs0',
      'mongodb://localhost.evil.com:27017/tce-connect-dev',
      'mongodb://user:localhost@db.example.com:27017/tce-connect-dev',
      'mongodb+srv://localhost/tce-connect-dev',
      'mongodb://[::1]:27017/tce-connect-dev',
      'mongodb:///tce-connect-dev',
      'not-a-mongo-uri-secret-value',
      '',
      undefined,
    ];

    for (const uri of rejectedUris) {
      let caught;
      try {
        assertSafeMongoUri(uri, 'development');
      } catch (error) {
        caught = error;
      }
      expect(caught).toBeInstanceOf(UnsafeMongoUriError);
      if (typeof uri === 'string' && uri.length > 0) {
        expect(caught.message).not.toContain(uri);
        expect(caught.message).not.toContain('supersecretpass');
        expect(caught.message).not.toContain('db.example.com');
        expect(caught.message).not.toContain('localhost.evil.com');
      }
    }
  });

  test('allows Atlas URI in production', () => {
    expect(assertSafeMongoUri(ATLAS_URI, 'production')).toBe(ATLAS_URI);
    expect(assertSafeMongoUri(REMOTE_URI, 'production')).toBe(REMOTE_URI);
  });

  test('server exits with a clear error when started with an Atlas URI in development', () => {
    const entryPoint = path.join(__dirname, '..', 'src', 'index.js');
    const result = spawnSync(process.execPath, [entryPoint], {
      cwd: path.join(__dirname, '..'),
      env: {
        ...process.env,
        NODE_ENV: 'development',
        MONGODB_URI: ATLAS_URI,
        JWT_SECRET: 'test-secret-for-safety-check-only',
      },
      encoding: 'utf8',
      timeout: 15000,
    });

    expect(result.status).toBe(1);
    const output = `${result.stdout}\n${result.stderr}`;
    expect(output).toMatch(/Refusing to connect to a non-local MongoDB/);
    expect(output).not.toContain(ATLAS_URI);
    expect(output).not.toContain('supersecretpass');
    expect(output).not.toContain('cluster0.example.mongodb.net');
  });
});
