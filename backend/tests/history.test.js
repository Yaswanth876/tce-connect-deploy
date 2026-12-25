/** @jest-environment ./tests/environment.js */
const { app, User, connection, setClubEmails } = global.database;
const request = require('supertest');
const jwt = require('jsonwebtoken');
const tokens = {};
const poster = {
  filename: 'poster.png',
  mimeType: 'image/png',
  data: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
};
const input = { title: 'Robotics', date: '2030-01-01T18:30:00Z', type: 'technical', poster };

async function call(method, path, role, status, body) {
  const query = request(app)[method]('/api/' + path);
  if (role) query.set('Authorization', 'Bearer ' + tokens[role]);
  if (body) query.send(body);
  const response = await query.expect(status);
  expect(response.text).not.toMatch(/"password"/);
  return response.body;
}

beforeAll(async () => {
  await User.init();
  setClubEmails({
    CLUB_AI_ASSOCIATION_EMAIL: 'organizer@student.tce.edu',
    CLUB_FORGE_EMAIL: 'other@student.tce.edu',
  });
  for (const name of ['organizer', 'other', 'student', 'admin']) {
    const user = await User.create({
      name, role: name === 'other' ? 'organizer' : name,
      email: name + '@student.tce.edu', registerNumber: name, password: 'unused'
    });
    tokens[name] = jwt.sign({ userId: user.id }, global.database.secret);
  }
});

test('team sizes, IST midnight, server-owned fields and newest-first listing', async () => {
  const team = { ...input, participationType: 'team' };
  for (const [minTeamSize, maxTeamSize] of [[1, 3], [3, 2], [2, undefined], [2.5, 4]]) {
    await call('post', 'events', 'organizer', 400, { ...team, minTeamSize, maxTeamSize });
  }
  const first = await call('post', 'events', 'organizer', 201, { ...team, minTeamSize: 2, maxTeamSize: 3 });
  expect(first.eventDateKey).toBe('2030-01-02');
  const second = await call('post', 'events', 'organizer', 201, {
    ...input, date: '2030-01-01T18:29:59Z', status: 'cancelled', eventDateKey: 'ignored'
  });
  expect(second).toMatchObject({ status: 'published', participationType: 'solo', eventDateKey: '2030-01-01' });
  const mine = await call('get', 'events/mine', 'organizer', 200);
  expect(mine.map(e => e._id)).toEqual([second._id, first._id]);
  expect(await call('get', 'events/mine', 'other', 200)).toEqual([]);
  await call('get', 'events/mine', 'student', 403);
  await call('put', 'events/' + first._id, 'organizer', 400, { ...team, maxTeamSize: 1 });
});

test.each(['admin', 'organizer'])('%s cancellation retains the roster and full timeline', async actor => {
  const event = await call('post', 'events', 'organizer', 201, input);
  const path = 'events/' + event._id;
  await call('post', path + '/register', 'student', 200);
  for (const endpoint of ['/history', '/participants']) {
    await call('get', path + endpoint, null, 401);
    for (const role of ['other', 'student']) await call('get', path + endpoint, role, 403);
  }
  await call('delete', path, 'other', 403);
  await call('put', path, 'other', 403, input);
  await call('put', path, 'organizer', 200, { ...input, title: 'Revised' });
  const cancel = actor === 'admin' ? 'admin/' + path : path;
  await call('delete', cancel, actor, 200);
  await call('delete', cancel, actor, 409);
  await call('put', path, 'organizer', 409, input);
  await call('post', path + '/register', 'student', 409);
  await call('delete', path + '/register', 'student', 409);
  expect((await call('get', 'events', null, 200)).some(e => e._id === event._id)).toBe(false);
  await call('get', path, null, 404);
  expect((await call('get', path, 'student', 200)).status).toBe('cancelled');
  const registrations = await call('get', 'users/me/events', 'student', 200);
  expect(registrations.find(e => e._id === event._id).status).toBe('cancelled');
  const mine = await call('get', 'events/mine', 'organizer', 200);
  expect(mine.find(e => e._id === event._id)).toMatchObject({ registrationCount: 1, teamCount: 0, status: 'cancelled' });
  for (const viewer of ['organizer', 'admin']) {
    const history = await call('get', path + '/history', viewer, 200);
    expect(history.map(h => h.action)).toEqual(['cancelled', 'updated', 'created']);
    expect(history[0].actor.role).toBe(actor);
    expect(history[0].changes.status).toEqual({ old: 'published', new: 'cancelled' });
    expect(history[1].changes.title).toEqual({ old: input.title, new: 'Revised' });
    const roster = await call('get', path + '/participants', viewer, 200);
    expect(roster[0].student.name).toBe('student');
  }
});

test('legacy events display the local date without inventing history', async () => {
  const owner = await User.findOne({ role: 'organizer', name: 'organizer' });
  const { insertedId } = await connection.db.collection('events').insertOne({
    title: 'Legacy', organizer: owner._id, date: new Date(input.date)
  });
  const path = 'events/' + insertedId;
  expect(await call('get', path, null, 200)).toMatchObject({ eventDateKey: '2030-01-02', status: 'published' });
  expect(await call('get', path + '/history', 'organizer', 200)).toEqual([]);
});

test('a failed timeline write rolls back the event edit', async () => {
  const event = await call('post', 'events', 'organizer', 201, input);
  const path = 'events/' + event._id;
  const history = connection.model('EventHistory');
  const failure = jest.spyOn(history.prototype, 'save').mockRejectedValueOnce(new Error('Test write failure'));
  try {
    await call('put', path, 'organizer', 500, { ...input, title: 'Uncommitted' });
  } finally {
    failure.mockRestore();
  }
  expect((await call('get', path, null, 200)).title).toBe(input.title);
  expect(await call('get', path + '/history', 'organizer', 200)).toHaveLength(1);
});
