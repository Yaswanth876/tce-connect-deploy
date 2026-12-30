class EnvValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'EnvValidationError';
  }
}

function normalizeOrigin(rawUrl) {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    return parsed.origin;
  } catch {
    return '';
  }
}

function validateEnv(env = process.env) {
  const missing = [];

  if (typeof env.JWT_SECRET !== 'string' || !env.JWT_SECRET.trim()) {
    missing.push('JWT_SECRET');
  }

  if (typeof env.MONGODB_URI !== 'string' || !env.MONGODB_URI.trim()) {
    missing.push('MONGODB_URI');
  }

  const isProduction = env.NODE_ENV === 'production';
  if (isProduction) {
    if (typeof env.FRONTEND_URL !== 'string' || !env.FRONTEND_URL.trim()) {
      missing.push('FRONTEND_URL');
    }
  }

  if (missing.length > 0) {
    throw new EnvValidationError(
      `Missing required environment variable(s): ${missing.join(', ')}`
    );
  }

  if (env.FRONTEND_URL && env.FRONTEND_URL.trim() && !normalizeOrigin(env.FRONTEND_URL)) {
    throw new EnvValidationError(
      'FRONTEND_URL must be a valid http:// or https:// origin (for example: https://your-frontend.vercel.app).'
    );
  }

  if (env.PORT !== undefined && env.PORT !== '') {
    const parsedPort = Number(env.PORT);
    if (!Number.isInteger(parsedPort) || parsedPort <= 0 || parsedPort > 65535) {
      throw new EnvValidationError('PORT must be a valid integer between 1 and 65535.');
    }
  }
}

module.exports = {
  EnvValidationError,
  normalizeOrigin,
  validateEnv,
};
