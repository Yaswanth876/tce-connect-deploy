import API_BASE_URL from '@/config/api';

export const ACADEMIC_YEARS = [
  '1st Year',
  '2nd Year',
  '3rd Year',
  '4th Year',
  'PG 1st Year',
  'PG 2nd Year',
] as const;

export type AcademicYear = (typeof ACADEMIC_YEARS)[number];
export type LeaderboardEventType = 'individual' | 'team';
export type LeaderboardStatus = 'draft' | 'published';

export interface TeamWinnerMember {
  name: string;
  registerNumber: string;
  academicYear: string;
}

export interface LeaderboardEntry {
  position: 1 | 2 | 3;
  studentName?: string;
  registerNumber?: string;
  academicYear?: string;
  teamName?: string;
  members?: TeamWinnerMember[];
}

export interface LeaderboardEventSummary {
  _id: string;
  title: string;
  eventDateKey: string;
  date?: string;
  club?: string;
  type?: string;
  venue?: string;
  time?: string;
  posterUrl?: string;
  participationType?: 'solo' | 'team';
  status?: 'published' | 'cancelled';
}

export interface LeaderboardOrganizerSummary {
  _id: string;
  name: string;
  clubName?: string;
  email?: string;
}

export interface LeaderboardRecord {
  _id: string;
  event: LeaderboardEventSummary | null;
  organizer: LeaderboardOrganizerSummary | null;
  eventType: LeaderboardEventType;
  status: LeaderboardStatus;
  publishedAt?: string | null;
  entries: LeaderboardEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface EligibleEventOption {
  _id: string;
  title: string;
  eventDateKey: string;
  status: 'published' | 'cancelled';
  participationType: 'solo' | 'team';
  club?: string;
  venue?: string;
}

export function getActiveAuth(): { token: string | null; role: 'student' | 'organizer' | 'admin' | null } {
  const adminToken = localStorage.getItem('admin_token');
  const userToken = localStorage.getItem('tce_token');
  const userRole = localStorage.getItem('tce_user_role') as 'student' | 'organizer' | null;

  if (userToken && (userRole === 'student' || userRole === 'organizer')) {
    return { token: userToken, role: userRole };
  }
  if (adminToken) {
    return { token: adminToken, role: 'admin' };
  }
  return { token: null, role: null };
}

export async function leaderboardApi<T>(
  path: string,
  options: { method?: string; body?: unknown; tokenOverride?: string } = {}
): Promise<T> {
  const token = options.tokenOverride || getActiveAuth().token;
  if (!token) {
    throw new Error('Authentication required');
  }

  const response = await fetch(`${API_BASE_URL}/leaderboards${path}`, {
    method: options.method || 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || 'Request failed');
  }
  return data as T;
}

export function formatPositionLabel(position: number): string {
  if (position === 1) return '1st Place';
  if (position === 2) return '2nd Place';
  return '3rd Place';
}

export function createEmptyEntries(eventType: LeaderboardEventType): LeaderboardEntry[] {
  if (eventType === 'team') {
    return ([1, 2, 3] as const).map((position) => ({
      position,
      teamName: '',
      members: [{ name: '', registerNumber: '', academicYear: '' }],
    }));
  }
  return ([1, 2, 3] as const).map((position) => ({
    position,
    studentName: '',
    registerNumber: '',
    academicYear: '',
  }));
}

export function todayIST(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}
