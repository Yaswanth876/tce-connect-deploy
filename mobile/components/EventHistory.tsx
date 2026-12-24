import React from 'react';
import { Modal, ScrollView, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { SafeAreaView } from 'react-native-safe-area-context';
import api from '../services/api';
import type { Event } from '../types';
import Button from './ui/Button';
import { Colors } from '../theme/colors';

interface Entry {
  _id: string;
  actor?: { name: string };
  timestamp: string;
  action: string;
  changes: Record<string, { old: unknown; new: unknown }>;
}
interface Participant {
  student: { _id: string; name: string; email: string };
  team?: { name: string; status: string };
}

export default function EventHistory({ event, close }: { event: Event; close: () => void }) {
  const { data, isError, refetch } = useQuery({
    queryKey: ['history', event._id], gcTime: 0,
    queryFn: async () => {
      const path = '/events/' + event._id;
      const [history, roster] = await Promise.all([
        api.get<Entry[]>(path + '/history'), api.get<Participant[]>(path + '/participants')
      ]);
      return { history: history.data, roster: roster.data };
    }
  });
  return (
    <Modal visible animationType="slide" onRequestClose={close}>
      <SafeAreaView style={{ flex: 1, padding: 20 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Text style={{ flex: 1, fontSize: 20, fontWeight: 'bold' }}>{event.title}</Text>
          <Button variant="outline" title="Close" onPress={close} />
        </View>
        <ScrollView contentContainerStyle={{ gap: 14, paddingVertical: 24 }}>
          {isError ? <Button title="Retry loading history" onPress={() => refetch()} /> : !data ? <Text>Loading history...</Text> : <>
            <Text style={{ color: Colors.primary, fontSize: 18 }}>Timeline</Text>
            {!data.history.length && <Text>No changes recorded yet.</Text>}
            {data.history.map(entry => (
              <View key={entry._id} style={{ gap: 4 }}>
                <Text style={{ fontWeight: 'bold' }}>{entry.action} - {entry.actor?.name || 'Former user'}</Text>
                <Text>{new Date(entry.timestamp).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST</Text>
                {entry.action !== 'created' && Object.entries(entry.changes).map(([field, change]) => (
                  <Text key={field}>{field}: {String(change.old ?? '-')} to {String(change.new ?? '-')}</Text>
                ))}
              </View>
            ))}
            <Text style={{ color: Colors.primary, fontSize: 18 }}>Participants ({data.roster.length})</Text>
            {data.roster.map(({ student, team }) => (
              <View key={student._id}>
                <Text style={{ fontWeight: 'bold' }}>{student.name}</Text>
                <Text>{student.email}</Text>
                {team && <Text>{team.name} - {team.status}</Text>}
              </View>
            ))}
          </>}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
