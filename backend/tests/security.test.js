/** @jest-environment ./tests/environment.js */
const { app, User, report, connection, setClubEmails } = global.database;
const request = require('supertest');
const bcrypt = require('bcryptjs');
const { randomBytes } = require('crypto');
jest.setTimeout(180000);
const password = randomBytes(16).toString('hex');
const student = { name: 'Test', email: ' Test@student.tce.edu ', registerNumber: 'R1', password };
const staff = { name: 'Staff', email: 'staff@tce.edu', password };
const poster = {
  filename: 'poster.png',
  mimeType: 'image/png',
  data: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
};
const event = { title: 'Workshop', date: '2030-01-01', type: 'technical', poster };
let admin, learner, organizer;

async function api(method, path, status, token, body) {
  const call = request(app)[method]('/api/' + path);
  if (token) call.set('Authorization', 'Bearer ' + token);
  if (body) call.send(body);
  const response = await call.expect(status);
  expect(response.text).not.toMatch(/"password"\s*:|\$2[aby]\$/i);
  if (status >= 400) expect(response.body.error).toBeTruthy();
  return response.body;
}

beforeAll(async () => {
  await User.init();
  setClubEmails({
    CLUB_AI_ASSOCIATION_EMAIL: staff.email,
    CLUB_FORGE_EMAIL: 'alpha@tce.edu',
    CLUB_DATA_INTELLIGENCE_EMAIL: 'beta@tce.edu',
  });
  const email = 'admin@example.org';
  await User.create({ name: 'Admin', email, role: 'admin', password: await bcrypt.hash(password, 4) });
  admin = (await api('post', 'admin/login', 200, null, { email, password })).token;
  await api('post', 'users/register', 201, null, { ...student, role: 'admin' });
  learner = (await api('post', 'users/login', 200, null, student)).token;
  const created = await api('post', 'admin/organizers', 201, admin, { ...staff, role: 'admin' });
  expect(created.role).toBe('organizer');
  organizer = (await api('post', 'users/login', 200, null, staff)).token;
});


test('active clubs count distinct organizer assignments including email mappings', async () => {
  const count = async () => (await api('get', 'admin/analytics', 200, admin)).stats.activeClubs;
  const create = (id, clubName) => api('post', 'admin/organizers', 201, admin, {
    ...staff, email: id + '@tce.edu', clubName
  });
  const remove = user => api('delete', 'admin/organizers/' + user._id, 200, admin);
  expect(await count()).toBe(1); // Staff maps to AI Association.
  const unassigned = await create('unassigned', '   ');
  const mappedDuplicate = await create('mappedduplicate', 'AI Association');
  expect(await count()).toBe(1);
  const first = await create('firstclub', 'Design Club');
  expect(await count()).toBe(2);
  const second = await create('secondclub', '  DESIGN   club ');
  expect(await count()).toBe(2);
  await remove(first);
  expect(await count()).toBe(2);
  await remove(second);
  expect(await count()).toBe(1);
  await remove(unassigned);
  await remove(mappedDuplicate);
});

test('student signups enforce domain, normalized unique email and register number', async () => {
  await api('post', 'users/register', 400, null, staff);
  await api('post', 'users/register', 400, null, { ...student, email: staff.email });
  await api('post', 'users/register', 400, null, { ...student, registerNumber: ' ' });
  await api('post', 'users/register', 409, null, { ...student, email: 'test@student.tce.edu', registerNumber: 'R2' });
  const other = { ...student, email: 'other@student.tce.edu', role: 'organizer' };
  await api('post', 'users/register', 409, null, other);
  await api('post', 'users/register', 201, null, { ...other, registerNumber: 'R2' });
  expect((await api('post', 'users/login', 200, null, other)).user.role).toBe('student');
  expect(await api('get', 'users/me', 200, learner)).toMatchObject({ role: 'student', email: 'test@student.tce.edu' });
});

test('profile accepts only personal fields', async () => {
  for (const patch of [{ role: 'admin' }, { role: 'organizer' }, { email: staff.email }, { registerNumber: 'R9' }, { $set: { role: 'admin' } }, { password }]) {
    await api('put', 'users/me', 400, learner, patch);
  }
  expect(await api('put', 'users/me', 200, learner, { name: 'Student', year: '1', department: 'CS' }))
    .toMatchObject({ name: 'Student', role: 'student' });
});

