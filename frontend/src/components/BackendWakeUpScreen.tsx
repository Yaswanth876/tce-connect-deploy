import { AlertTriangle, Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CONNECTION_MESSAGES } from '@/config/connection';
import { useBackendConnection } from '@/context/BackendConnectionContext';

export function BackendWakeUpScreen() {
  const { state, retry } = useBackendConnection();

  const isFailed = state === 'CONNECTION_FAILED';
  const message =
    state === 'CONNECTION_FAILED'
      ? CONNECTION_MESSAGES.CONNECTION_FAILED
      : state === 'WAKING_UP'
        ? CONNECTION_MESSAGES.WAKING_UP
        : CONNECTION_MESSAGES.CONNECTING;

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-gradient-to-br from-background via-background to-muted/40 px-4">
      <div
        className="w-full max-w-md rounded-2xl border bg-card p-8 text-center shadow-lg"
        role={isFailed ? 'alert' : 'status'}
        aria-live={isFailed ? 'assertive' : 'polite'}
      >
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-primary/10">
          {isFailed ? (
            <AlertTriangle className="h-8 w-8 text-destructive" aria-hidden="true" />
          ) : (
            <Loader2 className="h-8 w-8 animate-spin text-primary" aria-hidden="true" />
          )}
        </div>

        <h1 className="mb-2 text-lg font-semibold text-foreground">TCE Connect</h1>
        <p className="text-sm text-muted-foreground leading-relaxed">{message}</p>

        {isFailed && (
          <Button onClick={retry} className="mt-6 gap-2" type="button">
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Retry
          </Button>
        )}
      </div>
    </div>
  );
}
