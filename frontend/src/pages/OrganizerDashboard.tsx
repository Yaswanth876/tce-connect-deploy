import ParticipationFields from '@/components/ParticipationFields';
import { LeaderboardCard } from '@/components/LeaderboardCard';
import { LeaderboardEditor } from '@/components/LeaderboardEditor';
import { LeaderboardRecord, leaderboardApi } from '@/lib/leaderboard';
import { useState, useEffect, useRef, useMemo } from "react";
import { useLocation } from "react-router-dom";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Calendar, Plus, Edit, Ban, BarChart3, History, Upload, X, ShieldAlert, Building2, Users, Trophy } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import API_BASE_URL from "@/config/api";

const MAX_POSTER_BYTES = 5 * 1024 * 1024;
const ALLOWED_POSTER_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png']);
const ALLOWED_POSTER_EXTENSIONS = /\.(jpe?g|png)$/i;

interface EventItem {
  _id: string;
  title: string;
  eventDateKey: string;
  status: 'published' | 'cancelled';
  participantCount: number;
  teamCount?: number;
  maxParticipants: number;
  description?: string;
  time: string;
  venue: string;
  department: string;
  type: string;
  club: string;
  posterUrl?: string;
  participationType: 'solo' | 'team';
  minTeamSize?: number;
  maxTeamSize?: number;
}

interface Entry {
  _id: string;
  action: string;
  actor: { name: string } | null;
  timestamp: string;
  changes: Record<string, { old: unknown; new: unknown }>;
}

interface Participant {
  team?: { name: string; status: 'Incomplete' | 'Complete' };
  student: {
    _id: string; name: string; email: string; role: string;
    registerNumber?: string; department?: string; year?: string;
  };
}

interface PosterUpload {
  filename: string;
  mimeType: string;
  data: string;
  size: number;
}

const tabs = ['Upcoming', 'Past', 'Cancelled'] as const;
const todayIST = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

