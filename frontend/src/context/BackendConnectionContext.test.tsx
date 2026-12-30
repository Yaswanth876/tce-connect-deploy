import React from 'react';
import { render, screen, act, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  BackendConnectionProvider,
  useBackendConnection,
} from '@/context/BackendConnectionContext';
import { BackendWakeUpScreen } from '@/components/BackendWakeUpScreen';
import { CONNECTION_CONFIG, CONNECTION_MESSAGES } from '@/config/connection';

const HEALTH_URL = 'https://api.example.test/health';
const API_BASE_URL = 'https://api.example.test/api';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function htmlResponse(html = '<html><body>Starting...</body></html>', status = 200): Response {
  return new Response(html, {
    status,
    headers: { 'Content-Type': 'text/html' },
  });
}

function TestApp({ onConnectedMount }: { onConnectedMount?: () => void }) {
  const { isConnected, state } = useBackendConnection();
  if (!isConnected) {
    return (
      <>
        <div data-testid="state">{state}</div>
        <BackendWakeUpScreen />
      </>
    );
  }
  return <ProtectedChild onMount={onConnectedMount} />;
}

function ProtectedChild({ onMount }: { onMount?: () => void }) {
  React.useEffect(() => {
    onMount?.();
  }, [onMount]);
  return (
    <div>
      <div data-testid="state">CONNECTED</div>
      <div>Main Application Loaded</div>
    </div>
  );
}

