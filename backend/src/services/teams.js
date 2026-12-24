const { createHash, randomBytes } = require('crypto');
const Event = require('../models/Event');
const User = require('../models/User');
const Team = require('../models/Team');
const Invite = require('../models/Invite');
const InviteLimit = require('../models/InviteLimit');
const Registration = require('../models/Registration');
const mailer = require('./mailer');

const hash = value => createHash('sha256').update(value).digest('hex');
const hour = 3600000;
const midnight = key => new Date(key + 'T00:00:00+05:30');

function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}

async function activeEvent(id, session) {
  const event = await Event.findById(id).session(session);
  if (!event) fail(404, 'Event not found');
  if (event.participationType !== 'team') fail(400, 'This event is solo');
  if (event.status !== 'published' || event.eventDateKey < Event.dateKey(new Date())) {
    fail(409, 'This event is no longer open');
  }
  return event;
}

async function getTeam(id, session, leader) {
  const team = await Team.findById(id).session(session);
  if (!team) fail(404, 'Team not found');
  if (leader && team.leader.toString() !== leader) fail(403, 'Only the team leader can do this');
  return team;
}

async function checkDate(student, event, session) {
  const row = await Registration.findOne({ student, eventDateKey: event.eventDateKey })
    .session(session).populate('event', 'title');
  if (row) fail(409, (row.event?.title || 'Another event') + ' already uses ' + event.eventDateKey);
}

async function enroll(student, team, event, session) {
  await checkDate(student, event, session);
  const seat = await Event.updateOne({
    _id: event._id, status: 'published', participationType: 'team',
    eventDateKey: { $gte: Event.dateKey(new Date()) },
    $expr: { $lt: ['$seatsTaken', '$maxParticipants'] }
  }, { $inc: { seatsTaken: 1 } }, { session });
  if (!seat.modifiedCount) fail(409, 'Event full or unavailable');
  await new Registration({
    student, team: team._id, event: event._id, eventDateKey: event.eventDateKey
  }).save({ session });
}

async function createTeam(eventId, name, student, session) {
  const event = await activeEvent(eventId, session);
  const team = new Team({ event: eventId, leader: student, name });
  await enroll(student, team, event, session);
  await team.save({ session });
  await InviteLimit.updateOne({ _id: student }, { $setOnInsert: { sends: [] } }, { upsert: true, session });
  return team.summary(event);
}

async function countSend(student, session) {
  const limit = await InviteLimit.findById(student).session(session);
  const now = new Date();
  const recent = limit.sends.filter(time => time.getTime() > now.getTime() - hour);
  if (recent.length >= 10) fail(429, 'Limit of 10 invitations per hour reached');
  limit.sends = [...recent, now];
  await limit.save({ session });
}

async function issue({ teamId, inviteId, email, student }, session) {
  let invite;
  if (inviteId) {
    invite = await Invite.findById(inviteId).session(session);
    if (!invite) fail(404, 'Invitation not found');
    teamId = invite.team;
    email = invite.email;
  }
  const team = await getTeam(teamId, session, student);
  if (invite && !invite.summary().canResend) fail(409, 'Invitation is closed');
  const event = await activeEvent(team.event, session);
  const end = midnight(event.eventDateKey);
  if (end <= new Date()) fail(409, 'Invitations close at the start of the event day');
  if (team.memberCount >= event.maxTeamSize || event.seatsTaken >= event.maxParticipants) {
    fail(409, 'Team or event is full');
  }
  const recipient = await User.byEmail(email).session(session);
  if (recipient) {
    if (recipient.id === student) fail(400, 'Cannot invite yourself');
    if (recipient.role !== 'student') fail(400, 'Only students may join');
    await checkDate(recipient._id, event, session);
  }
  await countSend(student, session);
  // Serialize issuance with changes to the event date, capacity, or membership.
  await Event.updateOne({ _id: event._id }, { $currentDate: { updatedAt: true } }, { session, timestamps: false });
  await Team.updateOne({ _id: teamId }, { $currentDate: { updatedAt: true } }, { session, timestamps: false });
  await Invite.updateMany({
    team: teamId, email, status: 'pending', expiresAt: { $lte: new Date() }
  }, { $set: { status: 'expired' } }, { session });
  const token = randomBytes(32).toString('hex');
  invite ||= new Invite({ event: event._id, team: team._id, email });
  invite.tokenHash = hash(token);
  invite.status = 'pending';
  invite.deliveryStatus = 'queued';
  invite.expiresAt = new Date(Math.min(Date.now() + 72 * hour, end.getTime()));
  // Explicitly set pending when reissuing an expired record.
  invite.markModified('status');
  await invite.save({ session });
  return { invite, token, team: team.name, event: event.title };
}

