import React, { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import api from '../services/api';
import type { Event } from '../types';
import Input from './ui/Input';
import Button from './ui/Button';
import { Colors } from '../theme/colors';

interface Membership {
  team: { _id: string; name: string; leader: string; status: string; memberCount: number };
  members: { _id: string; name: string }[];
  invites?: { _id: string; email: string; status: string; deliveryStatus: string; canResend: boolean }[];
}

export default function TeamPanel({ event, userId }: { event: Event; userId: string }) {
  const cache = useQueryClient();
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const path = '/events/' + event._id + '/teams';
  const key = ['team', event._id, userId];
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: key, enabled: !!event.isRegistered, staleTime: 0, gcTime: 0,
    queryFn: async () => (await api.get<Membership>(path + '/me')).data
  });
  const team = event.isRegistered ? data?.team : undefined;
  const leader = team?.leader === userId;
  const teamPath = '/teams/' + team?._id;
  const full = event.participantCount >= event.maxParticipants;

  async function change(url: string, method = 'POST', body?: object, membershipChanged = false) {
    setBusy(true);
    try {
      const result = await api.request({ url, method, data: body });
      setValue('');
      if (result.data.failedEmails) Alert.alert('Team disbanded', 'Some members could not be emailed.');
      if (membershipChanged) {
        cache.removeQueries({ queryKey: key });
        await cache.invalidateQueries({ queryKey: ['event', event._id] });
        cache.invalidateQueries({ queryKey: ['myEvents'] });
        cache.invalidateQueries({ queryKey: ['events'] });
      } else await refetch();
    } catch (error) {
      Alert.alert('Team update failed', isAxiosError(error) ? error.response?.data?.error || error.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  }

  if (event.isRegistered && isError) return <Button title="Retry loading team" onPress={() => refetch()} />;
  if (event.isRegistered && (isLoading || !team)) return <Text>Loading team...</Text>;
  return (
    <View style={{ gap: 12, marginVertical: 20 }}>
      <Text style={{ fontSize: 18, color: Colors.primary, fontWeight: 'bold' }}>{team?.name || 'Create a team'}</Text>
      <Text>{event.minTeamSize} to {event.maxTeamSize} members per team</Text>
      {team && <>
        <Text>{team.status} - {team.memberCount} members</Text>
        {data?.members.map(person => <Text key={person._id}>{person.name}{person._id === team.leader ? ' (Leader)' : ''}</Text>)}
        <Button size="sm" variant="ghost" title="Refresh team" onPress={() => refetch()} />
      </>}
      {full && <Text>Event full</Text>}
      {!full && (!team || (leader && team.memberCount < (event.maxTeamSize ?? 0))) && <>
        <Input label={team ? 'Student email' : 'Team name'} value={value} onChangeText={setValue}
          autoCapitalize={team ? 'none' : 'words'} keyboardType={team ? 'email-address' : 'default'} />
        <Button title={team ? 'Send invitation' : 'Create team'} disabled={busy || !value.trim()}
          onPress={() => team ? change(teamPath + '/invites', 'POST', { email: value.trim() })
            : change(path, 'POST', { name: value.trim() }, true)} />
      </>}
      {leader && data?.invites?.map(item => (
        <View key={item._id} style={{ gap: 6 }}>
          <Text>{item.email}</Text>
          <Text>{item.status}{item.status === 'pending' ? ' (' + item.deliveryStatus + ')' : ''}</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {item.canResend && <Button title="Resend" variant="outline" size="sm" disabled={busy}
              onPress={() => change('/invites/' + item._id + '/resend')} />}
            {item.status === 'pending' && <Button title="Revoke" variant="ghost" size="sm" disabled={busy}
              onPress={() => change('/invites/' + item._id, 'DELETE')} />}
          </View>
        </View>
      ))}
      {team && <Button variant="outline" disabled={busy} title={leader ? 'Disband team' : 'Leave team'}
        onPress={() => Alert.alert(leader ? 'Disband team?' : 'Leave team?',
          leader ? 'All seats and invitations will be released.' : 'Your seat will be released.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Confirm', style: 'destructive', onPress: () => change(teamPath + (leader ? '' : '/members/me'), 'DELETE', undefined, true) }
          ])} />}
    </View>
  );
}
