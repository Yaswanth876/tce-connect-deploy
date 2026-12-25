import EventHistory from '../../components/EventHistory';
import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Alert,
  RefreshControl,
} from 'react-native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../../context/AuthContext';
import { eventService } from '../../services/eventService';
import StatCard from '../../components/StatCard';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import Spinner from '../../components/ui/Spinner';
import EmptyState from '../../components/ui/EmptyState';
import Button from '../../components/ui/Button';
import { Colors } from '../../theme/colors';
import type { Event } from '../../types';

function formatDate(d: string) {
  try {
    return new Date(d).toLocaleDateString('en-US', { timeZone: 'Asia/Kolkata', month: 'short', day: 'numeric', year: 'numeric' });
  } catch { return d; }
}

export default function OrganizerDashboardScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();

  const [selected, setSelected] = useState<Event | null>(null);
  const [filter, setFilter] = useState('Upcoming');
  const { data: myEvents = [], isLoading, refetch, isRefetching, isError } = useQuery({
    queryKey: ['mine', user?.id],
    queryFn: eventService.mine,
    staleTime: 0
  });
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  const group = (event: Event) => event.status === 'cancelled' ? 'Cancelled' :
    event.eventDateKey < today ? 'Past' : 'Upcoming';
  const upcomingCount = myEvents.filter(event => group(event) === 'Upcoming').length;
  const totalParticipants = myEvents.reduce((sum, e) => sum + (e.participantCount ?? 0), 0);

  const deleteMutation = useMutation({
    mutationFn: eventService.delete,
    onSuccess: (_, id) => {
      setFilter('Cancelled');
      queryClient.invalidateQueries({ queryKey: ['mine'] });
      queryClient.invalidateQueries({ queryKey: ['event', id] });
      queryClient.invalidateQueries({ queryKey: ['events'] });
    },
    onError: (err: any) => {
      Alert.alert('Error', err.response?.data?.error || 'Failed to cancel event');
    },
  });

  const handleDelete = (event: Event) => {
    Alert.alert(
      'Cancel event?',
      `Are you sure you want to cancel "${event.title}"?`,
      [
        { text: 'Keep event', style: 'cancel' },
        {
          text: 'Cancel event',
          style: 'destructive',
          onPress: () => deleteMutation.mutate(event._id),
        },
      ]
    );
  };

  if (isLoading) return <Spinner label="Loading your events..." />;

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />

      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.headerTitle}>
              {user?.clubName ? `${user.clubName} Dashboard` : 'Organizer Dashboard'}
            </Text>
            <Text style={styles.headerSub}>
              {user?.clubName ? `${user.name} · ${user.email}` : user?.email}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.settingsBtn}
            onPress={() => router.push('/settings')}
            activeOpacity={0.8}
          >
            <Ionicons name="settings-outline" size={20} color={Colors.foreground} />
          </TouchableOpacity>
        </View>
      </View>

      <FlatList
        data={myEvents.filter(event => group(event) === filter)}
        keyExtractor={(item) => item._id}
        refreshControl={
          <RefreshControl refreshing={isRefetching} onRefresh={refetch} colors={[Colors.primary]} tintColor={Colors.primary} />
        }
        ListHeaderComponent={
          <View style={styles.listHeader}>
            {/* Stats */}
            <View style={styles.statsRow}>
              <StatCard icon="calendar-outline" value={myEvents.length} label="Total Events" style={styles.stat} />
              <StatCard icon="trending-up-outline" value={upcomingCount} label="Upcoming" style={styles.stat} />
              <StatCard icon="people-outline" value={totalParticipants} label="Participants" style={styles.stat} />
            </View>

            {/* Create Button */}
            <Button
              title="Create New Event"
              onPress={() => router.push('/(organizer)/create-event')}
              fullWidth
              leftIcon={<Ionicons name="add-circle-outline" size={18} color={Colors.white} />}
              style={styles.createBtn}
            />

            <Text style={styles.sectionTitle}>Event history</Text>
            <View style={{ flexDirection: 'row', gap: 4 }}>
              {['Upcoming', 'Past', 'Cancelled'].map(tab => (
                <Button key={tab} size="sm" style={{ flex: 1 }} title={tab}
                  variant={filter === tab ? 'primary' : 'outline'} onPress={() => setFilter(tab)} />
              ))}
            </View>
            {isError && <Button title="Retry loading events" onPress={() => refetch()} />}
          </View>
        }
        renderItem={({ item }) => (
          <OrganizerEventCard
            event={item}
            onEdit={() => router.push(`/(organizer)/edit-event/${item._id}` as any)}
            onDelete={() => handleDelete(item)}
            onViewParticipants={() => setSelected(item)}
          />
        )}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <EmptyState
            icon="calendar-outline"
            title={"No " + filter.toLowerCase() + " events"}
            description="Create your first event to get started!"
            actionLabel="Create Event"
            onAction={() => router.push('/(organizer)/create-event')}
          />
        }
      />
      {selected && <EventHistory event={selected} close={() => setSelected(null)} />}
    </View>
  );
}

