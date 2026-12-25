/** @jest-environment ./tests/environment.js */
const { app, connection, User, secret, migrate, setClubEmails } = global.database;
const request = require('supertest');
const jwt = require('jsonwebtoken');
const Event = connection.model('Event');
const Registration = connection.model('Registration');
let students, owner, server;
jest.setTimeout(60000);

beforeAll(async () => {
  await Promise.all([Registration.init(), User.init(), Event.init()]);
  setClubEmails({ CLUB_AI_ASSOCIATION_EMAIL: 'owner@example.org' });
  owner = await User.create({ role: 'organizer', email: 'owner@example.org', name: 'Owner', password: 'unused' });
  students = await User.insertMany(Array.from({ length: 50 }, (_, i) => ({
    name: 'Test ' + i, email: i + '@student.tce.edu', registerNumber: String(i), password: 'unused'
  })));
  server = app.listen(0, '127.0.0.1');
});

afterAll(() => server.close());

function call(user, path, method = 'post', body) {
  const token = jwt.sign({ userId: user.id }, secret);
  return request(server)[method]('/api/events/' + path).set('Authorization', 'Bearer ' + token).send(body);
}
const create = (date, options = {}) => Event.create({ title: 'Workshop', organizer: owner._id, date, ...options });
const join = (student, event) => call(student, event.id + '/register');
async function check(event, expected) {
  expect(await Registration.countDocuments({ event: event.id })).toBe(expected);
  expect((await Event.findById(event.id)).seatsTaken).toBe(expected);
}

test('20 parallel requests for one student reserve exactly one seat', async () => {
  const event = await create('2090-01-01');
  const results = await Promise.all(Array.from({ length: 20 }, () => join(students[0], event)));
  expect(results.filter(r => r.status === 200)).toHaveLength(1);
  expect(results.filter(r => r.status === 409 && r.body.error.includes(event.title))).toHaveLength(19);
  await check(event, 1);
});

test('50 students racing for 10 seats leave exactly ten bookings', async () => {
  const event = await create('2090-01-02', { maxParticipants: 10 });
  const results = await Promise.all(students.map(student => join(student, event)));
  expect(results.filter(r => r.status === 200)).toHaveLength(10);
  expect(results.filter(r => r.status === 409)).toHaveLength(40);
  await check(event, 10);
});

test('one IST day across events, cancellation and rebooking', async () => {
  const a = await create('2090-02-01T18:30:00Z', { title: 'First booking' });
  const b = await create('2090-02-02');
  await join(students[0], a).expect(200);
  const rejected = await join(students[0], b).expect(409);
  expect(rejected.body.error).toContain(a.title);
  await check(b, 0);
  await call(students[0], a.id + '/register', 'delete').expect(200);
  await check(a, 0);
  await join(students[0], b).expect(200);
  await call(owner, b.id, 'delete').expect(200);
  await check(b, 0);
  await join(students[0], a).expect(200);
  expect((await call(owner, b.id + '/participants', 'get')).body[0].student.name).toBe(students[0].name);
});

test('concurrent same-day bookings roll back the losing seat', async () => {
  const a = await create('2090-03-01', { title: 'Morning' });
  const b = await create('2090-03-01', { title: 'Evening' });
  const results = await Promise.all([join(students[0], a), join(students[0], b)]);
  expect(results.map(r => r.status).sort()).toEqual([200, 409]);
  const winner = results[0].status === 200 ? a : b;
  expect(results.find(r => r.status === 409).body.error).toContain(winner.title);
  await check(a, winner === a ? 1 : 0);
  await check(b, winner === b ? 1 : 0);
});

test('date clash rolls back every student and the history entry, valid move updates all', async () => {
  const a = await create('2090-04-01');
  const b = await create('2090-04-02', { title: 'Reserved' });
  await join(students[0], a).expect(200);
  await join(students[1], a).expect(200);
  await join(students[1], b).expect(200);
  const move = date => call(owner, a.id, 'put', { date, title: 'Moved' });
  const rejected = await move('2090-04-02').expect(409);
  expect(rejected.body.error).toContain(b.title);
  expect((await Event.findById(a.id)).title).toBe(a.title);
  expect(await Registration.countDocuments({ event: a.id, eventDateKey: '2090-04-01' })).toBe(2);
  expect((await call(owner, a.id + '/history', 'get')).body).toHaveLength(0);
  await move('2090-04-03').expect(200);
  expect(await Registration.countDocuments({ event: a.id, eventDateKey: '2090-04-03' })).toBe(2);
});

test('team, past, non-student and capacity guards', async () => {
  const team = await create('2090-05-01', { participationType: 'team', minTeamSize: 2, maxTeamSize: 3 });
  await join(students[0], team).expect(400);
  await join(owner, team).expect(403);
  await join(students[0], await create('2000-01-01')).expect(409);
  const today = await create(Event.dateKey(new Date()));
  await join(students[0], today).expect(200);
  await join(students[1], today).expect(200);
  await call(owner, today.id, 'put', { title: today.title, date: today.eventDateKey, maxParticipants: 1 }).expect(409);
  await check(today, 2);
});

test('migration previews conflicts without writes, then converts a clean fixture exactly once', async () => {
  const events = connection.db.collection('events');
  const legacy = { date: new Date('2090-06-01'), title: 'Legacy', maxParticipants: 4, participants: [students[0]._id] };
  const { insertedId } = await events.insertOne({ ...legacy });
  const duplicate = await events.insertOne({ ...legacy, participants: [students[0]._id, students[0]._id] });
  const preview = await migrate(connection);
  expect(preview.conflicts.map(c => c.reason)).toEqual(expect.arrayContaining(['Date clash', 'Duplicate participant']));
  expect((await migrate(connection, true)).applied).toBe(false);
  expect(await Registration.countDocuments({ event: insertedId })).toBe(0);
  await events.updateOne({ _id: duplicate.insertedId }, { $set: { participants: [students[1]._id] } });
  expect(await migrate(connection)).toEqual({ events: 2, applied: false, conflicts: [] });
  expect((await events.findOne({ _id: insertedId })).participants).toHaveLength(1);
  expect((await migrate(connection, true)).applied).toBe(true);
  expect((await events.findOne({ _id: insertedId })).participants).toBeUndefined();
  await check({ id: insertedId }, 1);
  expect((await migrate(connection, true)).events).toBe(0);
});

test('migration archives cancelled participants without reserving their date', async () => {
  const events = connection.db.collection('events');
  const student = students[2];
  const { insertedId } = await events.insertOne({
    title: 'Old cancellation', date: new Date('2091-01-01'), maxParticipants: 2,
    status: 'cancelled', participants: [student._id], organizer: owner._id
  });
  const path = String(insertedId);
  await connection.model('EventHistory').create({
    event: insertedId, actor: owner._id, action: 'cancelled', changes: { status: { new: 'cancelled' } }
  });
  expect((await migrate(connection)).conflicts).toEqual([]);
  expect((await migrate(connection, true)).applied).toBe(true);
  await check({ id: insertedId }, 0);
  const roster = await call(owner, path + '/participants', 'get').expect(200);
  expect(roster.body[0].student.name).toBe(student.name);
  expect(roster.body[0].student.password).toBeUndefined();
  const history = await call(owner, path + '/history', 'get').expect(200);
  expect(history.body[0].roster).toBeUndefined();
  await join(student, await create('2091-01-01')).expect(200);
});