async function deliver({ invite, token, team, event }) {
  let deliveryStatus;
  try {
    deliveryStatus = await mailer.invitation(invite.email, team, event, token);
  } catch {
    deliveryStatus = 'failed';
  }
  // An older delivery must never overwrite a newer resend.
  await Invite.updateOne({ _id: invite._id, tokenHash: hash(token) }, { $set: { deliveryStatus } });
  invite.deliveryStatus = deliveryStatus;
  return invite.summary();
}

async function respond(token, student, accept, session) {
  const invite = await Invite.findOne({ tokenHash: hash(token) }).session(session);
  if (!invite) fail(404, 'Invitation not found');
  const account = await User.findById(student).select('email').session(session);
  if (account?.email.trim().toLowerCase() !== invite.email) fail(403, 'Sign in with the invited address');
  if (invite.status !== 'pending' || invite.expiresAt <= new Date()) fail(409, 'Invitation expired or used');
  const team = await getTeam(invite.team, session);
  const event = await activeEvent(invite.event, session);
  if (midnight(event.eventDateKey) <= new Date()) fail(409, 'Invitation expired');
  invite.status = accept ? 'accepted' : 'declined';
  await invite.save({ session });
  if (!accept) return { message: 'Invitation declined' };
  if (team.memberCount >= event.maxTeamSize) fail(409, 'Team full');
  await enroll(student, team, event, session);
  team.memberCount++;
  await team.save({ session });
  return team.summary(event);
}

async function revoke(id, student, session) {
  const invite = await Invite.findById(id).session(session);
  if (!invite) fail(404, 'Invitation not found');
  await getTeam(invite.team, session, student);
  if (invite.status !== 'pending') fail(409, 'Invitation already closed');
  invite.status = 'revoked';
  await invite.save({ session });
  return { message: 'Invitation revoked' };
}

async function membership(eventId, student, session) {
  const registration = await Registration.findOne({ event: eventId, student }).session(session);
  if (!registration?.team) fail(404, 'No team membership');
  const team = await getTeam(registration.team, session);
  const event = await Event.findById(eventId).session(session);
  const rows = await Registration.find({ team: team._id }).session(session).populate('student', 'name');
  const result = { team: team.summary(event), members: rows.map(row => row.student) };
  if (team.leader.toString() === student) {
    const invites = await Invite.find({ team: team._id }).session(session).sort({ updatedAt: -1 });
    result.invites = invites.map(invite => invite.summary());
  }
  return result;
}

async function leave(teamId, student, session, leaderOnly = false) {
  const team = await getTeam(teamId, session, leaderOnly ? student : null);
  const event = await Event.findById(team.event).session(session);
  if (!event || event.status !== 'published') fail(409, 'Event cancelled');
  const leader = team.leader.toString() === student;
  const filter = leader ? { team: teamId } : { team: teamId, student };
  const rows = await Registration.find(filter).session(session).populate('student', 'email');
  if (!rows.length) fail(403, 'Team members only');
  const release = await Event.updateOne({ _id: event._id, seatsTaken: { $gte: rows.length } },
    { $inc: { seatsTaken: -rows.length } }, { session });
  if (!release.modifiedCount) fail(409, 'Seat count changed');
  await Registration.deleteMany(filter, { session });
  if (leader) {
    await Invite.updateMany({ team: teamId, status: 'pending' }, { $set: { status: 'revoked' } }, { session });
    await Team.deleteOne({ _id: teamId }, { session });
    const emails = rows.filter(row => row.student && row.student.id !== student).map(row => row.student.email);
    return { team: team.name, event: event.title, emails };
  }
  team.memberCount--;
  await team.save({ session });
  return null;
}

module.exports = { createTeam, issue, deliver, respond, revoke, membership, leave, midnight };