test('admin privileges and organizer-only publishing', async () => {
  for (const token of [null, learner, organizer]) {
    const status = token ? 403 : 401;
    await api('get', 'users', status, token);
    await api('post', 'clubs', status, token, { name: 'Club' });
    await api('post', 'admin/organizers', status, token, staff);
  }
  await api('post', 'events', 403, learner, event);
  await api('post', 'events', 403, admin, event);
  await api('post', 'clubs', 201, admin, { name: 'Club' });
  await api('post', 'admin/organizers', 409, admin, staff);
  await api('get', 'users', 200, admin);
});

test('event reads and writes hide participants and show personal registration state', async () => {
  const created = await api('post', 'events', 201, organizer, { ...event, organizer: 'ignored' });
  const path = 'events/' + created._id;
  await api('put', path, 200, organizer, event);
  expect(await api('get', path, 200, learner)).toMatchObject({ isRegistered: false });
  await api('post', path + '/register', 200, learner);
  for (const result of [(await api('get', 'events', 200))[0], await api('get', path, 200)]) {
    expect(result.participantCount).toBe(1);
    expect(result).not.toHaveProperty('participants');
    expect(result).not.toHaveProperty('isRegistered');
  }
  for (const route of ['users/me/events', 'events']) {
    expect((await api('get', route, 200, learner))[0].isRegistered).toBe(true);
  }
  for (const route of ['analytics', 'events', 'users']) await api('get', 'admin/' + route, 200, admin);
  await api('delete', path + '/register', 200, learner);
});

test('duplicate report checks legacy values without changing records', async () => {
  const users = connection.db.collection('legacy');
  await users.insertMany([{ email: 'A@example.org', registerNumber: ' R' }, { email: ' a@example.org ', registerNumber: 'R' }]);
  const before = await users.find().toArray();
  const result = await report(users);
  expect(result.email[0].count).toBe(2);
  expect(result.registerNumber[0].count).toBe(2);
  expect(await users.find().toArray()).toEqual(before);
});

test('legacy mixed-case emails remain usable and cannot be claimed again', async () => {
  const email = 'Legacy@student.tce.edu';
  await User.collection.insertOne({
    name: 'Legacy', role: 'student', registerNumber: 'R30', email,
    password: await bcrypt.hash(password, 4)
  });
  await api('post', 'users/login', 200, null, { email: email.toLowerCase(), password });
  await api('post', 'users/register', 409, null, { ...student, email, registerNumber: 'R31' });
});

test('revoked database roles override existing tokens', async () => {
  const email = 'temporary@example.org';
  await api('post', 'admin/organizers', 201, admin, { ...staff, email });
  const { token } = await api('post', 'users/login', 200, null, { email, password });
  await User.deleteOne({ email });
  await api('post', 'events', 401, token, event);
});

test('password change returns only a confirmation and updates login', async () => {
  const email = 'change@student.tce.edu';
  await api('post', 'users/register', 201, null, { ...student, email, registerNumber: 'R50' });
  const { token } = await api('post', 'users/login', 200, null, { email, password });
  const newPassword = randomBytes(16).toString('hex');
  await api('put', 'users/me/password', 200, token, { currentPassword: password, newPassword });
  await api('post', 'users/login', 200, null, { email, password: newPassword });
});

test('shared login ignores role and identity overrides, admin sign-in stays separate', async () => {
  const credentials = { email: student.email, password, role: 'organizer', userId: 'ignored' };
  const session = await api('post', 'users/login', 200, null, credentials);
  expect(session.user.role).toBe('student');
  await api('get', 'events/mine', 403, session.token);
  await api('post', 'admin/login', 403, null, { ...staff, role: 'admin' });
  await api('post', 'admin/login', 401, null, { ...staff, password: 'wrong' });
  await api('post', 'users/login', 403, null, { email: 'admin@example.org', password });
  await api('post', 'admin/organizers', 401, null, staff);
  await api('post', 'admin/organizers', 403, organizer, staff);
});

