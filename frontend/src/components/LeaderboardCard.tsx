import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Calendar,
  MapPin,
  Users,
  User,
  Award,
  Medal,
  Trophy,
  Edit,
  Trash2,
  Send,
  Building2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  LeaderboardRecord,
  LeaderboardEntry,
  formatPositionLabel,
} from '@/lib/leaderboard';

interface LeaderboardCardProps {
  leaderboard: LeaderboardRecord;
  showStatus?: boolean;
  showOrganizer?: boolean;
  onEdit?: (leaderboard: LeaderboardRecord) => void;
  onPublish?: (leaderboard: LeaderboardRecord) => void;
  onDelete?: (leaderboard: LeaderboardRecord) => void;
  busy?: boolean;
}

const MEDAL_STYLES: Record<
  1 | 2 | 3,
  {
    emoji: string;
    label: string;
    border: string;
    headerBg: string;
    badge: string;
    iconColor: string;
  }
> = {
  1: {
    emoji: '🥇',
    label: 'Gold',
    border: 'border-amber-400/80 ring-1 ring-amber-300/60',
    headerBg: 'bg-amber-50/90',
    badge: 'bg-amber-100 text-amber-900 border-amber-300',
    iconColor: 'text-amber-500',
  },
  2: {
    emoji: '🥈',
    label: 'Silver',
    border: 'border-slate-300',
    headerBg: 'bg-slate-50',
    badge: 'bg-slate-100 text-slate-800 border-slate-300',
    iconColor: 'text-slate-500',
  },
  3: {
    emoji: '🥉',
    label: 'Bronze',
    border: 'border-orange-300',
    headerBg: 'bg-orange-50/70',
    badge: 'bg-orange-100 text-orange-900 border-orange-300',
    iconColor: 'text-orange-700',
  },
};

function PositionIcon({ position, className }: { position: 1 | 2 | 3; className?: string }) {
  if (position === 1) return <Trophy className={cn('h-4 w-4', MEDAL_STYLES[1].iconColor, className)} />;
  if (position === 2) return <Medal className={cn('h-4 w-4', MEDAL_STYLES[2].iconColor, className)} />;
  return <Award className={cn('h-4 w-4', MEDAL_STYLES[3].iconColor, className)} />;
}

