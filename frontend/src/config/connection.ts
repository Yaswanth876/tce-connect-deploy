// Single source of truth for backend wake-up timings and user-facing messages.
export const CONNECTION_CONFIG = {
  REQUEST_TIMEOUT_MS: 10_000,
  RETRY_INTERVAL_MS: 3_000,
  WAKING_UP_DELAY_MS: 5_000,
  TOTAL_TIMEOUT_MS: 120_000,
} as const;

export const CONNECTION_MESSAGES = {
  CONNECTING: 'Connecting to the server...',
  WAKING_UP: 'Starting the application server. This may take up to a minute...',
  CONNECTION_FAILED: 'Unable to connect to the server. Please try again.',
} as const;
