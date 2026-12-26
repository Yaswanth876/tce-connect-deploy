import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { teamRequest, type Membership } from '@/lib/teams';

type Props = { eventId: string; registered: boolean; minimum: number; maximum: number; full: boolean;
  onChange: () => void };

export default function TeamPanel({ eventId, registered, minimum, maximum, full, onChange }: Props) {
  const location = useLocation();
  const user = localStorage.getItem('tce_user_id');
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const path = '/events/' + eventId + '/teams';
  const membership = useQuery({
    queryKey: ['team', eventId, user],
    queryFn: () => teamRequest<Membership>(path + '/me'),
    enabled: registered && !!user, retry: false, refetchInterval: 30000, gcTime: 0
  });

  async function change(url: string, method = 'POST', body?: object, reload = false) {
    setBusy(true);
    setError('');
    try {
      const result = await teamRequest<{ failedEmails?: number }>(url, method, body);
      setValue('');
      if (result.failedEmails) window.alert('Team disbanded. Some members could not be emailed.');
      if (reload) onChange();
      else await membership.refetch();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not update team');
    } finally {
      setBusy(false);
    }
  }

  if (!user) return <Link to="/login" state={{ from: location }} className="text-primary underline">Sign in to create a team</Link>;
  if (registered && membership.isPending) return <p>Loading team...</p>;
  if (registered && membership.error) return <p role="alert">{membership.error.message}</p>;
  const info = membership.data;
  const team = info?.team;
  const leader = team?.leader === user;
  const canInvite = leader && team.memberCount < maximum && !full;
  const teamPath = '/teams/' + team?._id;

  return (
    <section className="space-y-4">
      <h3 className="break-words text-lg font-semibold">{team?.name || 'Create a team'}</h3>
      <p className="text-sm text-muted-foreground">{minimum} to {maximum} members per team</p>
      {info && team && <>
        <Badge variant="outline">{team.status}</Badge>
        <h4 className="text-sm font-semibold">Members ({team.memberCount})</h4>
        <ul className="space-y-1 text-sm">{info.members.map(member => (
          <li key={member._id}>{member.name}{member._id === team.leader && ' (Leader)'}</li>
        ))}</ul>
      </>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {full && <p>Event full</p>}
      {(!registered && !full || canInvite) && (
        <form className="space-y-2" onSubmit={e => {
          e.preventDefault();
          if (team) change(teamPath + '/invites', 'POST', { email: value.trim() });
          else change(path, 'POST', { name: value.trim() }, true);
        }}>
          <label className="text-sm font-medium">{team ? 'Student email' : 'Team name'}
            <Input required type={team ? 'email' : 'text'} maxLength={team ? 254 : 100}
              placeholder={team ? 'name@student.tce.edu' : 'Choose a name'}
              value={value} onChange={e => setValue(e.target.value)} />
          </label>
          <Button className="w-full" disabled={busy || !value.trim()}>{team ? 'Send invitation' : 'Create team'}</Button>
        </form>
      )}
      {info?.invites?.map(item => (
        <div key={item._id} className="space-y-2 border-t pt-3 text-sm">
          <p className="break-all font-medium">{item.email}</p>
          <p className="capitalize">
            {item.status}{' '}
            {item.status === 'pending' && (
              item.deliveryStatus === 'console'
                ? '(not sent — local preview mode; configure EMAIL_MODE=brevo in backend/.env)'
                : item.deliveryStatus === 'failed'
                ? '(email delivery failed — check Brevo config or click Resend)'
                : item.deliveryStatus === 'sent'
                ? '(email sent)'
                : `(${item.deliveryStatus})`
            )}
          </p>
          <div className="flex gap-2">
            {item.canResend && <Button size="sm" variant="outline" disabled={busy}
              onClick={() => change('/invites/' + item._id + '/resend')}>Resend</Button>}
            {item.status === 'pending' && <Button size="sm" variant="ghost" disabled={busy}
              onClick={() => change('/invites/' + item._id, 'DELETE')}>Revoke</Button>}
          </div>
        </div>
      ))}
      {team && <Button variant="outline" disabled={busy} className="text-destructive" onClick={() => {
        if (window.confirm(leader ? 'Disband the team and release all members\u2019 seats?' : 'Leave this team and release your seat?')) {
          change(teamPath + (leader ? '' : '/members/me'), 'DELETE', undefined, true);
        }
      }}>{leader ? 'Disband team' : 'Leave team'}</Button>}
    </section>
  );
}
