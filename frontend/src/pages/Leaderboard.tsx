import { useState, useEffect, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { AppShell } from '@/components/AppShell';
import { LeaderboardCard } from '@/components/LeaderboardCard';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Trophy, Search, X, ArrowLeft, Settings2, Users, User } from 'lucide-react';
import { toast } from 'sonner';
import {
  LeaderboardRecord,
  getActiveAuth,
  leaderboardApi,
} from '@/lib/leaderboard';

type FilterType = 'all' | 'individual' | 'team';

export default function Leaderboard() {
  const navigate = useNavigate();
  const [auth, setAuth] = useState<{ token: string | null; role: 'student' | 'organizer' | 'admin' | null }>(() =>
    getActiveAuth()
  );
  const [records, setRecords] = useState<LeaderboardRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<FilterType>('all');

  useEffect(() => {
    const active = getActiveAuth();
    setAuth(active);
    if (!active.token || !active.role) {
      navigate('/login', { replace: true });
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError('');
    leaderboardApi<LeaderboardRecord[]>('', { tokenOverride: active.token })
      .then((data) => {
        if (!cancelled) {
          setRecords(Array.isArray(data) ? data : []);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          const message = err instanceof Error ? err.message : 'Failed to load leaderboard';
          setError(message);
          toast.error(message);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [navigate]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((record) => {
      if (typeFilter !== 'all' && record.eventType !== typeFilter) return false;
      if (!q) return true;
      const inEvent =
        record.event?.title?.toLowerCase().includes(q) ||
        record.event?.club?.toLowerCase().includes(q) ||
        record.event?.venue?.toLowerCase().includes(q) ||
        record.organizer?.name?.toLowerCase().includes(q);
      if (inEvent) return true;
      return (record.entries || []).some((entry) => {
        if (
          entry.studentName?.toLowerCase().includes(q) ||
          entry.registerNumber?.toLowerCase().includes(q) ||
          entry.teamName?.toLowerCase().includes(q)
        ) {
          return true;
        }
        return (entry.members || []).some(
          (m) =>
            m.name?.toLowerCase().includes(q) ||
            m.registerNumber?.toLowerCase().includes(q)
        );
      });
    });
  }, [records, searchQuery, typeFilter]);

  const roleHeading =
    auth.role === 'organizer'
      ? {
          title: 'Previous Event Winners',
          subtitle: 'Published leaderboard results from completed events managed by you.',
          breadcrumb: ['Organizer', 'Leaderboard'],
        }
      : auth.role === 'admin'
      ? {
          title: 'All Event Winners',
          subtitle: 'Read-only leaderboard of all published previous events across TCE Connect.',
          breadcrumb: ['Admin', 'Leaderboard'],
        }
      : {
          title: 'Event Leaderboard',
          subtitle: 'Celebrating top winners from previous completed events across campus.',
          breadcrumb: ['Student', 'Leaderboard'],
        };

  const mainContent = (
    <div className="space-y-6">
      {/* Search & Filter Bar */}
      <Card className="p-4 bg-white border-border rounded-2xl shadow-sm">
        <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by event, winner, team, or register number..."
              className="pl-9 pr-9"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {[
              { key: 'all' as FilterType, label: 'All Events' },
              { key: 'individual' as FilterType, label: 'Individual', Icon: User },
              { key: 'team' as FilterType, label: 'Team', Icon: Users },
            ].map(({ key, label, Icon }) => (
              <Button
                key={key}
                type="button"
                size="sm"
                variant={typeFilter === key ? 'default' : 'outline'}
                onClick={() => setTypeFilter(key)}
                className="text-xs sm:text-sm"
              >
                {Icon && <Icon className="h-3.5 w-3.5 mr-1.5" />}
                {label}
              </Button>
            ))}
          </div>
        </div>
      </Card>

      {/* States */}
      {loading ? (
        <Card className="p-10 text-center bg-white border-border rounded-2xl">
          <div className="h-8 w-8 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-sm text-muted-foreground">Loading leaderboard results...</p>
        </Card>
      ) : error ? (
        <Card className="p-8 text-center bg-white border-destructive/30 rounded-2xl">
          <p className="text-sm text-destructive font-medium">{error}</p>
        </Card>
      ) : filteredRecords.length === 0 ? (
        <Card className="p-10 text-center bg-white border-border rounded-2xl space-y-2">
          <div className="h-12 w-12 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto">
            <Trophy className="h-6 w-6" />
          </div>
          <h3 className="text-base font-semibold text-foreground">No leaderboard results found</h3>
          <p className="text-sm text-muted-foreground max-w-md mx-auto">
            {searchQuery || typeFilter !== 'all'
              ? 'Try adjusting your search query or event type filter.'
              : auth.role === 'organizer'
              ? 'Once you publish results for your completed events, they will appear here.'
              : 'Published results from completed events will appear here.'}
          </p>
          {auth.role === 'organizer' && (
            <div className="pt-2">
              <Button asChild size="sm">
                <Link to="/organizer-dashboard">Go to Manage Leaderboard</Link>
              </Button>
            </div>
          )}
        </Card>
      ) : (
        <div className="space-y-6">
          <div className="flex items-center justify-between text-sm text-muted-foreground px-1">
            <span>
              Showing <strong className="text-foreground">{filteredRecords.length}</strong>{' '}
              {filteredRecords.length === 1 ? 'event' : 'events'}
            </span>
            {auth.role !== 'organizer' && (
              <Badge variant="outline" className="text-xs bg-white">
                Read-only view
              </Badge>
            )}
          </div>

          {filteredRecords.map((record) => (
            <LeaderboardCard
              key={record._id}
              leaderboard={record}
              showOrganizer={auth.role === 'admin'}
            />
          ))}
        </div>
      )}
    </div>
  );

  // Admin uses a dedicated header matching AdminDashboard (since Admin uses admin_token)
  if (auth.role === 'admin') {
    return (
      <div className="min-h-screen bg-[#f8fafc]">
        <header className="bg-white border-b border-border sticky top-0 z-40 shadow-sm">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src="/tce-logo.png"
                alt="TCE Logo"
                className="h-9 w-9 object-contain shrink-0"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
              <div className="min-w-0">
                <h1 className="text-lg font-bold text-primary flex items-center gap-2 truncate">
                  <Trophy className="h-5 w-5 shrink-0" />
                  TCE Connect Leaderboard
                </h1>
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={() => navigate('/admin/dashboard')}>
              <ArrowLeft className="h-4 w-4 mr-1.5" />
              Back to Admin Dashboard
            </Button>
          </div>
        </header>

        <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
          <div className="rounded-2xl border border-border bg-white p-6 shadow-sm flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-4 min-w-0">
              <div className="h-12 w-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <Trophy className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <h2 className="text-2xl font-bold text-foreground">{roleHeading.title}</h2>
                <p className="text-sm text-muted-foreground mt-1">{roleHeading.subtitle}</p>
              </div>
            </div>
          </div>

          {mainContent}
        </main>
      </div>
    );
  }

  return (
    <AppShell
      breadcrumb={roleHeading.breadcrumb}
      hero={
        <div className="rounded-2xl border border-border bg-white p-6 shadow-sm flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4 min-w-0">
            <div className="h-12 w-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <Trophy className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <h1 className="text-2xl font-bold text-foreground">{roleHeading.title}</h1>
              <p className="text-sm text-muted-foreground mt-1">{roleHeading.subtitle}</p>
            </div>
          </div>

          {auth.role === 'organizer' && (
            <Button
              variant="outline"
              onClick={() => navigate('/organizer-dashboard', { state: { section: 'leaderboard' } })}
              className="shrink-0"
            >
              <Settings2 className="h-4 w-4 mr-2 text-primary" />
              Manage Leaderboard
            </Button>
          )}
        </div>
      }
    >
      {mainContent}
    </AppShell>
  );
}