function OrganizerEventCard({
  event,
  onEdit,
  onDelete,
  onViewParticipants,
}: {
  event: Event;
  onEdit: () => void;
  onDelete: () => void;
  onViewParticipants: () => void;
}) {
  const isUpcoming = event.eventDateKey >= new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

  return (
    <Card style={styles.eventCard} noPadding>
      <View style={[styles.eventCardTop, { backgroundColor: isUpcoming ? Colors.primary : Colors.mutedForeground }]}>
        <Badge
          label={event.type ? event.type.charAt(0).toUpperCase() + event.type.slice(1) : 'Technical'}
          variant={(event.type as any) || 'technical'}
          style={{ backgroundColor: 'rgba(255,255,255,0.20)', borderColor: 'rgba(255,255,255,0.40)' }}
        />
        {event.status === 'cancelled' ? <Text style={styles.pastBadge}>Cancelled</Text> : !isUpcoming && (
          <Text style={styles.pastBadge}>Past</Text>
        )}
      </View>

      <View style={styles.eventCardBody}>
        <Text style={styles.eventCardTitle}>{event.title}</Text>
        <View style={styles.eventCardMeta}>
          <Ionicons name="calendar-outline" size={13} color={Colors.mutedForeground} />
          <Text style={styles.eventCardMetaText}>{formatDate(event.date)} · {event.time || 'TBA'}</Text>
        </View>
        <View style={styles.eventCardMeta}>
          <Ionicons name="location-outline" size={13} color={Colors.mutedForeground} />
          <Text style={styles.eventCardMetaText} numberOfLines={1}>{event.venue || 'TBA'}</Text>
        </View>
        <TouchableOpacity onPress={onViewParticipants} activeOpacity={0.8}>
          <View style={styles.participantsBar}>
            <View style={styles.participantsInfo}>
              <Ionicons name="people-outline" size={13} color={Colors.primary} />
              <Text style={styles.participantsText}>
                {event.participantCount ?? 0} / {event.maxParticipants} registered
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={14} color={Colors.primary} />
          </View>
        </TouchableOpacity>

        <Button variant="ghost" size="sm" title={'Timeline and participants (' + (event.teamCount ?? 0) + ' teams)'} onPress={onViewParticipants} />
        {event.status === 'published' && <View style={styles.actionRow}>
          <TouchableOpacity style={styles.editBtn} onPress={onEdit} activeOpacity={0.8}>
            <Ionicons name="pencil-outline" size={15} color={Colors.primary} />
            <Text style={styles.editBtnText}>Edit</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.deleteBtn} onPress={onDelete} activeOpacity={0.8}>
            <Ionicons name="trash-outline" size={15} color={Colors.destructive} />
            <Text style={styles.deleteBtnText}>Cancel event</Text>
          </TouchableOpacity>
        </View>}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: {
    backgroundColor: Colors.white,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    shadowColor: '#802020',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 3,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: {
    fontSize: 18,
    fontFamily: 'Poppins_700Bold',
    color: Colors.foreground,
  },
  headerSub: {
    fontSize: 12,
    fontFamily: 'Poppins_400Regular',
    color: Colors.mutedForeground,
    marginTop: 2,
  },
  settingsBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.muted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: { padding: 16, paddingBottom: 24 },
  listHeader: { gap: 14, marginBottom: 14 },
  statsRow: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1, minWidth: 0, padding: 10 },
  createBtn: { marginTop: 4 },
  sectionTitle: {
    fontSize: 16,
    fontFamily: 'Poppins_600SemiBold',
    color: Colors.foreground,
  },
  eventCard: { borderRadius: 12, overflow: 'hidden' },
  eventCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  pastBadge: {
    fontSize: 11,
    fontFamily: 'Poppins_500Medium',
    color: 'rgba(255,255,255,0.90)',
  },
  eventCardBody: {
    padding: 14,
    gap: 6,
  },
  eventCardTitle: {
    fontSize: 15,
    fontFamily: 'Poppins_600SemiBold',
    color: Colors.foreground,
  },
  eventCardMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  eventCardMetaText: {
    fontSize: 12,
    fontFamily: 'Poppins_400Regular',
    color: Colors.mutedForeground,
    flex: 1,
  },
  participantsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: `${Colors.primary}08`,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: `${Colors.primary}20`,
    marginTop: 4,
  },
  participantsInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  participantsText: {
    fontSize: 12,
    fontFamily: 'Poppins_500Medium',
    color: Colors.primary,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: Colors.primary,
    backgroundColor: `${Colors.primary}08`,
  },
  editBtnText: {
    fontSize: 13,
    fontFamily: 'Poppins_500Medium',
    color: Colors.primary,
  },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: `${Colors.destructive}50`,
    backgroundColor: `${Colors.destructive}08`,
  },
  deleteBtnText: {
    fontSize: 13,
    fontFamily: 'Poppins_500Medium',
    color: Colors.destructive,
  },
});