function resolvePosterUrl(posterUrl?: string): string {
  if (!posterUrl) return '';
  if (/^https?:\/\//i.test(posterUrl) || posterUrl.startsWith('data:')) return posterUrl;
  const origin = API_BASE_URL.replace(/\/api\/?$/i, '');
  return `${origin}${posterUrl.startsWith('/') ? '' : '/'}${posterUrl}`;
}

function formatEventType(value?: string): string {
  const normalized = (value || '').trim().toLowerCase();
  if (normalized === 'non-technical') return 'Non-Technical';
  if (!normalized) return 'Technical';
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function eventsApi<T>(path: string, method = 'GET', body?: object): Promise<T> {
  const response = await fetch(API_BASE_URL + '/events' + path, {
    method,
    headers: {
      Authorization: 'Bearer ' + localStorage.getItem('tce_token'),
      'Content-Type': 'application/json'
    },
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Request failed');
  return data;
}

function exportRoster(participants: Participant[]) {
  const quote = (value: string) => {
    const safe = /^[=+@\-\t\r]/.test(value) ? "'" + value : value;
    return '"' + safe.replace(/"/g, '""') + '"';
  };
  const rows = participants.map(({ student, team }) => [
    student.name, student.email, student.role, student.registerNumber, student.department,
    student.year, team?.name, team?.status,
  ].map(value => quote(value ?? '')).join(','));
  const link = document.createElement('a');
  const header = 'Name,Email,Role,Register Number,Department,Year,Team,Team Status';
  link.href = URL.createObjectURL(new Blob([[header, ...rows].join('\r\n')], { type: 'text/csv' }));
  link.download = 'participants.csv';
  link.click();
  URL.revokeObjectURL(link.href);
}

export default function OrganizerDashboard() {
  const userEmail = localStorage.getItem('tce_user_email');
  const location = useLocation();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [organizerName, setOrganizerName] = useState('');
  const [organizerDepartment, setOrganizerDepartment] = useState('');
  const [clubInfo, setClubInfo] = useState<{ name: string; description?: string; members?: number; portalUrl?: string } | null>(null);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [organizerClub, setOrganizerClub] = useState<string>('');
  const [clubError, setClubError] = useState<string>('');
  const [today, setToday] = useState(todayIST);
  const [tab, setTab] = useState<typeof tabs[number]>('Upcoming');
  const [highlight, setHighlight] = useState<string>(location.state?.createdId || '');
  const [editing, setEditing] = useState<EventItem | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [selected, setSelected] = useState<{ event: EventItem; view: 'history' | 'participants' } | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [people, setPeople] = useState<Participant[]>([]);
  const [detailsLoading, setDetailsLoading] = useState(false);

  // Leaderboard state
  const [leaderboards, setLeaderboards] = useState<LeaderboardRecord[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [editingLeaderboard, setEditingLeaderboard] = useState<LeaderboardRecord | null>(null);
  const [deletingLeaderboard, setDeletingLeaderboard] = useState<LeaderboardRecord | null>(null);
  const [leaderboardBusy, setLeaderboardBusy] = useState(false);
  const manageLeaderboardRef = useRef<HTMLDivElement | null>(null);

  // Form states
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [venue, setVenue] = useState("");
  const [department, setDepartment] = useState("");
  const [type, setType] = useState("");
  const [maxParticipants, setMaxParticipants] = useState("100");
  const [poster, setPoster] = useState<PosterUpload | null>(null);
  const [posterPreview, setPosterPreview] = useState<string>("");
  const [posterError, setPosterError] = useState<string>("");
  const [posterStatus, setPosterStatus] = useState<string>("");

  useEffect(() => {
    let active = true;
    const clock = window.setInterval(() => setToday(todayIST()), 30000);
    const token = localStorage.getItem('tce_token');

    Promise.allSettled([
      eventsApi<EventItem[]>('/mine'),
      eventsApi<{ club: string; email: string }>('/my-club'),
      leaderboardApi<LeaderboardRecord[]>('/mine'),
      token
        ? fetch(API_BASE_URL + '/users/me', { headers: { Authorization: 'Bearer ' + token } }).then(r => (r.ok ? r.json() : null))
        : Promise.resolve(null),
      fetch(API_BASE_URL + '/clubs').then(r => (r.ok ? r.json() : []))
    ]).then(([eventsResult, clubResult, lbResult, meResult, clubsResult]) => {
      if (!active) return;

      if (eventsResult.status === 'fulfilled') {
        const items = eventsResult.value;
        setEvents(items);
        const created = items.find(item => item._id === location.state?.createdId);
        if (created) setTab(created.eventDateKey < todayIST() ? 'Past' : 'Upcoming');
      } else {
        toast.error(eventsResult.reason?.message || 'Could not load events');
      }

      if (lbResult.status === 'fulfilled') {
        setLeaderboards(Array.isArray(lbResult.value) ? lbResult.value : []);
      }

      const resolvedClub = clubResult.status === 'fulfilled' ? clubResult.value.club : '';
      if (clubResult.status === 'fulfilled') {
        setOrganizerClub(resolvedClub);
        setClubError('');
      } else {
        setOrganizerClub('');
        setClubError(
          clubResult.reason?.message ||
          'Your account email is not authorized to organize events for an approved club.'
        );
      }

      if (meResult.status === 'fulfilled' && meResult.value) {
        if (meResult.value.name) setOrganizerName(meResult.value.name);
        if (meResult.value.department) setOrganizerDepartment(meResult.value.department);
      }

      if (resolvedClub && clubsResult.status === 'fulfilled' && Array.isArray(clubsResult.value)) {
        const matched = clubsResult.value.find((c: { name?: string }) =>
          c.name?.trim().toLowerCase() === resolvedClub.trim().toLowerCase()
        );
        setClubInfo(matched || null);
      } else {
        setClubInfo(null);
      }
    }).finally(() => {
      if (active) setLoading(false);
    });

    return () => { active = false; window.clearInterval(clock); };
  }, [location.state]);

  useEffect(() => {
    if (location.state?.section === 'leaderboard' && manageLeaderboardRef.current) {
      manageLeaderboardRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [location.state, loading]);

  async function refreshLeaderboards() {
    setLeaderboardLoading(true);
    try {
      const items = await leaderboardApi<LeaderboardRecord[]>('/mine');
      setLeaderboards(Array.isArray(items) ? items : []);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not refresh leaderboards');
    } finally {
      setLeaderboardLoading(false);
    }
  }

  function handleLeaderboardSaved(record: LeaderboardRecord, mode: 'created' | 'updated') {
    setLeaderboards(prev =>
      mode === 'created'
        ? [record, ...prev]
        : prev.map(item => (item._id === record._id ? record : item))
    );
    setEditingLeaderboard(null);
  }

  function handleEditLeaderboard(record: LeaderboardRecord) {
    setEditingLeaderboard(record);
    manageLeaderboardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function handleQuickPublish(record: LeaderboardRecord) {
    setLeaderboardBusy(true);
    try {
      const updated = await leaderboardApi<LeaderboardRecord>(`/${record._id}`, {
        method: 'PUT',
        body: { status: 'published', eventType: record.eventType, entries: record.entries },
      });
      setLeaderboards(prev => prev.map(item => (item._id === updated._id ? updated : item)));
      toast.success('Leaderboard published successfully');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Complete all 3 positions before publishing');
      handleEditLeaderboard(record);
    } finally {
      setLeaderboardBusy(false);
    }
  }

  async function confirmDeleteLeaderboard() {
    if (!deletingLeaderboard) return;
    setLeaderboardBusy(true);
    try {
      await leaderboardApi(`/${deletingLeaderboard._id}`, { method: 'DELETE' });
      setLeaderboards(prev => prev.filter(item => item._id !== deletingLeaderboard._id));
      if (editingLeaderboard?._id === deletingLeaderboard._id) {
        setEditingLeaderboard(null);
      }
      toast.success('Leaderboard deleted successfully');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not delete leaderboard');
    } finally {
      setLeaderboardBusy(false);
      setDeletingLeaderboard(null);
    }
  }

  useEffect(() => {
    if (!selected) return;
    let active = true;
    const path = '/' + selected.event._id + '/' + selected.view;
    const request = selected.view === 'participants'
      ? eventsApi<Participant[]>(path).then(rows => { if (active) setPeople(rows); })
      : eventsApi<Entry[]>(path).then(rows => { if (active) setEntries(rows); });
    request.then(() => { if (active) setDetailsLoading(false); }).catch(error => {
        if (active) {
          toast.error(error.message);
          setSelected(null);
        }
      });
    return () => { active = false; };
  }, [selected]);

  function resetPosterInput() {
    setPoster(null);
    setPosterError('');
    setPosterStatus('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function openForm(item: EventItem | null) {
    if (!organizerClub) {
      toast.error(clubError || 'Your account is not authorized to organize club events.');
      return;
    }
    setEditing(item);
    setTitle(item?.title || '');
    setDescription(item?.description || '');
    setDate(item?.eventDateKey || '');
    setVenue(item?.venue || '');
    setTime(item?.time === 'TBA' ? '' : item?.time || '');
    const normalizedType = (item?.type || '').toLowerCase();
    setType(normalizedType === 'technical' || normalizedType === 'non-technical' ? normalizedType : '');
    setDepartment(item?.department || organizerDepartment || '');
    setMaxParticipants(String(item?.maxParticipants || 100));
    resetPosterInput();
    setPosterPreview(item?.posterUrl ? resolvePosterUrl(item.posterUrl) : '');
    setShowForm(true);
  }

  function handlePosterChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setPosterError('');
    setPosterStatus('');

    if (!file) {
      setPoster(null);
      setPosterPreview(editing?.posterUrl ? resolvePosterUrl(editing.posterUrl) : '');
      return;
    }

    const mimeType = file.type.toLowerCase();
    const validType = ALLOWED_POSTER_TYPES.has(mimeType) || (!mimeType && ALLOWED_POSTER_EXTENSIONS.test(file.name));
    if (!validType || !ALLOWED_POSTER_EXTENSIONS.test(file.name)) {
      const message = 'Invalid file format. Please upload a JPG, JPEG, or PNG image.';
      setPoster(null);
      setPosterPreview(editing?.posterUrl ? resolvePosterUrl(editing.posterUrl) : '');
      setPosterError(message);
      toast.error(message);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    if (file.size === 0) {
      const message = 'Selected poster file is empty.';
      setPoster(null);
      setPosterPreview(editing?.posterUrl ? resolvePosterUrl(editing.posterUrl) : '');
      setPosterError(message);
      toast.error(message);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    if (file.size > MAX_POSTER_BYTES) {
      const message = 'Poster file exceeds the 5 MB size limit.';
      setPoster(null);
      setPosterPreview(editing?.posterUrl ? resolvePosterUrl(editing.posterUrl) : '');
      setPosterError(message);
      toast.error(message);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    const normalizedMime = mimeType === 'image/png' ? 'image/png' : 'image/jpeg';
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        const message = 'Could not read the selected image file.';
        setPoster(null);
        setPosterError(message);
        toast.error(message);
        return;
      }
      setPoster({
        filename: file.name,
        mimeType: normalizedMime,
        data: result,
        size: file.size,
      });
      setPosterPreview(result);
      setPosterStatus(`Ready to upload: ${file.name} (${formatFileSize(file.size)})`);
    };
    reader.onerror = () => {
      const message = 'Failed to load image preview. Please try another file.';
      setPoster(null);
      setPosterError(message);
      toast.error(message);
    };
    reader.readAsDataURL(file);
  }

  function clearSelectedPoster() {
    resetPosterInput();
    setPosterPreview(editing?.posterUrl ? resolvePosterUrl(editing.posterUrl) : '');
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!organizerClub) {
      toast.error(clubError || 'Your account is not authorized to organize club events.');
      return;
    }
    if (type !== 'technical' && type !== 'non-technical') {
      toast.error('Please select an Event Type (Technical or Non-Technical).');
      return;
    }
    if (!editing && !poster) {
      const message = 'Please upload an event poster (JPG, JPEG, or PNG).';
      setPosterError(message);
      toast.error(message);
      return;
    }

    setLoading(true);
    try {
      const formEntries = Object.fromEntries(
        Array.from(new FormData(event.currentTarget).entries()).filter(
          ([key, value]) => key !== 'poster' && typeof value === 'string'
        )
      );

      const payload: Record<string, unknown> = {
        ...formEntries,
        title,
        date,
        venue,
        description,
        time: time || 'TBA',
        department,
        type,
        maxParticipants: Number(maxParticipants) || 100,
      };
      if (poster) {
        payload.poster = {
          filename: poster.filename,
          mimeType: poster.mimeType,
          data: poster.data,
        };
      }

      const saved = await eventsApi<EventItem>(editing ? '/' + editing._id : '', editing ? 'PUT' : 'POST', payload);
      setEvents(items => editing ? items.map(item => item._id === saved._id ? { ...item, ...saved } : item) : [saved, ...items]);
      setHighlight(saved._id);
      setTab(saved.eventDateKey < todayIST() ? 'Past' : 'Upcoming');
      setShowForm(false);
      resetPosterInput();
      setPosterPreview('');
      toast.success(
        editing
          ? (poster ? 'Event and poster updated successfully' : 'Event updated successfully')
          : 'Event created and poster uploaded successfully'
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not save event';
      if (/poster|image|jpg|png|size/i.test(message)) setPosterError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }

  async function cancel(item: EventItem) {
    if (!window.confirm('Cancel ' + item.title + '? Registered students will see it as cancelled.')) return;
    setLoading(true);
    try {
      await eventsApi('/' + item._id, 'DELETE');
      setEvents(items => items.map(row => row._id === item._id ? { ...row, status: 'cancelled' } : row));
      setHighlight(item._id);
      setTab('Cancelled');
      toast.success('Event cancelled');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not cancel event');
    } finally {
      setLoading(false);
    }
  }

  const eligibleLeaderboardEvents = useMemo(
    () => events.filter(item => item.status === 'published' && item.eventDateKey < today),
    [events, today]
  );
  const existingLeaderboardEventIds = useMemo(
    () => new Set(leaderboards.map(lb => lb.event?._id).filter((id): id is string => Boolean(id))),
    [leaderboards]
  );

  const group = (item: EventItem) => item.status === 'cancelled' ? 'Cancelled' :
    item.eventDateKey < today ? 'Past' : 'Upcoming';
  const stats = {
    activeEvents: events.filter(item => group(item) === 'Upcoming').length,
    pastEvents: events.filter(item => group(item) === 'Past').length,
  };
  const visible = events.filter(item => group(item) === tab);

  return (
    <AppShell
      breadcrumb={["Organizer", "Dashboard"]}
      hero={
        <div className="rounded-2xl border border-border bg-white p-6 shadow-sm flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4 min-w-0">
            <div className="h-12 w-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              {organizerClub ? <Building2 className="h-6 w-6" /> : <BarChart3 className="h-6 w-6" />}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-bold text-foreground">
                  {organizerClub ? `${organizerClub} Dashboard` : 'Event Organizer Dashboard'}
                </h1>
                {organizerClub && (
                  <Badge className="bg-primary/10 text-primary border border-primary/20 hover:bg-primary/15">
                    {organizerClub}
                  </Badge>
                )}
              </div>
              <p className="text-sm text-muted-foreground mt-1">
                Welcome back, {organizerName || userEmail}
                {organizerClub
                  ? ` — publish events for ${organizerClub}, upload posters, track event history, and view participants.`
                  : ' — manage your club events, upload posters, and view participant rosters.'}
              </p>
              {clubInfo?.description && (
                <p className="text-xs text-muted-foreground mt-1">
                  {clubInfo.description}
                  {clubInfo.portalUrl && (
                    <>
                      {' '}&middot;{' '}
                      <a href={clubInfo.portalUrl} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                        Club Portal
                      </a>
                    </>
                  )}
                </p>
              )}
            </div>
          </div>
          <Button disabled={loading || !organizerClub} onClick={() => openForm(null)} className="shrink-0">
            <Plus className="mr-2 h-4 w-4" />Create New Event
          </Button>
        </div>
      }
    >
        {/* Dashboard Content */}
        <div className="space-y-6">
          {/* Loading State */}
          {loading && (
            <div className="text-center py-4">
              <p className="text-muted-foreground">Loading...</p>
            </div>
          )}

          {/* Unauthorized Club Notice */}
          {!loading && clubError && (
            <Card className="p-4 border-destructive/40 bg-destructive/5 text-destructive flex items-start gap-3">
              <ShieldAlert className="h-5 w-5 shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-semibold">Club authorization required</p>
                <p className="text-destructive/90 mt-0.5">{clubError}</p>
              </div>
            </Card>
          )}

          {/* Quick Stats */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="p-6 bg-white rounded-2xl shadow-sm border-border hover:shadow-md transition-shadow">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center">
                  <Calendar className="h-6 w-6 text-primary" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{stats.activeEvents}</p>
                  <p className="text-sm text-muted-foreground">Active Events</p>
                </div>
              </div>
            </Card>

            <Card className="p-6 bg-white rounded-2xl shadow-sm border-border hover:shadow-md transition-shadow">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center">
                  <Calendar className="h-6 w-6 text-primary" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{stats.pastEvents}</p>
                  <p className="text-sm text-muted-foreground">Past Events</p>
                </div>
              </div>
            </Card>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold">Event history</h2>
          </div>
          <div className="flex gap-1 border-b" aria-label="Filter event history">
            {tabs.map(label => (
              <button key={label} aria-pressed={label === tab} onClick={() => setTab(label)}
                className="border-b-2 border-transparent px-3 py-2 text-sm font-medium text-muted-foreground aria-pressed:border-primary aria-pressed:text-primary">
                {label} ({events.filter(item => group(item) === label).length})
              </button>
            ))}
          </div>
          {!loading && !visible.length && <Card className="p-8 text-center text-muted-foreground">No {tab.toLowerCase()} events</Card>}
          {visible.map(item => (
            <Card key={item._id} data-highlighted={item._id === highlight}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 data-[highlighted=true]:bg-primary/5 data-[highlighted=true]:ring-2 data-[highlighted=true]:ring-primary">
              <div className="flex items-start gap-4 min-w-0 flex-1">
                {item.posterUrl && (
                  <img
                    src={resolvePosterUrl(item.posterUrl)}
                    alt={`${item.title} poster`}
                    className="h-20 w-20 sm:h-24 sm:w-24 rounded-lg object-cover border border-border shrink-0 bg-muted"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <Badge variant="outline" className="text-xs font-semibold">
                      {formatEventType(item.type)}
                    </Badge>
                    {item.club && (
                      <Badge variant="secondary" className="text-xs font-medium">
                        {item.club}
                      </Badge>
                    )}
                  </div>
                  <h3 className="break-words text-lg font-semibold">{item.title}</h3>
                  <p className="text-sm text-muted-foreground">{item.eventDateKey} &middot; {item.time} &middot; {item.venue}</p>
                  <p className="mt-2 text-sm">{item.participantCount} / {item.maxParticipants} registered &middot; {item.teamCount ?? 0} teams</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => { setDetailsLoading(true); setSelected({ event: item, view: 'participants' }); }}>
                  <Users className="mr-2 h-4 w-4" />View registrations
                </Button>
                <Button variant="outline" onClick={() => { setDetailsLoading(true); setSelected({ event: item, view: 'history' }); }}>
                  <History className="mr-2 h-4 w-4" />Timeline
                </Button>
                {item.status !== 'cancelled' && <>
                  <Button variant="outline" disabled={loading || !organizerClub} onClick={() => openForm(item)}>
                    <Edit className="mr-2 h-4 w-4" />Edit
                  </Button>
                  <Button variant="outline" className="text-destructive" disabled={loading} onClick={() => cancel(item)}>
                    <Ban className="mr-2 h-4 w-4" />Cancel event
                  </Button>
                </>}
              </div>
            </Card>
          ))}

          {/* Section A: Manage Leaderboard */}
          <section ref={manageLeaderboardRef} id="manage-leaderboard" className="pt-6 border-t border-border space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="h-10 w-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <Trophy className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-foreground">Manage Leaderboard</h2>
                  <p className="text-sm text-muted-foreground">
                    Enter, draft, publish, edit, or delete winners for your completed events.
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={refreshLeaderboards}
                disabled={leaderboardLoading}
              >
                {leaderboardLoading ? 'Refreshing...' : 'Refresh'}
              </Button>
            </div>

            <LeaderboardEditor
              eligibleEvents={eligibleLeaderboardEvents}
              existingEventIds={existingLeaderboardEventIds}
              editingRecord={editingLeaderboard}
              onSaved={handleLeaderboardSaved}
              onCancel={editingLeaderboard ? () => setEditingLeaderboard(null) : undefined}
            />

            {/* Organizer's Draft Leaderboards */}
            {leaderboards.some(lb => lb.status === 'draft') && (
              <div className="space-y-4">
                <h3 className="text-base font-semibold text-foreground flex items-center gap-2">
                  Draft Leaderboards
                  <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-200">
                    {leaderboards.filter(lb => lb.status === 'draft').length}
                  </Badge>
                </h3>
                <div className="space-y-4">
                  {leaderboards
                    .filter(lb => lb.status === 'draft')
                    .map(lb => (
                      <LeaderboardCard
                        key={lb._id}
                        leaderboard={lb}
                        showStatus
                        onEdit={handleEditLeaderboard}
                        onPublish={handleQuickPublish}
                        onDelete={setDeletingLeaderboard}
                        busy={leaderboardBusy}
                      />
                    ))}
                </div>
              </div>
            )}
          </section>

          {/* Section B: Previous Event Winners (Published) */}
          <section id="previous-event-winners" className="pt-6 border-t border-border space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-foreground">Previous Event Winners</h2>
                <p className="text-sm text-muted-foreground">
                  Published results from completed events managed by you.
                </p>
              </div>
              <Badge className="bg-primary/10 text-primary border border-primary/20 hover:bg-primary/15">
                {leaderboards.filter(lb => lb.status === 'published').length} Published
              </Badge>
            </div>

            {leaderboards.filter(lb => lb.status === 'published').length === 0 ? (
              <Card className="p-8 text-center bg-white border-border rounded-2xl space-y-2">
                <Trophy className="h-8 w-8 text-primary/40 mx-auto" />
                <p className="text-sm font-medium text-foreground">No published event winners yet</p>
                <p className="text-xs text-muted-foreground">
                  Use the Manage Leaderboard section above to enter and publish results for completed events.
                </p>
              </Card>
            ) : (
              <div className="space-y-5">
                {leaderboards
                  .filter(lb => lb.status === 'published')
                  .map(lb => (
                    <LeaderboardCard
                      key={lb._id}
                      leaderboard={lb}
                      showStatus
                      onEdit={handleEditLeaderboard}
                      onDelete={setDeletingLeaderboard}
                      busy={leaderboardBusy}
                    />
                  ))}
              </div>
            )}
          </section>
        </div>

      <AlertDialog
        open={Boolean(deletingLeaderboard)}
        onOpenChange={(open) => { if (!open && !leaderboardBusy) setDeletingLeaderboard(null); }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete leaderboard results?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove the leaderboard for{' '}
              <strong>{deletingLeaderboard?.event?.title || 'this event'}</strong>. The event itself will not be deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={leaderboardBusy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void confirmDeleteLeaderboard()}
              disabled={leaderboardBusy}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {leaderboardBusy ? 'Deleting...' : 'Delete Results'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Dialog open={showForm} onOpenChange={open => { if (!loading) setShowForm(open); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit event' : 'Create New Event'}</DialogTitle>
            <DialogDescription>Dates and times are in India Standard Time.</DialogDescription>
          </DialogHeader>
          <form onSubmit={save} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="eventClub">Authorized Club</Label>
              <Input
                id="eventClub"
                value={organizerClub}
                readOnly
                disabled
                className="bg-muted font-medium text-foreground cursor-not-allowed"
              />
              <p className="text-xs text-muted-foreground">
                Automatically assigned from your organizer email ({userEmail}).
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="eventTitle">Event Title</Label>
              <Input
                id="eventTitle"
                placeholder="Enter event title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="eventDate">Event Date</Label>
                <Input
                  id="eventDate"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="eventTime">Event Time</Label>
                <Input
                  id="eventTime"
                  type="time"
                  placeholder="e.g., 10:00 AM"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="eventVenue">Venue</Label>
              <Input
                id="eventVenue"
                placeholder="Enter venue location"
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="eventDepartment">Department</Label>
                <Input
                  id="eventDepartment"
                  placeholder="e.g., Computer Science"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="eventType">Event Type *</Label>
                <select
                  id="eventType"
                  name="type"
                  value={type}
                  onChange={(e) => setType(e.target.value)}
                  required
                  className="w-full h-10 border border-border rounded-md px-3 bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                >
                  <option value="" disabled>Select event type</option>
                  <option value="technical">Technical</option>
                  <option value="non-technical">Non-Technical</option>
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="maxParticipants">Maximum Participants</Label>
              <Input
                id="maxParticipants"
                type="number"
                min="1"
                placeholder="e.g., 100"
                value={maxParticipants}
                onChange={(e) => setMaxParticipants(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="eventPoster">
                Event Poster {editing ? '(Optional — upload to replace)' : '*'}
              </Label>
              <div className="rounded-lg border border-dashed border-border p-4 space-y-3 bg-muted/20">
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <Input
                    ref={fileInputRef}
                    id="eventPoster"
                    name="poster"
                    type="file"
                    accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                    onChange={handlePosterChange}
                    required={!editing}
                    className="cursor-pointer bg-background"
                  />
                  {poster && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={clearSelectedPoster}
                      className="shrink-0"
                    >
                      <X className="h-4 w-4 mr-1" />Remove
                    </Button>
                  )}
                </div>
                <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                  <Upload className="h-3.5 w-3.5" />
                  Supported formats: JPG, JPEG, PNG. Max file size: 5 MB.
                </p>
                {posterError && (
                  <p className="text-xs font-medium text-destructive" role="alert">
                    {posterError}
                  </p>
                )}
                {posterStatus && !posterError && (
                  <p className="text-xs font-medium text-emerald-700">
                    {posterStatus}
                  </p>
                )}
                {posterPreview && (
                  <div className="pt-1">
                    <p className="text-xs font-medium text-muted-foreground mb-1.5">
                      {poster ? 'Poster preview' : 'Current poster'}
                    </p>
                    <img
                      src={posterPreview}
                      alt="Event poster preview"
                      className="max-h-56 w-full rounded-md border border-border object-contain bg-background"
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="eventDescription">Description</Label>
              <Textarea
                id="eventDescription"
                placeholder="Enter event description"
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                required
              />
            </div>

            <ParticipationFields initial={editing} />
            <Button type="submit" disabled={loading || !organizerClub} className="w-full sm:w-auto">
              {loading ? 'Saving...' : editing ? 'Save changes' : 'Create Event'}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog open={!!selected} onOpenChange={open => { if (!open) setSelected(null); }}>
        <DialogContent className="max-h-[85vh] w-[94vw] sm:max-w-2xl overflow-y-auto [overflow-wrap:anywhere]">
          <DialogHeader>
            <DialogTitle>{selected?.event.title}</DialogTitle>
            <DialogDescription>{selected?.view === 'history' ? 'Event timeline' :
              selected?.event.status === 'cancelled' ? 'Students registered at cancellation' : 'Registered students'}</DialogDescription>
          </DialogHeader>
          {detailsLoading ? <p>Loading…</p> : selected?.view === 'history' ? <>
            <h3 className="font-semibold">Timeline</h3>
            {!entries.length && <p>No changes recorded yet.</p>}
            <ol className="space-y-4 border-l-2 pl-4">
              {entries.map(entry => (
                <li key={entry._id} className="break-words text-sm">
                  <strong className="capitalize">{entry.action}</strong> &middot; {entry.actor?.name || 'Former user'}
                  <p className="text-xs text-muted-foreground">{new Date(entry.timestamp).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST</p>
                  {entry.action !== 'created' && Object.entries(entry.changes).map(([key, change]) => (
                    <p key={key}>{key}: {String(change.old ?? '—')} &rarr; {String(change.new ?? '—')}</p>
                  ))}
                </li>
              ))}
            </ol>
          </> : <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold">Participants ({people.length})</h3>
              {!!people.length && <Button variant="outline" onClick={() => exportRoster(people)}>Export to CSV</Button>}
            </div>
            {!people.length && <p>No participants yet.</p>}
            {people.map(({ student, team }) => (
              <Card key={student._id} className="p-4 text-sm space-y-3">
                <div>
                  <h4 className="font-semibold text-base">{student.name}</h4>
                  <a className="text-primary hover:underline" href={`mailto:${student.email}`}>{student.email}</a>
                </div>
                <dl className="grid gap-3 sm:grid-cols-3">
                  <div><dt className="text-muted-foreground">Register number</dt><dd>{student.registerNumber || '—'}</dd></div>
                  <div><dt className="text-muted-foreground">Department</dt><dd>{student.department || '—'}</dd></div>
                  <div><dt className="text-muted-foreground">Year</dt><dd>{student.year || '—'}</dd></div>
                </dl>
                {team && <p className="border-t pt-2">Team: {team.name} &middot; <strong>{team.status}</strong></p>}
              </Card>
            ))}
          </>}
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
