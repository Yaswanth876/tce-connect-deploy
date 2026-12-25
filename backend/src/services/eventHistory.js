const mongoose = require('mongoose');
const Event = require('../models/Event');
const History = require('../models/EventHistory');
const User = require('../models/User');

const Invite = require('../models/Invite');
const Team = require('../models/Team');
const { midnight } = require('./teams');
const Registration = require('../models/Registration');
const { roster, conflictMessage } = require('./registrations');

const fields = [
  'title', 'description', 'date', 'time', 'venue', 'department', 'type', 'club',
  'maxParticipants', 'participationType', 'minTeamSize', 'maxTeamSize'
];

function snapshot(event) {
  return Object.fromEntries([...fields, 'eventDateKey', 'status'].map(key => [key, event[key] ?? null]));
}

function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}

// Re-read ownership and status on transaction retries, including concurrent cancellation.
function record(action) {
  return async (req, res) => {
    try {
      const result = await mongoose.connection.transaction(async session => {
        const creating = action === 'created';
        const event = creating
          ? new Event({ organizer: req.user.userId })
          : await Event.findById(req.params.id).session(session);
        if (!event) fail(404, 'Event not found');
        if (req.user.role !== 'admin' && String(event.organizer) !== req.user.userId) {
          fail(403, 'Only the organizer can change this event');
        }
        if (event.status === 'cancelled') fail(409, 'Event already cancelled');
        let snapshotRoster;
        const before = creating ? {} : snapshot(event);
        if (action === 'cancelled') {
          snapshotRoster = await roster(event, session);
          await Invite.updateMany({ event: event._id, status: 'pending' },
            { $set: { status: 'revoked' } }, { session });
          await Registration.deleteMany({ event: event._id }, { session });
          event.archivedCount = snapshotRoster.length;
          event.seatsTaken = 0;
          event.status = 'cancelled';
        } else {
          for (const key of fields) {
            if (Object.hasOwn(req.body, key)) event[key] = req.body[key];
          }
          if (creating && (!event.club || !event.club.trim())) {
            const creator = await User.findById(req.user.userId).select('clubName').session(session);
            if (creator?.clubName) event.club = creator.clubName;
          }
        }
        if (event.seatsTaken > event.maxParticipants) fail(409, 'Capacity is below current registrations');
        if (!creating && event.seatsTaken && before.participationType !== event.participationType) {
          fail(409, 'Cannot change participation type with existing registrations');
        }
        if (action === 'updated' && event.participationType === 'team' &&
            await Team.exists({ event: event._id, memberCount: { $gt: event.maxTeamSize } }).session(session)) {
          fail(409, 'A team already exceeds this maximum');
        }
        await event.save({ session });
        if (action === 'updated' && before.eventDateKey !== event.eventDateKey) {
          await Invite.updateMany({ event: event._id, status: 'pending' },
            { $min: { expiresAt: midnight(event.eventDateKey) } }, { session });
          await Registration.updateMany({ event: event._id },
            { $set: { eventDateKey: event.eventDateKey } }, { session });
        }
        const changes = {};
        for (const [key, value] of Object.entries(snapshot(event))) {
          if (JSON.stringify(before[key]) !== JSON.stringify(value)) {
            changes[key] = { old: before[key] ?? null, new: value };
          }
        }
        await new History({ event: event._id, actor: req.user.userId, action, changes, roster: snapshotRoster }).save({ session });
        if (action === 'updated') await event.populate('organizer', 'name');
        return event.summary(req.user);
      });
      if (action === 'cancelled') return res.json({ message: 'Event cancelled' });
      res.status(action === 'created' ? 201 : 200).json(result);
    } catch (err) {
      if (err.code === 11000) {
        const error = await conflictMessage(err.keyValue?.student, err.keyValue?.eventDateKey)
          .catch(() => 'Student already registered on this date');
        return res.status(409).json({ error });
      }
      if (err.name === 'ValidationError') {
        return res.status(400).json({ error: err.errors.minTeamSize?.message || 'Invalid event fields' });
      }
      if ([403, 404, 409].includes(err.status)) return res.status(err.status).json({ error: err.message });
      res.status(500).json({ error: 'Could not save event history' });
    }
  };
}

module.exports = record;