test('two admin-created organizers sign in through the shared route and manage only their events', async () => {
  const sessions = [];
  for (const prefix of ['alpha', 'beta']) {
    const email = prefix + '@tce.edu';
    const account = await api('post', 'admin/organizers', 201, admin, { name: prefix, email, password });
    const session = await api('post', 'users/login', 200, null, {
      email: email.toUpperCase(), password, role: 'student', userId: 'ignored'
    });
    expect(session.user).toMatchObject({ id: account._id, role: 'organizer' });
    sessions.push(session);
  }

  const [alpha, beta] = sessions;
  const own = await api('post', 'events', 201, alpha.token, { ...event, organizer: beta.user.id });
  const other = await api('post', 'events', 201, beta.token, event);
  for (const [viewer, allowed, denied] of [[alpha, own, other], [beta, other, own]]) {
    const mine = await api('get', 'events/mine?organizer=' + denied.organizer, 200, viewer.token);
    expect(mine.map(item => item._id)).toEqual([allowed._id]);
    for (const suffix of ['/history', '/participants']) {
      await api('get', 'events/' + allowed._id + suffix, 200, viewer.token);
      await api('get', 'events/' + denied._id + suffix, 403, viewer.token);
    }
    await api('put', 'events/' + denied._id, 403, viewer.token, event);
    await api('delete', 'events/' + denied._id, 403, viewer.token);
  }
  await api('put', 'events/' + own._id, 200, alpha.token, { ...event, title: 'Updated workshop' });
  await api('delete', 'events/' + own._id, 200, alpha.token);
  await api('get', 'events/' + own._id, 404, beta.token);

  // A previously issued session must lose privileges immediately on a database role change.
  await User.updateOne({ _id: beta.user.id }, { $set: { role: 'student', registerNumber: 'R-BETA' } });
  await api('get', 'events/mine', 403, beta.token);
  await api('get', 'events/' + other._id + '/history', 403, beta.token);
  await api('delete', 'events/' + other._id, 403, beta.token);
});

test('organizer clubName authorizes /my-club and event creation, propagates to login and analytics, and admin can delete organizers', async () => {
  const clubEmail = 'club.lead@tce.edu';
  const created = await api('post', 'admin/organizers', 201, admin, {
    name: 'Club Lead',
    email: clubEmail,
    password,
    department: 'CSE',
    clubName: 'AI Consortium'
  });
  expect(created.clubName).toBe('AI Consortium');

  const session = await api('post', 'users/login', 200, null, { email: clubEmail, password });
  expect(session.user.clubName).toBe('AI Consortium');
  expect((await api('get', 'users/me', 200, session.token)).clubName).toBe('AI Consortium');

  const analytics = await api('get', 'admin/analytics', 200, admin);
  expect(analytics.organizers.find(o => o._id === created._id)).toMatchObject({
    name: 'Club Lead',
    clubName: 'AI Consortium'
  });

  // Admin-assigned clubName authorizes /my-club and auto-assigns event.club (ignoring body spoofing).
  expect(await api('get', 'events/my-club', 200, session.token)).toEqual({
    club: 'AI Consortium',
    email: clubEmail
  });
  const clubEvent = await api('post', 'events', 201, session.token, { ...event, club: 'Spoofed Club' });
  expect(clubEvent.club).toBe('AI Consortium');

  // Non-admins cannot delete organizers; invalid IDs return 400; non-organizers return 404.
  await api('delete', 'admin/organizers/' + created._id, 401);
  await api('delete', 'admin/organizers/' + created._id, 403, learner);
  await api('delete', 'admin/organizers/' + created._id, 403, organizer);
  await api('delete', 'admin/organizers/not-an-id', 400, admin);
  const studentRecord = await User.byEmail(student.email);
  await api('delete', 'admin/organizers/' + studentRecord.id, 404, admin);

  await api('delete', 'admin/organizers/' + created._id, 200, admin);
  await api('delete', 'admin/organizers/' + created._id, 404, admin);

  const afterAnalytics = await api('get', 'admin/analytics', 200, admin);
  expect(afterAnalytics.organizers.some(o => o._id === created._id)).toBe(false);

  // Deleted organizer tokens are immediately invalid, while existing events remain readable.
  await api('get', 'events/mine', 401, session.token);
  expect((await api('get', 'events/' + clubEvent._id, 200)).title).toBe(event.title);
});
