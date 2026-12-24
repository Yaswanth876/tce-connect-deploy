const mongoose = require('mongoose');
const Registration = require('../models/Registration');
const Event = require('../models/Event');
const teams = require('./teams');
const mailer = require('./mailer');
const History = require('../models/EventHistory');

const studentFields = 'name email role department year registerNumber';

async function roster(event, session = null) {
  if (event.status === 'cancelled') {
    const entry = await History.findOne({ event: event._id, action: 'cancelled' })
      .select('+roster').session(session);
    return entry?.roster?.map(row => row.toObject()) || [];
  }
  const registrations = await Registration.find({ event: event._id }).session(session)
    .populate('student', studentFields).populate('team', 'name leader memberCount event');
  return registrations.filter(row => row.student).map(row => ({
    ...row.student.toObject(),
    ...(row.team && { team: row.team.summary(event) })
  }));
}

function conflict(message) {
  throw Object.assign(new Error(message), { status: 409 });
}

async function conflictMessage(student, eventDateKey) {
  if (!student || !eventDateKey) return 'Registration conflicts with an existing booking';
  const row = await Registration.findOne({ student, eventDateKey }).populate('event', 'title');
  return row?.event ? row.event.title + ' already uses ' + eventDateKey :
    'Registration changed. Please refresh and try again.';
}

function changeRegistration(join) {
  return async (req, res) => {
    if (req.user.role !== 'student') return res.status(403).json({ error: 'Students only' });
    const student = req.user.userId;
    const id = req.params.id;
    let dateKey;
    try {
      const result = await mongoose.connection.transaction(async session => {
        const event = await Event.findById(id).session(session);
        if (!event) throw Object.assign(new Error('Event not found'), { status: 404 });
        if (event.status !== 'published') conflict('Event cancelled');
        dateKey = event.eventDateKey;
        if (join) {
          if (event.participationType === 'team') {
            throw Object.assign(new Error('Join this event through a team'), { status: 400 });
          }
          const today = Event.dateKey(new Date());
          if (dateKey < today) conflict('Event has ended');
          const booking = await Registration.findOne({ student, eventDateKey: dateKey })
            .session(session).populate('event', 'title');
          if (booking) conflict((booking.event?.title || 'Another event') + ' already uses ' + dateKey);
          const seat = await Event.findOneAndUpdate({
            _id: id, status: 'published', participationType: 'solo',
            eventDateKey: { $gte: today }, $expr: { $lt: ['$seatsTaken', '$maxParticipants'] }
          }, { $inc: { seatsTaken: 1 } }, { session, returnDocument: 'after' });
          if (!seat) conflict('Event is full or unavailable');
          await new Registration({ student, event: id, eventDateKey: dateKey }).save({ session });
          await seat.populate('organizer', 'name');
          return seat.summary(req.user, true);
        }

        if (event.participationType === 'team') {
          const membership = await Registration.findOne({ event: id, student }).session(session);
          if (!membership?.team) conflict('Not registered for this event');
          const notice = await teams.leave(membership.team, student, session);
          const updated = await Event.findById(id).session(session).populate('organizer', 'name');
          return { updated: updated.summary(req.user), notice };
        }
        const removed = await Registration.findOneAndDelete({ student, event: id }, { session });
        if (!removed) conflict('Not registered for this event');
        const updated = await Event.findOneAndUpdate({
          _id: id, status: 'published', seatsTaken: { $gt: 0 }
        }, { $inc: { seatsTaken: -1 } }, { session, returnDocument: 'after' });
        if (!updated) conflict('Seat count changed. Please refresh.');
        await updated.populate('organizer', 'name');
        return updated.summary(req.user);
      });
      if (result.updated) {
        await mailer.notifyDisbanded(result.notice);
        return res.json(result.updated);
      }
      res.json(result);
    } catch (err) {
      if (err.code === 11000) {
        const error = await conflictMessage(student, dateKey).catch(() => 'Registration already exists');
        return res.status(409).json({ error });
      }
      if ([400, 404, 409].includes(err.status)) return res.status(err.status).json({ error: err.message });
      res.status(500).json({ error: 'Could not update registration' });
    }
  };
}

module.exports = { changeRegistration, roster, conflictMessage };
