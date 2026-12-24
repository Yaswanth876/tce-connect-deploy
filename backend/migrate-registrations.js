// Run with writes paused. Use raw collections so a dry run cannot build indexes.
const mongoose = require('mongoose');
const calendar = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' });

async function plan(db, session) {
  const events = db.collection('events');
  const rows = db.collection('registrations');
  const history = db.collection('eventhistories');
  const conflicts = [];
  const jobs = [];
  const dates = new Map();
  for await (const row of rows.find({}, { session })) {
    dates.set(row.student + ':' + row.eventDateKey, row.event);
  }
  const legacy = { $or: [
    { participants: { $exists: true } }, { seatsTaken: { $exists: false } },
    { eventDateKey: { $exists: false } }
  ] };
  for await (const event of events.find(legacy, { session })) {
    const id = event._id;
    const issue = (reason, extra = {}) => conflicts.push({ event: id, reason, ...extra });
    if (!(event.date instanceof Date) || !Number.isFinite(event.date.getTime())) {
      issue('Invalid date');
      continue;
    }
    const eventDateKey = calendar.format(event.date);
    const ids = event.participants ?? [];
    if (!Array.isArray(ids)) {
      issue('Invalid participant list');
      continue;
    }
    if (event.seatsTaken || await rows.findOne({ event: id }, { session })) issue('Already partially migrated');
    const cancelled = event.status === 'cancelled';
    if (!Number.isSafeInteger(event.maxParticipants) || event.maxParticipants < 1 ||
        ids.length > event.maxParticipants) issue('Check capacity');
    if (event.participationType === 'team' && ids.length && !cancelled) issue('Team assignments required');
    const students = await db.collection('users').find({ _id: { $in: ids }, role: 'student' }, {
      session, projection: { name: 1, email: 1, role: 1, department: 1, year: 1, registerNumber: 1 }
    }).toArray();
    const valid = new Set(students.map(user => String(user._id)));
    const seen = new Set();
    for (const student of ids) {
      const key = String(student);
      if (!valid.has(key)) issue('Missing or non-student account', { student });
      if (seen.has(key)) issue('Duplicate participant', { student });
      seen.add(key);
      if (cancelled) continue;
      const slot = key + ':' + eventDateKey;
      const other = dates.get(slot);
      if (other && String(other) !== String(id)) issue('Date clash', { student, eventDateKey, other });
      dates.set(slot, id);
    }
    let entry;
    if (cancelled && ids.length) {
      entry = await history.findOne({ event: id, action: 'cancelled' }, { session });
      if (!entry || entry.roster) issue('Check cancellation history');
    }
    jobs.push({ id, ids, students, entry, cancelled, eventDateKey,
      participationType: event.participationType || 'solo' });
  }
  return { jobs, conflicts };
}

async function migrate(connection, apply = false) {
  const db = connection.db;
  const preview = await plan(db);
  const result = { events: preview.jobs.length, conflicts: preview.conflicts, applied: false };
  if (!apply || result.conflicts.length || !result.events) return result;

  const registrations = db.collection('registrations');
  await registrations.createIndex({ event: 1, student: 1 }, { unique: true });
  await registrations.createIndex({ student: 1, eventDateKey: 1 }, { unique: true });
  return connection.transaction(async session => {
    const { jobs, conflicts } = await plan(db, session);
    if (conflicts.length) return { ...result, conflicts };
    for (const { id, ids, students, entry, cancelled, eventDateKey, participationType } of jobs) {
      if (entry) {
        await db.collection('eventhistories').updateOne({ _id: entry._id },
          { $set: { roster: students } }, { session });
      }
      if (!cancelled && ids.length) {
        await registrations.insertMany(ids.map(student => ({
          event: id, student, eventDateKey, createdAt: new Date(), updatedAt: new Date()
        })), { session });
      }
      await db.collection('events').updateOne({ _id: id }, {
        $set: { eventDateKey, participationType, status: cancelled ? 'cancelled' : 'published',
          seatsTaken: cancelled ? 0 : ids.length, archivedCount: cancelled ? ids.length : 0 },
        $unset: { participants: '' }
      }, { session });
    }
    return { events: jobs.length, conflicts: [], applied: true };
  });
}

module.exports = migrate;

if (require.main === module) {
  const uri = process.env.MIGRATION_MONGODB_URI;
  if (!uri || process.env.NODE_ENV === 'production') {
    console.error('Set MIGRATION_MONGODB_URI for a non-production replica set.');
    process.exitCode = 2;
  } else {
    mongoose.connect(uri, { autoIndex: false, autoCreate: false })
      .then(() => migrate(mongoose.connection, process.argv.includes('--apply')))
      .then(result => {
        process.stdout.write(JSON.stringify(result, null, 2) + '\n');
        if (result.conflicts.length) process.exitCode = 1;
      })
      .catch(() => {
        console.error('Migration failed. Check replica set, indexes and data consistency.');
        process.exitCode = 2;
      })
      .finally(() => mongoose.disconnect());
  }
}