export function LeaderboardCard({
  leaderboard,
  showStatus = false,
  showOrganizer = false,
  onEdit,
  onPublish,
  onDelete,
  busy = false,
}: LeaderboardCardProps) {
  const entriesByPos = new Map<number, LeaderboardEntry>();
  for (const entry of leaderboard.entries || []) {
    entriesByPos.set(entry.position, entry);
  }

  const orderedIndividual: (1 | 2 | 3)[] = [1, 2, 3];
  const podiumOrderDesktop: Record<1 | 2 | 3, string> = {
    2: 'md:order-1 md:mt-5',
    1: 'md:order-2 md:mt-0',
    3: 'md:order-3 md:mt-5',
  };

  const eventTitle = leaderboard.event?.title || 'Untitled Event';
  const eventDate = leaderboard.event?.eventDateKey || '';
  const eventVenue = leaderboard.event?.venue;
  const eventClub = leaderboard.event?.club;
  const isTeam = leaderboard.eventType === 'team';

  return (
    <Card className="overflow-hidden border border-border bg-white shadow-sm hover:shadow-md transition-shadow rounded-2xl">
      {/* Event Header */}
      <div className="border-b border-border bg-primary/[0.03] px-5 py-4 sm:px-6 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="outline"
              className={cn(
                'text-xs font-semibold border',
                isTeam
                  ? 'bg-primary/10 text-primary border-primary/25'
                  : 'bg-white text-primary border-primary/30'
              )}
            >
              {isTeam ? <Users className="h-3 w-3 mr-1" /> : <User className="h-3 w-3 mr-1" />}
              {isTeam ? 'Team Event' : 'Individual Event'}
            </Badge>

            {showStatus && (
              <Badge
                variant="outline"
                className={cn(
                  'text-xs font-semibold',
                  leaderboard.status === 'published'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                )}
              >
                {leaderboard.status === 'published' ? 'Published' : 'Draft'}
              </Badge>
            )}

            {eventClub && (
              <Badge variant="secondary" className="text-xs font-medium">
                {eventClub}
              </Badge>
            )}
          </div>

          <h3 className="text-lg sm:text-xl font-bold text-primary leading-snug break-words">
            {eventTitle}
          </h3>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            {eventDate && (
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-primary/70" />
                {eventDate}
              </span>
            )}
            {eventVenue && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-primary/70" />
                {eventVenue}
              </span>
            )}
            {showOrganizer && leaderboard.organizer?.name && (
              <span className="inline-flex items-center gap-1">
                <Building2 className="h-3.5 w-3.5 text-primary/70" />
                {leaderboard.organizer.name}
                {leaderboard.organizer.clubName ? ` (${leaderboard.organizer.clubName})` : ''}
              </span>
            )}
          </div>
        </div>

        {(onEdit || onPublish || onDelete) && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onPublish && leaderboard.status === 'draft' && (
              <Button
                size="sm"
                onClick={() => onPublish(leaderboard)}
                disabled={busy}
              >
                <Send className="h-3.5 w-3.5 mr-1.5" />
                Publish
              </Button>
            )}
            {onEdit && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => onEdit(leaderboard)}
                disabled={busy}
              >
                <Edit className="h-3.5 w-3.5 mr-1.5" />
                Edit
              </Button>
            )}
            {onDelete && (
              <Button
                size="sm"
                variant="outline"
                className="text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive"
                onClick={() => onDelete(leaderboard)}
                disabled={busy}
              >
                <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                Delete
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Winners Body */}
      <div className="p-5 sm:p-6">
        {!isTeam ? (
          /* INDIVIDUAL EVENT LAYOUT: 3-column podium grid (2nd | 1st prominent | 3rd) */
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
            {orderedIndividual.map((pos) => {
              const entry = entriesByPos.get(pos);
              const style = MEDAL_STYLES[pos];
              const isFirst = pos === 1;

              return (
                <div
                  key={pos}
                  className={cn(
                    'flex flex-col rounded-xl border bg-white overflow-hidden transition-shadow hover:shadow-sm',
                    style.border,
                    podiumOrderDesktop[pos],
                    isFirst && 'md:pb-2'
                  )}
                >
                  <div
                    className={cn(
                      'px-4 py-2.5 border-b flex items-center justify-between',
                      style.headerBg
                    )}
                  >
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-foreground">
                      <span aria-hidden="true" className={cn(isFirst ? 'text-lg' : 'text-base')}>
                        {style.emoji}
                      </span>
                      {formatPositionLabel(pos)}
                    </span>
                    <Badge variant="outline" className={cn('text-[11px] font-semibold border', style.badge)}>
                      <PositionIcon position={pos} className="h-3 w-3 mr-1" />
                      {style.label}
                    </Badge>
                  </div>

                  <div className={cn('p-4 flex-1 flex flex-col justify-center gap-2.5', isFirst && 'py-5')}>
                    {entry && entry.studentName ? (
                      <>
                        <div>
                          <p
                            className={cn(
                              'font-bold text-foreground leading-snug break-words',
                              isFirst ? 'text-lg text-primary' : 'text-base'
                            )}
                          >
                            {entry.studentName}
                          </p>
                        </div>
                        <dl className="grid grid-cols-2 gap-2 pt-2 border-t border-border/70 text-xs">
                          <div>
                            <dt className="text-muted-foreground">Register No.</dt>
                            <dd className="font-semibold text-foreground mt-0.5 break-all">
                              {entry.registerNumber || '—'}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-muted-foreground">Academic Year</dt>
                            <dd className="font-semibold text-foreground mt-0.5">
                              {entry.academicYear || '—'}
                            </dd>
                          </div>
                        </dl>
                      </>
                    ) : (
                      <p className="text-xs italic text-muted-foreground">Not yet assigned</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* TEAM EVENT LAYOUT: Distinct full-width stacked ranking cards highlighting Team Name */
          <div className="space-y-4">
            {([1, 2, 3] as const).map((pos) => {
              const entry = entriesByPos.get(pos);
              const style = MEDAL_STYLES[pos];
              const isFirst = pos === 1;
              const members = entry?.members || [];

              return (
                <div
                  key={pos}
                  className={cn(
                    'rounded-xl border bg-white overflow-hidden transition-shadow hover:shadow-sm',
                    style.border
                  )}
                >
                  <div
                    className={cn(
                      'px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2',
                      style.headerBg
                    )}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        aria-hidden="true"
                        className={cn('leading-none shrink-0', isFirst ? 'text-2xl' : 'text-xl')}
                      >
                        {style.emoji}
                      </span>
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          {formatPositionLabel(pos)}
                        </p>
                        <h4
                          className={cn(
                            'font-bold leading-snug break-words',
                            isFirst ? 'text-lg text-primary' : 'text-base text-foreground'
                          )}
                        >
                          {entry?.teamName || 'Not yet assigned'}
                        </h4>
                      </div>
                    </div>

                    <Badge variant="outline" className={cn('text-xs font-semibold border shrink-0', style.badge)}>
                      <PositionIcon position={pos} className="h-3.5 w-3.5 mr-1" />
                      {style.label} &middot; {formatPositionLabel(pos)}
                    </Badge>
                  </div>

                  <div className="p-4">
                    {members.length > 0 ? (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="border-b border-border text-left text-xs text-muted-foreground">
                              <th className="pb-2 pr-4 font-medium">Member Name</th>
                              <th className="pb-2 pr-4 font-medium">Register Number</th>
                              <th className="pb-2 font-medium">Academic Year</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border/60">
                            {members.map((member, idx) => (
                              <tr key={`${member.registerNumber}-${idx}`}>
                                <td className="py-2 pr-4 font-medium text-foreground">
                                  {member.name || '—'}
                                </td>
                                <td className="py-2 pr-4 text-muted-foreground">
                                  {member.registerNumber || '—'}
                                </td>
                                <td className="py-2 text-muted-foreground">
                                  {member.academicYear || '—'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="text-xs italic text-muted-foreground">No team members added yet</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Card>
  );
}
