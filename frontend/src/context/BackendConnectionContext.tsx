import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { API_BASE_URL, HEALTH_CHECK_URL } from '@/config/api';
import { CONNECTION_CONFIG } from '@/config/connection';

export type ConnectionState =
  | 'INITIALIZING'
  | 'CONNECTING'
  | 'WAKING_UP'
  | 'CONNECTED'
  | 'CONNECTION_FAILED';

export interface BackendConnectionContextValue {
  state: ConnectionState;
  isConnected: boolean;
  retry: () => void;
  reportBackendUnavailable: () => void;
}

const BackendConnectionContext = createContext<BackendConnectionContextValue | null>(null);

function isHealthyJsonPayload(data: unknown): data is { status: 'ok' } {
  return (
    typeof data === 'object' &&
    data !== null &&
    'status' in data &&
    (data as { status?: unknown }).status === 'ok'
  );
}

function getRequestUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

function isApiRequestUrl(url: string, apiBaseUrl: string): boolean {
  const normalizedBase = apiBaseUrl.replace(/\/+$/, '');
  return url === normalizedBase || url.startsWith(`${normalizedBase}/`) || url.startsWith(`${normalizedBase}?`);
}

function isBinaryApiPath(url: string): boolean {
  return /\/events\/posters\//i.test(url);
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

function shouldTriggerWakeUpFromResponse(response: Response, url: string): boolean {
  if (response.status === 502 || response.status === 503 || response.status === 504) {
    return true;
  }
  const contentType = response.headers?.get?.('content-type') || '';
  if (!isBinaryApiPath(url) && contentType.toLowerCase().includes('text/html')) {
    return true;
  }
  return false;
}

export interface BackendConnectionProviderProps {
  children: React.ReactNode;
  healthUrl?: string;
  apiBaseUrl?: string;
}

export function BackendConnectionProvider({
  children,
  healthUrl = HEALTH_CHECK_URL,
  apiBaseUrl = API_BASE_URL,
}: BackendConnectionProviderProps) {
  const [state, setState] = useState<ConnectionState>('INITIALIZING');
  const stateRef = useRef<ConnectionState>('INITIALIZING');

  const mountedRef = useRef(false);
  const runIdRef = useRef(0);
  const inFlightRef = useRef(false);
  const activeAbortRef = useRef<AbortController | null>(null);
  const requestTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wakingUpTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const totalTimeoutTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cycleStartRef = useRef<number>(0);

  const updateState = useCallback((next: ConnectionState) => {
    stateRef.current = next;
    if (mountedRef.current) {
      setState(next);
    }
  }, []);

  const clearTimer = (ref: React.MutableRefObject<ReturnType<typeof setTimeout> | null>) => {
    if (ref.current !== null) {
      clearTimeout(ref.current);
      ref.current = null;
    }
  };

  const stopActiveCycle = useCallback(() => {
    runIdRef.current += 1;
    inFlightRef.current = false;
    clearTimer(requestTimeoutRef);
    clearTimer(retryTimerRef);
    clearTimer(wakingUpTimerRef);
    clearTimer(totalTimeoutTimerRef);
    if (activeAbortRef.current) {
      activeAbortRef.current.abort();
      activeAbortRef.current = null;
    }
  }, []);

  const startConnectionCycle = useCallback(
    (initialState: 'CONNECTING' | 'WAKING_UP' = 'CONNECTING') => {
      stopActiveCycle();
      const runId = runIdRef.current;
      cycleStartRef.current = Date.now();
      updateState(initialState);

      const failConnection = () => {
        if (runId !== runIdRef.current || !mountedRef.current) return;
        stopActiveCycle();
        updateState('CONNECTION_FAILED');
      };

      const scheduleRetry = () => {
        if (runId !== runIdRef.current || !mountedRef.current) return;
        const elapsed = Date.now() - cycleStartRef.current;
        if (elapsed >= CONNECTION_CONFIG.TOTAL_TIMEOUT_MS) {
          failConnection();
          return;
        }
        clearTimer(retryTimerRef);
        retryTimerRef.current = setTimeout(() => {
          retryTimerRef.current = null;
          void runHealthCheck();
        }, CONNECTION_CONFIG.RETRY_INTERVAL_MS);
      };

      const runHealthCheck = async () => {
        if (runId !== runIdRef.current || !mountedRef.current || inFlightRef.current) {
          return;
        }
        if (Date.now() - cycleStartRef.current >= CONNECTION_CONFIG.TOTAL_TIMEOUT_MS) {
          failConnection();
          return;
        }

        inFlightRef.current = true;
        const controller = new AbortController();
        activeAbortRef.current = controller;

        let timedOut = false;
        clearTimer(requestTimeoutRef);
        requestTimeoutRef.current = setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, CONNECTION_CONFIG.REQUEST_TIMEOUT_MS);

        let isReady = false;
        try {
          const response = await fetch(healthUrl, {
            method: 'GET',
            headers: { Accept: 'application/json' },
            cache: 'no-store',
            signal: controller.signal,
          });

          if (runId !== runIdRef.current || !mountedRef.current) {
            return;
          }

          if (response.status === 200) {
            const contentType = (response.headers?.get?.('content-type') || '').toLowerCase();
            const isDisallowedContentType =
              contentType.length > 0 && !contentType.includes('application/json');
            if (!isDisallowedContentType) {
              const payload = await response.json();
              isReady = isHealthyJsonPayload(payload);
            }
          }
        } catch {
          // Network error, CORS error, invalid JSON, or request timeout: treat as retry.
          if (runId !== runIdRef.current || !mountedRef.current) {
            return;
          }
          if (!timedOut && controller.signal.aborted) {
            return;
          }
        } finally {
          if (runId === runIdRef.current) {
            clearTimer(requestTimeoutRef);
            if (activeAbortRef.current === controller) {
              activeAbortRef.current = null;
            }
            inFlightRef.current = false;
          }
        }

        if (runId !== runIdRef.current || !mountedRef.current) {
          return;
        }

        if (isReady) {
          stopActiveCycle();
          updateState('CONNECTED');
          return;
        }

        scheduleRetry();
      };

      if (initialState === 'CONNECTING') {
        wakingUpTimerRef.current = setTimeout(() => {
          wakingUpTimerRef.current = null;
          if (runId !== runIdRef.current || !mountedRef.current) return;
          if (stateRef.current === 'CONNECTING') {
            updateState('WAKING_UP');
          }
        }, CONNECTION_CONFIG.WAKING_UP_DELAY_MS);
      }

      totalTimeoutTimerRef.current = setTimeout(() => {
        totalTimeoutTimerRef.current = null;
        failConnection();
      }, CONNECTION_CONFIG.TOTAL_TIMEOUT_MS);

      void runHealthCheck();
    },
    [healthUrl, stopActiveCycle, updateState]
  );

  const retry = useCallback(() => {
    startConnectionCycle('CONNECTING');
  }, [startConnectionCycle]);

  const reportBackendUnavailable = useCallback(() => {
    if (stateRef.current !== 'CONNECTED') return;
    startConnectionCycle('WAKING_UP');
  }, [startConnectionCycle]);

  useEffect(() => {
    mountedRef.current = true;
    startConnectionCycle('CONNECTING');

    return () => {
      mountedRef.current = false;
      stopActiveCycle();
    };
  }, [startConnectionCycle, stopActiveCycle]);

  // Scoped fetch interceptor: detects backend sleep on API requests without
  // automatically resending any request (especially writes like POST/PUT/PATCH/DELETE).
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.fetch !== 'function') {
      return;
    }

    const originalFetch = window.fetch.bind(window);
    const wrappedFetch: typeof window.fetch = async (input, init) => {
      const url = getRequestUrl(input);
      const monitorRequest =
        stateRef.current === 'CONNECTED' &&
        isApiRequestUrl(url, apiBaseUrl) &&
        !url.startsWith(healthUrl);

      if (!monitorRequest) {
        return originalFetch(input, init);
      }

      try {
        const response = await originalFetch(input, init);
        if (shouldTriggerWakeUpFromResponse(response, url)) {
          reportBackendUnavailable();
        }
        return response;
      } catch (error) {
        if (!isAbortError(error)) {
          reportBackendUnavailable();
        }
        throw error;
      }
    };

    window.fetch = wrappedFetch;
    return () => {
      if (window.fetch === wrappedFetch) {
        window.fetch = originalFetch;
      }
    };
  }, [apiBaseUrl, healthUrl, reportBackendUnavailable]);

  const value = useMemo<BackendConnectionContextValue>(
    () => ({
      state,
      isConnected: state === 'CONNECTED',
      retry,
      reportBackendUnavailable,
    }),
    [retry, reportBackendUnavailable, state]
  );

  return (
    <BackendConnectionContext.Provider value={value}>
      {children}
    </BackendConnectionContext.Provider>
  );
}

export function useBackendConnection(): BackendConnectionContextValue {
  const context = useContext(BackendConnectionContext);
  if (!context) {
    throw new Error('useBackendConnection must be used within a BackendConnectionProvider');
  }
  return context;
}
