import ParticipationFields from '@/components/ParticipationFields';
import { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { Navbar } from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Calendar, Users, Plus, Edit, Ban, BarChart3, History, Building2 } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import API_BASE_URL from "@/config/api";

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
  student: { _id: string; name: string; email: string; role: string };
}

const tabs = ['Upcoming', 'Past', 'Cancelled'] as const;
const todayIST = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

async function eventsApi<T>(path: string, method = 'GET', body?: object): Promise<T> {
  const response = await fetch(API_BASE_URL + '/events' + path, {
    method,
    headers: {
      Authorization: 'Bearer ' + localStorage.getItem('tce_token'),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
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
  const rows = participants.map(({ student }) => [student.name, student.email, student.role].map(quote).join(','));
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([['Name,Email,Role', ...rows].join('\r\n')], { type: 'text/csv' }));
  link.download = 'participants.csv';
  link.click();
  URL.revokeObjectURL(link.href);
}

export default function OrganizerDashboard() {
  const userEmail = localStorage.getItem('tce_user_email');
  const location = useLocation();
  const [clubName, setClubName] = useState(() => localStorage.getItem('tce_user_club') || '');
  const [organizerName, setOrganizerName] = useState('');
  const [organizerDepartment, setOrganizerDepartment] = useState('');
  const [clubInfo, setClubInfo] = useState<{ name: string; description?: string; members?: number; portalUrl?: string } | null>(null);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [today, setToday] = useState(todayIST);
  const [tab, setTab] = useState<typeof tabs[number]>('Upcoming');
  const [highlight, setHighlight] = useState<string>(location.state?.createdId || '');
  const [editing, setEditing] = useState<EventItem | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [selected, setSelected] = useState<EventItem | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [people, setPeople] = useState<Participant[]>([]);
  const [detailsLoading, setDetailsLoading] = useState(false);
  // Form states
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [venue, setVenue] = useState("");
  const [department, setDepartment] = useState("");
  const [type, setType] = useState("technical");
  const [club, setClub] = useState("");
  const [maxParticipants, setMaxParticipants] = useState("100");


  useEffect(() => {
    let active = true;
    const clock = window.setInterval(() => setToday(todayIST()), 30000);
    const token = localStorage.getItem('tce_token');
    if (token) {
      Promise.all([
        fetch(API_BASE_URL + '/users/me', { headers: { Authorization: 'Bearer ' + token } }).then(r => (r.ok ? r.json() : null)),
        fetch(API_BASE_URL + '/clubs').then(r => (r.ok ? r.json() : []))
      ])
        .then(([me, clubList]) => {
          if (!active || !me) return;
          const resolvedClub = me.clubName || '';
          setClubName(resolvedClub);
          localStorage.setItem('tce_user_club', resolvedClub);
          if (me.name) setOrganizerName(me.name);
          if (me.department) setOrganizerDepartment(me.department);
          if (resolvedClub && Array.isArray(clubList)) {
            const matched = clubList.find((c: { name?: string }) =>
              c.name?.trim().toLowerCase() === resolvedClub.trim().toLowerCase()
            );
            setClubInfo(matched || null);
          }
        })
        .catch(() => {});
    }
    eventsApi<EventItem[]>('/mine').then(items => {
      if (!active) return;
      setEvents(items);
      const created = items.find(item => item._id === location.state?.createdId);
      if (created) setTab(created.eventDateKey < todayIST() ? 'Past' : 'Upcoming');
    }).catch(error => toast.error(error.message)).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; window.clearInterval(clock); };
  }, [location.state]);

  useEffect(() => {
    if (!selected) return;
    let active = true;
    const path = '/' + selected._id;
    Promise.all([eventsApi<Entry[]>(path + '/history'), eventsApi<Participant[]>(path + '/participants')])
      .then(([history, roster]) => {
        if (!active) return;
        setEntries(history);
        setPeople(roster);
        setDetailsLoading(false);
      }).catch(error => {
        if (active) {
          toast.error(error.message);
          setSelected(null);
        }
      });
    return () => { active = false; };
  }, [selected]);

  function openForm(item: EventItem | null) {
    setEditing(item);
    setTitle(item?.title || '');
    setDescription(item?.description || '');
    setDate(item?.eventDateKey || '');
    setVenue(item?.venue || '');
    setTime(item?.time === 'TBA' ? '' : item?.time || '');
    setClub(item?.club || clubName || '');
    setType(item?.type || 'technical');
    setDepartment(item?.department || organizerDepartment || '');
    setMaxParticipants(String(item?.maxParticipants || 100));
    setShowForm(true);
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    try {
      const saved = await eventsApi<EventItem>(editing ? '/' + editing._id : '', editing ? 'PUT' : 'POST', {
        title, date, venue, description, time: time || 'TBA', club, department, type,
        ...Object.fromEntries(new FormData(event.currentTarget)),
        maxParticipants: Number(maxParticipants) || 100
      });
      setEvents(items => editing ? items.map(item => item._id === saved._id ? { ...item, ...saved } : item) : [saved, ...items]);
      setHighlight(saved._id);
      setTab(saved.eventDateKey < todayIST() ? 'Past' : 'Upcoming');
      setShowForm(false);
      toast.success(editing ? 'Event updated' : 'Event created');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save event');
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

  const group = (item: EventItem) => item.status === 'cancelled' ? 'Cancelled' :
    item.eventDateKey < today ? 'Past' : 'Upcoming';
  const stats = {
    activeEvents: events.filter(item => group(item) === 'Upcoming').length,
    pastEvents: events.filter(item => group(item) === 'Past').length,
    totalRegistrations: events.reduce((sum, item) => sum + item.participantCount, 0)
  };
  const visible = events.filter(item => group(item) === tab);

  return (
    <div className="flex flex-col min-h-screen bg-background">
      <Navbar />
      <div className="flex-1">
        {/* Header */}
        <header className="bg-white border-b border-border p-4 lg:p-6 animate-fade-in shadow-md">
          <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
                  {clubName ? <Building2 className="h-6 w-6 text-primary" /> : <BarChart3 className="h-6 w-6 text-primary" />}
                  {clubName ? `${clubName} — Organizer Dashboard` : 'Event Organizer Dashboard'}
                </h1>
                {clubName && (
                  <Badge className="bg-primary/10 text-primary border border-primary/20 hover:bg-primary/15">
                    {clubName}
                  </Badge>
                )}
              </div>
              <p className="text-sm text-muted-foreground mt-1">
                Welcome back, {organizerName || userEmail}
                {clubName ? ` • Managing events for ${clubName}` : ''}
              </p>
              {clubInfo?.description && (
                <p className="text-xs text-muted-foreground mt-1">
                  {clubInfo.description}
                  {clubInfo.portalUrl && (
                    <>
                      {' '}·{' '}
                      <a href={clubInfo.portalUrl} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                        Club Portal
                      </a>
                    </>
                  )}
                </p>
              )}
            </div>
          </div>
        </header>

        {/* Dashboard Content */}
        <div className="max-w-6xl mx-auto px-4 lg:px-6 py-6 space-y-6">
          {/* Loading State */}
          {loading && (
            <div className="text-center py-4">
              <p className="text-muted-foreground">Loading...</p>
            </div>
          )}

          {/* Quick Stats */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card className="p-6 hover:shadow-lg transition-shadow">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
                  <Calendar className="h-6 w-6 text-primary" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{stats.activeEvents}</p>
                  <p className="text-sm text-muted-foreground">Active Events</p>
                </div>
              </div>
            </Card>

            <Card className="p-6 hover:shadow-lg transition-shadow">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
                  <Users className="h-6 w-6 text-primary" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{stats.totalRegistrations}</p>
                  <p className="text-sm text-muted-foreground">Total Registrations</p>
                </div>
              </div>
            </Card>

            <Card className="p-6 hover:shadow-lg transition-shadow">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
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
            <Button disabled={loading} onClick={() => openForm(null)}><Plus className="mr-2 h-4 w-4" />Create New Event</Button>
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
              className="flex flex-wrap items-center justify-between gap-4 p-5 data-[highlighted=true]:bg-primary/5 data-[highlighted=true]:ring-2 data-[highlighted=true]:ring-primary">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="break-words text-lg font-semibold">{item.title}</h3>
                  {item.club && (
                    <Badge variant="secondary" className="text-xs">
                      {item.club}
                    </Badge>
                  )}
                </div>
                <p className="text-sm text-muted-foreground">{item.eventDateKey} ? {item.time} ? {item.venue}</p>
                <p className="mt-2 text-sm">{item.participantCount} / {item.maxParticipants} registered ? {item.teamCount ?? 0} teams</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => { setDetailsLoading(true); setSelected(item); }}>
                  <History className="mr-2 h-4 w-4" />Timeline &amp; participants
                </Button>
                {item.status !== 'cancelled' && <>
                  <Button variant="outline" disabled={loading} onClick={() => openForm(item)}><Edit className="mr-2 h-4 w-4" />Edit</Button>
                  <Button variant="outline" className="text-destructive" disabled={loading} onClick={() => cancel(item)}>
                    <Ban className="mr-2 h-4 w-4" />Cancel event
                  </Button>
                </>}
              </div>
            </Card>
          ))}
        </div>
      </div>
      <Dialog open={showForm} onOpenChange={open => { if (!loading) setShowForm(open); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit event' : 'Create New Event'}</DialogTitle>
            <DialogDescription>Dates and times are in India Standard Time.</DialogDescription>
          </DialogHeader>
          <form onSubmit={save} className="space-y-4">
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

            <div className="space-y-2">
              <Label htmlFor="eventDepartment">Department</Label>
              <Input
                id="eventDepartment"
                placeholder="e.g., Computer Science, Cultural Committee"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="eventType">Event Type</Label>
              <select
                id="eventType"
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="w-full h-10 border border-border rounded-md px-3 bg-background"
              >
                <option value="technical">Technical</option>
                <option value="cultural">Cultural</option>
                <option value="sports">Sports</option>
              </select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="eventClub">Club/Organization</Label>
              <Input
                id="eventClub"
                placeholder="e.g., Coding Club, Dance Club"
                value={club}
                onChange={(e) => setClub(e.target.value)}
              />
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
            <Button type="submit" disabled={loading}>{editing ? 'Save changes' : 'Create Event'}</Button>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog open={!!selected} onOpenChange={open => { if (!open) setSelected(null); }}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{selected?.title}</DialogTitle>
            <DialogDescription>Event timeline and participants</DialogDescription>
          </DialogHeader>
          {detailsLoading ? <p>Loading history...</p> : <>
            <h3 className="font-semibold">Timeline</h3>
            {!entries.length && <p>No changes recorded yet.</p>}
            <ol className="space-y-4 border-l-2 pl-4">
              {entries.map(entry => (
                <li key={entry._id} className="break-words text-sm">
                  <strong className="capitalize">{entry.action}</strong> ? {entry.actor?.name || 'Former user'}
                  <p className="text-xs text-muted-foreground">{new Date(entry.timestamp).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST</p>
                  {entry.action !== 'created' && Object.entries(entry.changes).map(([key, change]) => (
                    <p key={key}>{key}: {String(change.old ?? '?')} ? {String(change.new ?? '?')}</p>
                  ))}
                </li>
              ))}
            </ol>
            <h3 className="font-semibold">Participants ({people.length})</h3>
            {!people.length && <p>No participants yet.</p>}
            {people.map(({ student, team }) => (
              <div key={student._id} className="break-words text-sm">
                <p>{student.name} &middot; {student.email}</p>
                {team && <p className="mt-1 text-muted-foreground">{team.name} &middot; <strong>{team.status}</strong></p>}
              </div>
            ))}
            {!!people.length && <Button variant="outline" onClick={() => exportRoster(people)}>Export to CSV</Button>}
          </>}
        </DialogContent>
      </Dialog>
    </div>
  );
}
