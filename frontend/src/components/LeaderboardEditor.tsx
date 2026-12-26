import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Plus, Trash2, Save, Send, User, Users, Trophy, Medal, Award } from 'lucide-react';
import { toast } from 'sonner';
import {
  ACADEMIC_YEARS,
  EligibleEventOption,
  LeaderboardEntry,
  LeaderboardEventType,
  LeaderboardRecord,
  LeaderboardStatus,
  TeamWinnerMember,
  createEmptyEntries,
  formatPositionLabel,
  leaderboardApi,
} from '@/lib/leaderboard';

interface LeaderboardEditorProps {
  eligibleEvents: EligibleEventOption[];
  existingEventIds: Set<string>;
  editingRecord: LeaderboardRecord | null;
  onSaved: (record: LeaderboardRecord, mode: 'created' | 'updated') => void;
  onCancel?: () => void;
}

const POSITION_META: Record<1 | 2 | 3, { emoji: string; accent: string; Icon: typeof Trophy }> = {
  1: { emoji: '🥇', accent: 'border-amber-300 bg-amber-50/50', Icon: Trophy },
  2: { emoji: '🥈', accent: 'border-slate-300 bg-slate-50/60', Icon: Medal },
  3: { emoji: '🥉', accent: 'border-orange-300 bg-orange-50/50', Icon: Award },
};

function normalizeEntriesForType(
  eventType: LeaderboardEventType,
  source?: LeaderboardEntry[]
): LeaderboardEntry[] {
  const byPos = new Map<number, LeaderboardEntry>();
  for (const item of source || []) {
    byPos.set(item.position, item);
  }
  return ([1, 2, 3] as const).map((position) => {
    const existing = byPos.get(position);
    if (eventType === 'team') {
      const members =
        existing?.members && existing.members.length > 0
          ? existing.members.map((m) => ({
              name: m.name || '',
              registerNumber: m.registerNumber || '',
              academicYear: m.academicYear || '',
            }))
          : [{ name: '', registerNumber: '', academicYear: '' }];
      return {
        position,
        teamName: existing?.teamName || '',
        members,
      };
    }
    return {
      position,
      studentName: existing?.studentName || '',
      registerNumber: existing?.registerNumber || '',
      academicYear: existing?.academicYear || '',
    };
  });
}

