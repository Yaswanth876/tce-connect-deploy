import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { MailOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { clearAuth, isTokenExpired } from '@/lib/auth';
import { teamRequest } from '@/lib/teams';

export default function Invite() {
  const location = useLocation();
  const navigate = useNavigate();
  const token = new URLSearchParams(location.search).get('token');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const valid = token && /^[a-f0-9]{64}$/.test(token);
  const from = { pathname: '/invite', search: location.search };
  if (valid && isTokenExpired()) return <Navigate to="/login" replace state={{ from }} />;

  async function respond(choice: 'accept' | 'decline') {
    setBusy(true);
    setError('');
    try {
      const result = await teamRequest<{event?: string}>('/invites/' + choice, 'POST', { token });
      navigate(result.event ? '/events/' + result.event : '/events', { replace: true });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not respond');
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-muted/40 p-5">
      <Card className="w-full max-w-md space-y-5 p-7">
        <MailOpen className="h-9 w-9 text-primary" />
        <h1 className="text-2xl font-bold">Team invitation</h1>
        {!valid ? <p role="alert">This link is incomplete. Ask the leader to resend your invitation.</p> : <>
          <p className="break-words text-sm">Signed in as <strong>{localStorage.getItem('tce_user_email')}</strong></p>
          <p className="text-sm text-muted-foreground">Check the event and team in your invitation email. Accepting reserves one seat and uses your registration for that date.</p>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          {localStorage.getItem('tce_user_role') === 'student' ? (
            <div className="flex flex-wrap gap-3">
              <Button disabled={busy} onClick={() => respond('accept')}>Accept invitation</Button>
              <Button variant="outline" disabled={busy} onClick={() => respond('decline')}>Decline</Button>
            </div>
          ) : <p>Sign in with the invited student account.</p>}
          <Button variant="link" disabled={busy} className="px-0" onClick={() => {
            clearAuth();
            navigate('/login', { replace: true, state: { from } });
          }}>Switch account</Button>
        </>}
        <Link className="block text-sm text-primary underline" to="/events">Browse events</Link>
      </Card>
    </main>
  );
}
