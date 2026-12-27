const ALLOWED_DEV_HOSTS = new Set(['localhost', '127.0.0.1']);

class UnsafeMongoUriError extends Error {
  constructor(message) {
    super(message);
    this.name = 'UnsafeMongoUriError';
  }
}

function extractHosts(uri) {
  const schemeMatch = uri.match(/^([a-z][a-z0-9+.-]*):\/\//i);
  if (!schemeMatch) {
    throw new UnsafeMongoUriError(
      'Invalid MONGODB_URI format. Expected a mongodb:// URI pointing to localhost or 127.0.0.1 when NODE_ENV is not "production".'
    );
  }
  const scheme = schemeMatch[1].toLowerCase();
  if (scheme !== 'mongodb') {
    throw new UnsafeMongoUriError(
      'Refusing to connect to a non-local MongoDB URI when NODE_ENV is not "production". Use localhost or 127.0.0.1.'
    );
  }

  const withoutScheme = uri.slice(schemeMatch[0].length);
  const authorityEnd = withoutScheme.search(/[/?#]/);
  const authority = authorityEnd === -1 ? withoutScheme : withoutScheme.slice(0, authorityEnd);

  const atIndex = authority.lastIndexOf('@');
  const hostList = atIndex === -1 ? authority : authority.slice(atIndex + 1);
  if (!hostList) {
    throw new UnsafeMongoUriError(
      'Invalid MONGODB_URI format. Missing host; use localhost or 127.0.0.1 when NODE_ENV is not "production".'
    );
  }

  return hostList.split(',').map((entry) => {
    const trimmed = entry.trim();
    if (!trimmed) {
      throw new UnsafeMongoUriError(
        'Invalid MONGODB_URI format. Empty host entry; use localhost or 127.0.0.1 when NODE_ENV is not "production".'
      );
    }
    if (trimmed.startsWith('[')) {
      const closeBracket = trimmed.indexOf(']');
      if (closeBracket === -1) {
        throw new UnsafeMongoUriError(
          'Invalid MONGODB_URI format. Use localhost or 127.0.0.1 when NODE_ENV is not "production".'
        );
      }
      return trimmed.slice(0, closeBracket + 1).toLowerCase();
    }
    const colonIndex = trimmed.indexOf(':');
    const host = colonIndex === -1 ? trimmed : trimmed.slice(0, colonIndex);
    return host.toLowerCase();
  });
}

function isDevelopmentAtlasUri(uri) {
  // Match the literal database path so URL normalization cannot change the target.
  if (!/^mongodb\+srv:\/\/(?:[^@/?#\s]+@)?(?:[a-zA-Z0-9-]+\.)+mongodb\.net\/tce-connect-dev(?:\?[^#\s]*)?$/.test(uri)) {
    return false;
  }
  const options = new URLSearchParams(uri.split('?').slice(1).join('?'));
  return !Array.from(options.keys()).some(key => key.toLowerCase() === 'dbname');
}

function assertSafeMongoUri(uri, nodeEnv = process.env.NODE_ENV) {
  if (typeof uri !== 'string' || !uri.trim()) {
    throw new UnsafeMongoUriError('MONGODB_URI is required.');
  }

  const trimmedUri = uri.trim();
  if (nodeEnv === 'production') {
    return trimmedUri;
  }
  if (nodeEnv === 'development' && trimmedUri.startsWith('mongodb+srv://')) {
    if (isDevelopmentAtlasUri(trimmedUri)) return trimmedUri;
    throw new UnsafeMongoUriError(
      'Refusing to connect to a non-local MongoDB URI. With NODE_ENV=development, Atlas requires /tce-connect-dev before the query string.'
    );
  }

  const hosts = extractHosts(trimmedUri);
  for (const host of hosts) {
    if (!ALLOWED_DEV_HOSTS.has(host)) {
      throw new UnsafeMongoUriError(
        'Refusing to connect to a non-local MongoDB host when NODE_ENV is not "production". Use localhost or 127.0.0.1.'
      );
    }
  }

  return trimmedUri;
}

module.exports = {
  assertSafeMongoUri,
  UnsafeMongoUriError,
};