export function LeaderboardEditor({
  eligibleEvents,
  existingEventIds,
  editingRecord,
  onSaved,
  onCancel,
}: LeaderboardEditorProps) {
  const [selectedEventId, setSelectedEventId] = useState('');
  const [eventType, setEventType] = useState<LeaderboardEventType>('individual');
  const [entries, setEntries] = useState<LeaderboardEntry[]>(createEmptyEntries('individual'));
  const [saving, setSaving] = useState(false);
  const [validationError, setValidationError] = useState('');
  const [confirmPublishUpdate, setConfirmPublishUpdate] = useState<LeaderboardStatus | null>(null);

  const editingId = editingRecord?._id || '';
  const eligibleKey = eligibleEvents.map((ev) => ev._id).join(',');
  const existingKey = Array.from(existingEventIds).sort().join(',');

  useEffect(() => {
    setValidationError('');
    if (editingRecord) {
      setSelectedEventId(editingRecord.event?._id || '');
      setEventType(editingRecord.eventType);
      setEntries(normalizeEntriesForType(editingRecord.eventType, editingRecord.entries));
    } else {
      const available = eligibleEvents.filter((ev) => !existingEventIds.has(ev._id));
      const first = available[0];
      if (first) {
        const defaultType: LeaderboardEventType = first.participationType === 'team' ? 'team' : 'individual';
        setSelectedEventId(first._id);
        setEventType(defaultType);
        setEntries(createEmptyEntries(defaultType));
      } else {
        setSelectedEventId('');
        setEventType('individual');
        setEntries(createEmptyEntries('individual'));
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingId, eligibleKey, existingKey]);

  const handleEventChange = (eventId: string) => {
    setSelectedEventId(eventId);
    setValidationError('');
    const ev = eligibleEvents.find((item) => item._id === eventId);
    if (ev) {
      const defaultType: LeaderboardEventType = ev.participationType === 'team' ? 'team' : 'individual';
      setEventType(defaultType);
      setEntries(createEmptyEntries(defaultType));
    }
  };

  const handleTypeChange = (nextType: LeaderboardEventType) => {
    if (nextType === eventType) return;
    setEventType(nextType);
    setValidationError('');
    setEntries(createEmptyEntries(nextType));
  };

  const updateIndividualField = (
    position: 1 | 2 | 3,
    field: 'studentName' | 'registerNumber' | 'academicYear',
    value: string
  ) => {
    setValidationError('');
    setEntries((prev) =>
      prev.map((entry) =>
        entry.position === position ? { ...entry, [field]: value } : entry
      )
    );
  };

  const updateTeamName = (position: 1 | 2 | 3, teamName: string) => {
    setValidationError('');
    setEntries((prev) =>
      prev.map((entry) => (entry.position === position ? { ...entry, teamName } : entry))
    );
  };

  const updateTeamMember = (
    position: 1 | 2 | 3,
    memberIndex: number,
    field: keyof TeamWinnerMember,
    value: string
  ) => {
    setValidationError('');
    setEntries((prev) =>
      prev.map((entry) => {
        if (entry.position !== position) return entry;
        const members = [...(entry.members || [])];
        members[memberIndex] = { ...members[memberIndex], [field]: value };
        return { ...entry, members };
      })
    );
  };

  const addTeamMember = (position: 1 | 2 | 3) => {
    setEntries((prev) =>
      prev.map((entry) =>
        entry.position === position
          ? {
              ...entry,
              members: [
                ...(entry.members || []),
                { name: '', registerNumber: '', academicYear: '' },
              ],
            }
          : entry
      )
    );
  };

  const removeTeamMember = (position: 1 | 2 | 3, memberIndex: number) => {
    setEntries((prev) =>
      prev.map((entry) => {
        if (entry.position !== position) return entry;
        const remaining = (entry.members || []).filter((_, idx) => idx !== memberIndex);
        return {
          ...entry,
          members: remaining.length > 0 ? remaining : [{ name: '', registerNumber: '', academicYear: '' }],
        };
      })
    );
  };

  const validateClient = (targetStatus: LeaderboardStatus): string | null => {
    if (!editingRecord && !selectedEventId) {
      return 'Please select a completed event.';
    }

    const seenPositions = new Set<number>();
    for (const entry of entries) {
      if (seenPositions.has(entry.position)) {
        return `Duplicate position ${entry.position} is not allowed.`;
      }
      seenPositions.add(entry.position);

      if (targetStatus === 'published') {
        if (eventType === 'individual') {
          if (
            !entry.studentName?.trim() ||
            !entry.registerNumber?.trim() ||
            !entry.academicYear?.trim()
          ) {
            return `Please complete student name, register number, and academic year for ${formatPositionLabel(entry.position)}.`;
          }
        } else {
          if (!entry.teamName?.trim()) {
            return `Please enter a team name for ${formatPositionLabel(entry.position)}.`;
          }
          const validMembers = (entry.members || []).filter(
            (m) => m.name?.trim() || m.registerNumber?.trim() || m.academicYear?.trim()
          );
          if (validMembers.length === 0) {
            return `Please add at least one team member for ${formatPositionLabel(entry.position)}.`;
          }
          const hasIncomplete = validMembers.some(
            (m) => !m.name?.trim() || !m.registerNumber?.trim() || !m.academicYear?.trim()
          );
          if (hasIncomplete) {
            return `Every team member in ${formatPositionLabel(entry.position)} must have name, register number, and academic year.`;
          }
        }
      }
    }

    return null;
  };

  const executeSave = async (targetStatus: LeaderboardStatus) => {
    const errorMsg = validateClient(targetStatus);
    if (errorMsg) {
      setValidationError(errorMsg);
      toast.error(errorMsg);
      return;
    }

    setSaving(true);
    setValidationError('');
    try {
      const cleanedEntries = entries.map((entry) => {
        if (eventType === 'individual') {
          return {
            position: entry.position,
            studentName: entry.studentName?.trim() || '',
            registerNumber: entry.registerNumber?.trim() || '',
            academicYear: entry.academicYear?.trim() || '',
          };
        }
        return {
          position: entry.position,
          teamName: entry.teamName?.trim() || '',
          members: (entry.members || [])
            .filter((m) => m.name?.trim() || m.registerNumber?.trim() || m.academicYear?.trim())
            .map((m) => ({
              name: m.name.trim(),
              registerNumber: m.registerNumber.trim(),
              academicYear: m.academicYear.trim(),
            })),
        };
      });

      if (editingRecord) {
        const updated = await leaderboardApi<LeaderboardRecord>(`/${editingRecord._id}`, {
          method: 'PUT',
          body: { eventType, status: targetStatus, entries: cleanedEntries },
        });
        toast.success(
          targetStatus === 'published'
            ? editingRecord.status === 'published'
              ? 'Published leaderboard updated'
              : 'Leaderboard published successfully'
            : 'Draft updated successfully'
        );
        onSaved(updated, 'updated');
      } else {
        const created = await leaderboardApi<LeaderboardRecord>('', {
          method: 'POST',
          body: {
            event: selectedEventId,
            eventType,
            status: targetStatus,
            entries: cleanedEntries,
          },
        });
        toast.success(
          targetStatus === 'published'
            ? 'Leaderboard published successfully'
            : 'Leaderboard saved as draft'
        );
        onSaved(created, 'created');
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not save leaderboard';
      setValidationError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const requestSave = (targetStatus: LeaderboardStatus) => {
    const errorMsg = validateClient(targetStatus);
    if (errorMsg) {
      setValidationError(errorMsg);
      toast.error(errorMsg);
      return;
    }
    if (editingRecord?.status === 'published') {
      setConfirmPublishUpdate(targetStatus);
      return;
    }
    void executeSave(targetStatus);
  };

  const availableEvents = editingRecord
    ? eligibleEvents
    : eligibleEvents.filter((ev) => !existingEventIds.has(ev._id));

  const noEventsToCreate = !editingRecord && availableEvents.length === 0;

  return (
    <Card className="border border-border bg-white p-5 sm:p-6 rounded-2xl shadow-sm space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
        <div>
          <h3 className="text-lg font-bold text-primary">
            {editingRecord
              ? `Edit Leaderboard — ${editingRecord.event?.title || 'Event'}`
              : 'Enter Event Leaderboard'}
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Only completed, non-cancelled events you manage are eligible. Publish once all 3 positions are complete.
          </p>
        </div>
        {editingRecord && (
          <Badge
            variant="outline"
            className={
              editingRecord.status === 'published'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-amber-50 text-amber-800 border-amber-200'
            }
          >
            Currently {editingRecord.status}
          </Badge>
        )}
      </div>

      {noEventsToCreate ? (
        <div className="rounded-xl border border-dashed border-border bg-muted/20 p-6 text-center text-sm text-muted-foreground">
          All of your completed events already have leaderboards, or you do not have any completed events yet.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Step 1: Select Event */}
            <div className="space-y-2">
              <Label htmlFor="lb-event">1. Select Completed Event</Label>
              <select
                id="lb-event"
                value={selectedEventId}
                onChange={(e) => handleEventChange(e.target.value)}
                disabled={Boolean(editingRecord) || saving}
                className="w-full h-10 rounded-md border border-border bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <option value="" disabled>
                  Choose a completed event
                </option>
                {availableEvents.map((ev) => (
                  <option key={ev._id} value={ev._id}>
                    {ev.title} ({ev.eventDateKey})
                  </option>
                ))}
              </select>
            </div>

            {/* Step 2: Select Event Type */}
            <div className="space-y-2">
              <Label>2. Event Type</Label>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant={eventType === 'individual' ? 'default' : 'outline'}
                  onClick={() => handleTypeChange('individual')}
                  disabled={saving}
                  className="justify-center"
                >
                  <User className="h-4 w-4 mr-2" />
                  Individual
                </Button>
                <Button
                  type="button"
                  variant={eventType === 'team' ? 'default' : 'outline'}
                  onClick={() => handleTypeChange('team')}
                  disabled={saving}
                  className="justify-center"
                >
                  <Users className="h-4 w-4 mr-2" />
                  Team
                </Button>
              </div>
            </div>
          </div>

          {/* Step 3: Winner Positions 1, 2, 3 */}
          <div className="space-y-4">
            {entries.map((entry) => {
              const meta = POSITION_META[entry.position];
              return (
                <div
                  key={entry.position}
                  className={`rounded-xl border p-4 space-y-4 ${meta.accent}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-semibold text-sm sm:text-base flex items-center gap-2 text-foreground">
                      <span aria-hidden="true" className="text-lg">{meta.emoji}</span>
                      {formatPositionLabel(entry.position)}
                    </h4>
                    <Badge variant="outline" className="bg-white text-xs">
                      Position #{entry.position}
                    </Badge>
                  </div>

                  {eventType === 'individual' ? (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div className="space-y-1.5">
                        <Label htmlFor={`pos-${entry.position}-name`} className="text-xs">
                          Student Name
                        </Label>
                        <Input
                          id={`pos-${entry.position}-name`}
                          placeholder="Full name"
                          value={entry.studentName || ''}
                          onChange={(e) =>
                            updateIndividualField(entry.position, 'studentName', e.target.value)
                          }
                          disabled={saving}
                          className="bg-white"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor={`pos-${entry.position}-reg`} className="text-xs">
                          Register Number
                        </Label>
                        <Input
                          id={`pos-${entry.position}-reg`}
                          placeholder="e.g., 22CS001"
                          value={entry.registerNumber || ''}
                          onChange={(e) =>
                            updateIndividualField(entry.position, 'registerNumber', e.target.value)
                          }
                          disabled={saving}
                          className="bg-white"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor={`pos-${entry.position}-year`} className="text-xs">
                          Academic Year
                        </Label>
                        <select
                          id={`pos-${entry.position}-year`}
                          value={entry.academicYear || ''}
                          onChange={(e) =>
                            updateIndividualField(entry.position, 'academicYear', e.target.value)
                          }
                          disabled={saving}
                          className="w-full h-10 rounded-md border border-border bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                        >
                          <option value="">Select year</option>
                          {ACADEMIC_YEARS.map((yr) => (
                            <option key={yr} value={yr}>
                              {yr}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="space-y-1.5">
                        <Label htmlFor={`pos-${entry.position}-team`} className="text-xs">
                          Team Name
                        </Label>
                        <Input
                          id={`pos-${entry.position}-team`}
                          placeholder="Enter winning team name"
                          value={entry.teamName || ''}
                          onChange={(e) => updateTeamName(entry.position, e.target.value)}
                          disabled={saving}
                          className="bg-white font-medium"
                        />
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <Label className="text-xs text-muted-foreground">Team Members</Label>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => addTeamMember(entry.position)}
                            disabled={saving}
                            className="h-8 bg-white text-xs"
                          >
                            <Plus className="h-3.5 w-3.5 mr-1" />
                            Add Member
                          </Button>
                        </div>

                        {(entry.members || []).map((member, mIdx) => (
                          <div
                            key={`${entry.position}-member-${mIdx}`}
                            className="grid grid-cols-1 md:grid-cols-[1fr_1fr_1fr_auto] gap-2 items-end rounded-lg border border-border/80 bg-white p-3"
                          >
                            <div className="space-y-1">
                              <Label className="text-[11px] text-muted-foreground">Member Name</Label>
                              <Input
                                placeholder="Full name"
                                value={member.name}
                                onChange={(e) =>
                                  updateTeamMember(entry.position, mIdx, 'name', e.target.value)
                                }
                                disabled={saving}
                              />
                            </div>
                            <div className="space-y-1">
                              <Label className="text-[11px] text-muted-foreground">Register No.</Label>
                              <Input
                                placeholder="e.g., 22CS010"
                                value={member.registerNumber}
                                onChange={(e) =>
                                  updateTeamMember(
                                    entry.position,
                                    mIdx,
                                    'registerNumber',
                                    e.target.value
                                  )
                                }
                                disabled={saving}
                              />
                            </div>
                            <div className="space-y-1">
                              <Label className="text-[11px] text-muted-foreground">Academic Year</Label>
                              <select
                                value={member.academicYear}
                                onChange={(e) =>
                                  updateTeamMember(
                                    entry.position,
                                    mIdx,
                                    'academicYear',
                                    e.target.value
                                  )
                                }
                                disabled={saving}
                                className="w-full h-10 rounded-md border border-border bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                              >
                                <option value="">Select year</option>
                                {ACADEMIC_YEARS.map((yr) => (
                                  <option key={yr} value={yr}>
                                    {yr}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => removeTeamMember(entry.position, mIdx)}
                              disabled={saving || (entry.members?.length || 0) <= 1}
                              aria-label="Remove team member"
                              className="text-muted-foreground hover:text-destructive h-10 w-10"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {validationError && (
            <p role="alert" className="text-sm font-medium text-destructive bg-destructive/5 border border-destructive/20 rounded-lg px-3 py-2">
              {validationError}
            </p>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-border">
            {onCancel && (
              <Button type="button" variant="ghost" onClick={onCancel} disabled={saving}>
                Cancel
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={() => requestSave('draft')}
              disabled={saving}
            >
              <Save className="h-4 w-4 mr-1.5" />
              {saving ? 'Saving...' : 'Save as Draft'}
            </Button>
            <Button
              type="button"
              onClick={() => requestSave('published')}
              disabled={saving}
            >
              <Send className="h-4 w-4 mr-1.5" />
              {saving
                ? 'Saving...'
                : editingRecord?.status === 'published'
                ? 'Update Published Results'
                : 'Publish Leaderboard'}
            </Button>
          </div>
        </>
      )}

      {/* Confirmation dialog when modifying already-published results */}
      <AlertDialog
        open={confirmPublishUpdate !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmPublishUpdate(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmPublishUpdate === 'draft'
                ? 'Move published leaderboard back to draft?'
                : 'Update published leaderboard results?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmPublishUpdate === 'draft'
                ? 'Students and admins will no longer see these results until you publish them again.'
                : 'These updated winner details will immediately appear on the Student, Organizer, and Admin leaderboards.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const target = confirmPublishUpdate;
                setConfirmPublishUpdate(null);
                if (target) void executeSave(target);
              }}
            >
              Confirm Update
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