describe('BackendConnectionContext', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  async function flushMicrotasks() {
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
  }

  it('immediate success: renders app after 200 {"status":"ok"} and stops polling', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ status: 'ok' }, 200));
    vi.stubGlobal('fetch', fetchMock);
    const onMount = vi.fn();

    render(
      <BackendConnectionProvider healthUrl={HEALTH_URL} apiBaseUrl={API_BASE_URL}>
        <TestApp onConnectedMount={onMount} />
      </BackendConnectionProvider>
    );

    expect(screen.getByText(CONNECTION_MESSAGES.CONNECTING)).toBeInTheDocument();
    expect(onMount).not.toHaveBeenCalled();

    await flushMicrotasks();

    expect(screen.getByText('Main Application Loaded')).toBeInTheDocument();
    expect(onMount).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      vi.advanceTimersByTime(60_000);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('delayed success: switches to WAKING_UP after 5s and then connects', async () => {
    let callCount = 0;
    const fetchMock = vi.fn().mockImplementation(async () => {
      callCount += 1;
      if (callCount <= 2) {
        throw new TypeError('Failed to fetch');
      }
      return jsonResponse({ status: 'ok' }, 200);
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <BackendConnectionProvider healthUrl={HEALTH_URL} apiBaseUrl={API_BASE_URL}>
        <TestApp />
      </BackendConnectionProvider>
    );

    await flushMicrotasks();
    expect(screen.getByTestId('state')).toHaveTextContent('CONNECTING');
    expect(screen.getByText(CONNECTION_MESSAGES.CONNECTING)).toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(CONNECTION_CONFIG.WAKING_UP_DELAY_MS);
    });
    expect(screen.getByTestId('state')).toHaveTextContent('WAKING_UP');
    expect(screen.getByText(CONNECTION_MESSAGES.WAKING_UP)).toBeInTheDocument();
    expect(screen.queryByText('Main Application Loaded')).not.toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(CONNECTION_CONFIG.RETRY_INTERVAL_MS);
    });
    await flushMicrotasks();

    expect(screen.getByText('Main Application Loaded')).toBeInTheDocument();
  });

  it('HTML response is treated as not ready and triggers retry', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(htmlResponse('<html><body>502 Bad Gateway</body></html>', 200))
      .mockResolvedValueOnce(jsonResponse({ status: 'ok' }, 200));
    vi.stubGlobal('fetch', fetchMock);

    render(
      <BackendConnectionProvider healthUrl={HEALTH_URL} apiBaseUrl={API_BASE_URL}>
        <TestApp />
      </BackendConnectionProvider>
    );

    await flushMicrotasks();
    expect(screen.queryByText('Main Application Loaded')).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      vi.advanceTimersByTime(CONNECTION_CONFIG.RETRY_INTERVAL_MS);
    });
    await flushMicrotasks();

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Main Application Loaded')).toBeInTheDocument();
  });

  it('503 then 200 retries and connects on HTTP 200 {"status":"ok"}', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ status: 'starting' }, 503))
      .mockResolvedValueOnce(jsonResponse({ status: 'starting' }, 200))
      .mockResolvedValueOnce(jsonResponse({ status: 'ok' }, 200));
    vi.stubGlobal('fetch', fetchMock);

    render(
      <BackendConnectionProvider healthUrl={HEALTH_URL} apiBaseUrl={API_BASE_URL}>
        <TestApp />
      </BackendConnectionProvider>
    );

    await flushMicrotasks();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Main Application Loaded')).not.toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(CONNECTION_CONFIG.RETRY_INTERVAL_MS);
    });
    await flushMicrotasks();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.queryByText('Main Application Loaded')).not.toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(CONNECTION_CONFIG.RETRY_INTERVAL_MS);
    });
    await flushMicrotasks();
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(screen.getByText('Main Application Loaded')).toBeInTheDocument();
  });

  it('total timeout: transitions to CONNECTION_FAILED after 120s and shows Retry', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('Network error'));
    vi.stubGlobal('fetch', fetchMock);

    render(
      <BackendConnectionProvider healthUrl={HEALTH_URL} apiBaseUrl={API_BASE_URL}>
        <TestApp />
      </BackendConnectionProvider>
    );

    await flushMicrotasks();

    await act(async () => {
      vi.advanceTimersByTime(CONNECTION_CONFIG.TOTAL_TIMEOUT_MS);
    });
    await flushMicrotasks();

    expect(screen.getByTestId('state')).toHaveTextContent('CONNECTION_FAILED');
    expect(screen.getByText(CONNECTION_MESSAGES.CONNECTION_FAILED)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument();

    const callsAtFailure = fetchMock.mock.calls.length;
    await act(async () => {
      vi.advanceTimersByTime(30_000);
    });
    expect(fetchMock).toHaveBeenCalledTimes(callsAtFailure);
  });

  it('manual Retry starts a fresh wake-up cycle and connects when backend recovers', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('Offline'));
    vi.stubGlobal('fetch', fetchMock);

    render(
      <BackendConnectionProvider healthUrl={HEALTH_URL} apiBaseUrl={API_BASE_URL}>
        <TestApp />
      </BackendConnectionProvider>
    );

    await flushMicrotasks();
    await act(async () => {
      vi.advanceTimersByTime(CONNECTION_CONFIG.TOTAL_TIMEOUT_MS);
    });
    await flushMicrotasks();
    expect(screen.getByTestId('state')).toHaveTextContent('CONNECTION_FAILED');

    fetchMock.mockReset();
    fetchMock.mockResolvedValueOnce(jsonResponse({ status: 'ok' }, 200));

    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    await flushMicrotasks();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Main Application Loaded')).toBeInTheDocument();
  });

  it('does not run overlapping health checks under React StrictMode and aborts on unmount', async () => {
    let activeRequests = 0;
    let maxConcurrent = 0;
    const abortedSignals: AbortSignal[] = [];

    const fetchMock = vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
      activeRequests += 1;
      maxConcurrent = Math.max(maxConcurrent, activeRequests);
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          abortedSignals.push(init.signal!);
          activeRequests -= 1;
          const abortErr = new Error('Aborted');
          abortErr.name = 'AbortError';
          reject(abortErr);
        });
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const { unmount } = render(
      <React.StrictMode>
        <BackendConnectionProvider healthUrl={HEALTH_URL} apiBaseUrl={API_BASE_URL}>
          <TestApp />
        </BackendConnectionProvider>
      </React.StrictMode>
    );

    await flushMicrotasks();
    expect(activeRequests).toBe(1);
    expect(maxConcurrent).toBe(1);

    unmount();
    expect(abortedSignals.length).toBeGreaterThanOrEqual(1);
    expect(activeRequests).toBe(0);
  });

  it('aborts hung health check after per-request timeout (10s) and retries after 3s', async () => {
    let callCount = 0;
    const fetchMock = vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
      callCount += 1;
      if (callCount === 1) {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const abortErr = new Error('Aborted');
            abortErr.name = 'AbortError';
            reject(abortErr);
          });
        });
      }
      return Promise.resolve(jsonResponse({ status: 'ok' }, 200));
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <BackendConnectionProvider healthUrl={HEALTH_URL} apiBaseUrl={API_BASE_URL}>
        <TestApp />
      </BackendConnectionProvider>
    );

    await act(async () => {
      vi.advanceTimersByTime(CONNECTION_CONFIG.REQUEST_TIMEOUT_MS);
    });
    await flushMicrotasks();
    expect(callCount).toBe(1);
    expect(screen.getByTestId('state')).toHaveTextContent('WAKING_UP');

    await act(async () => {
      vi.advanceTimersByTime(CONNECTION_CONFIG.RETRY_INTERVAL_MS);
    });
    await flushMicrotasks();
    expect(callCount).toBe(2);
    expect(screen.getByText('Main Application Loaded')).toBeInTheDocument();
  });

  it('failed write API request after connect returns to WAKING_UP without resending POST', async () => {
    let postCalls = 0;
    let healthCalls = 0;
    const fetchMock = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      if (url === HEALTH_URL) {
        healthCalls += 1;
        if (healthCalls === 1) return jsonResponse({ status: 'ok' }, 200);
        return jsonResponse({ status: 'starting' }, 503);
      }
      if (url === `${API_BASE_URL}/events` && init?.method === 'POST') {
        postCalls += 1;
        return jsonResponse({ status: 'starting' }, 503);
      }
      return jsonResponse({}, 404);
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <BackendConnectionProvider healthUrl={HEALTH_URL} apiBaseUrl={API_BASE_URL}>
        <TestApp />
      </BackendConnectionProvider>
    );

    await flushMicrotasks();
    expect(screen.getByText('Main Application Loaded')).toBeInTheDocument();

    await act(async () => {
      await fetch(`${API_BASE_URL}/events`, { method: 'POST', body: JSON.stringify({ title: 'Demo' }) });
    });
    await flushMicrotasks();

    expect(postCalls).toBe(1);
    expect(screen.getByTestId('state')).toHaveTextContent('WAKING_UP');
    expect(screen.getByText(CONNECTION_MESSAGES.WAKING_UP)).toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(10_000);
    });
    await flushMicrotasks();
    expect(postCalls).toBe(1);
  });
});
