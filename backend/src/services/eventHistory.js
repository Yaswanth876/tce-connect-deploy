const mongoose = require('mongoose');
const Event = require('../models/Event');
const History = require('../models/EventHistory');

const Invite = require('../models/Invite');
const Team = require('../models/Team');
const { midnight } = require('./teams');
const Registration = require('../models/Registration');
const { roster, conflictMessage } = require('./registrations');
const { resolveOrganizerClub } = require('../config/clubs');
const { parsePosterPayload, uploadPoster, deletePoster } = require('./posters');

const fields = [
  'title', 'description', 'date', 'time', 'venue', 'department', 'type',
  'maxParticipants', 'participationType', 'minTeamSize', 'maxTeamSize'
];

function snapshot(event) {
  return Object.fromEntries(
    [...fields, 'club', 'posterUrl', 'eventDateKey', 'status'].map(key => [key, event[key] ?? null])
  );
}

function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}

// Re-read ownership and status on transaction retries, including concurrent cancellation.
function record(action) {
  return async (req, res) => {
    let uploadedPoster = null;
    let previousPosterId = null;
    try {
      const creating = action === 'created';
      let organizerClub = null;

      if (action !== 'cancelled') {
        organizerClub = resolveOrganizerClub(req.user.email, req.user.clubName);
        if (!organizerClub) {
          return res.status(403).json({
            error: 'Your account email is not authorized to organize events for an approved club.'
          });
        }

        const hasPoster = Object.hasOwn(req.body || {}, 'poster') && req.body.poster !== null && req.body.poster !== undefined;
        if (creating && !hasPoster) {
          return res.status(400).json({ error: 'Event poster is required' });
        }
        if (hasPoster) {
          const parsedPoster = parsePosterPayload(req.body.poster);
          uploadedPoster = await uploadPoster(parsedPoster);
        }
      }

      const result = await mongoose.connection.transaction(async session => {
        previousPosterId = null;
        const event = creating
          ? new Event({ organizer: req.user.userId })
          : await Event.findById(req.params.id).select('+posterFileId').session(session);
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
          // Always derive club from the authenticated organizer's email; never trust req.body.club.
          event.club = organizerClub;
          if (uploadedPoster) {
            previousPosterId = event.posterFileId || null;
            event.posterFileId = uploadedPoster.fileId;
            event.posterUrl = uploadedPoster.url;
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

      if (uploadedPoster && previousPosterId && String(previousPosterId) !== String(uploadedPoster.fileId)) {
        await deletePoster(previousPosterId);
      }
      if (action === 'cancelled') return res.json({ message: 'Event cancelled' });
      res.status(action === 'created' ? 201 : 200).json(result);
    } catch (err) {
      if (uploadedPoster) {
        await deletePoster(uploadedPoster.fileId);
      }
      if (err.code === 11000) {
        const error = await conflictMessage(err.keyValue?.student, err.keyValue?.eventDateKey)
          .catch(() => 'Student already registered on this date');
        return res.status(409).json({ error });
      }
      if (err.name === 'ValidationError') {
        return res.status(400).json({ error: err.errors.minTeamSize?.message || 'Invalid event fields' });
      }
      if ([400, 403, 404, 409].includes(err.status)) return res.status(err.status).json({ error: err.message });
      res.status(500).json({ error: 'Could not save event history' });
    }
  };
}

module.exports = record;
