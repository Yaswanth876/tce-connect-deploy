import API_BASE_URL from '@/config/api';

export interface Membership {
  team: { _id: string; name: string; leader: string; memberCount: number; status: string };
  members: { _id: string; name: string }[];
  invites?: { _id: string; email: string; status: string; deliveryStatus: string; canResend: boolean }[];
}

export async function teamRequest<T>(path: string, method = 'GET', body?: object): Promise<T> {
  const response = await fetch(API_BASE_URL + path, {
    method, headers: { Authorization: 'Bearer ' + localStorage.getItem('tce_token'), 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Could not complete the request');
  return result;
}
