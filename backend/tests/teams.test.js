/** @jest-environment ./tests/environment.js */
const { app, User, connection, secret, mailer, setClubEmails } = global.database;
const jwt = require('jsonwebtoken');
const request = require('supertest');
const { createHash } = require('crypto');
const Event = connection.model('Event');
const Team = connection.model('Team');
const Invite = connection.model('Invite');
const Registration = connection.model('Registration');
const Limit = connection.model('InviteLimit');
let users, owner, server, outbox, send;
jest.setTimeout(60000);

beforeAll(async () => {
  await Promise.all([User.init(), Invite.init(), Registration.init(), Team.init(), Limit.init()]);
  setClubEmails({ CLUB_AI_ASSOCIATION_EMAIL: 'owner@example.org' });
  users = await User.insertMany(Array.from({ length: 6 }, (_, i) => ({
    name: 'Student ' + i, email: 'student' + i + '@student.tce.edu', registerNumber: String(i), password: 'unused'
  })));
  owner = await User.create({ role: 'organizer', name: 'Owner', email: 'owner@example.org', password: 'unused' });
  server = app.listen(0, '127.0.0.1');
});

beforeEach(async () => {
  for (const model of [Invite, Registration, Team, Limit, Event]) await model.deleteMany({});
  outbox = [];
  send = jest.spyOn(mailer, 'send').mockImplementation(async message => {
    outbox.push(message);
    return 'console';
  });
});

afterEach(() => { send.mockRestore(); });
afterAll(() => server.close());

function event(options = {}) {
  return Event.create({ title: 'Robotics <Final>', organizer: owner._id, date: '2090-01-01',
    participationType: 'team', minTeamSize: 2, maxTeamSize: 3, maxParticipants: 8, ...options });
}
async function api(user, path, body, method = 'post', status = 200) {
  const call = request(server)[method]('/api/' + path);
  if (user) call.set('Authorization', 'Bearer ' + jwt.sign({ userId: user.id }, secret));
  if (body) call.send(body);
  const res = await call;
  expect({ status: res.status, error: res.status === status ? undefined : res.body.error })
    .toEqual({ status, error: undefined });
  expect(res.text).not.toMatch(/tokenHash|"token"|password|[a-f0-9]{64}/);
  return res.body;
}
const create = (e, i = 0, status = 201) =>
  api(users[i], 'events/' + e.id + '/teams', { name: '<Team & Friends>', leader: users[5].id }, 'post', status);
const invite = (team, email, status = 201, i = 0) =>
  api(users[i], 'teams/' + team._id + '/invites', { email }, 'post', status);
const respond = (i, token, status = 200, action = 'accept') =>
  api(users[i], 'invites/' + action, { token }, 'post', status);
const link = (index = -1) => outbox.at(index).htmlContent.match(/token=([a-f0-9]{64})/)[1];
const mine = (e, i) => api(users[i], 'events/' + e.id + '/teams/me', null, 'get');

test('leader takes a seat, invite is hashed, escaped, sent after commit and single use', async () => {
  const e = await event();
  const team = await create(e);
  expect(team).toMatchObject({ leader: users[0].id, memberCount: 1, status: 'Incomplete' });
  const item = await invite(team, ' STUDENT1@STUDENT.TCE.EDU ');
  const token = link();
  expect(outbox[0].htmlContent).toContain('&lt;Team &amp; Friends&gt;');
  expect(outbox[0].htmlContent).toContain('Robotics &lt;Final&gt;');
  const stored = await Invite.findById(item._id).select('+tokenHash');
  expect(stored.tokenHash).toBe(createHash('sha256').update(token).digest('hex'));
  expect(stored.expiresAt.getTime() - Date.now()).toBeGreaterThan(71 * 3600000);
  expect(stored.expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(72 * 3600000);
  await request(server).get('/api/invites/accept').expect(404);
  await respond(2, token, 403);
  expect(await Registration.countDocuments()).toBe(1);
  expect((await respond(1, token)).status).toBe('Complete');
  await respond(1, token, 409);
  expect((await mine(e, 1)).invites).toBeUndefined();
  expect((await mine(e, 0)).invites[0].status).toBe('accepted');
  expect((await Event.findById(e.id)).seatsTaken).toBe(2);
});

test('cannot create or join a second team or receive another same-day invite', async () => {
  const e = await event();
  const a = await create(e);
  const b = await create(e, 1);
  await invite(b, users[2].email, 201, 1);
  const old = link();
  await invite(a, users[2].email);
  await respond(2, link());
  await respond(2, old, 409);
  await create(e, 2, 409);
  await invite(b, users[2].email, 409, 1);
  const other = await event();
  await create(other, 2, 409);
  const c = await create(other, 3);
  await invite(c, users[2].email, 409, 3);
  expect(await Team.countDocuments({ event: e.id })).toBe(2);
  expect((await Event.findById(e.id)).seatsTaken).toBe(3);
});

test.each([[2, 5], [4, 2]])('last place is atomic with team limit %i and seat limit %i', async (maxTeamSize, maxParticipants) => {
  const e = await event({ maxTeamSize, maxParticipants });
  const team = await create(e);
  await invite(team, users[1].email);
  await invite(team, users[2].email);
  const results = await Promise.all([1, 2].map(i => request(server).post('/api/invites/accept')
    .set('Authorization', 'Bearer ' + jwt.sign({ userId: users[i].id }, secret))
    .send({ token: link(i - 1) })));
  expect(results.map(result => result.status).sort()).toEqual([200, 409]);
  expect(await Registration.countDocuments()).toBe(2);
  expect((await Team.findById(team._id)).memberCount).toBe(2);
  expect((await Event.findById(e.id)).seatsTaken).toBe(2);
  expect(await Invite.countDocuments({ status: 'accepted' })).toBe(1);
  await invite(team, users[3].email, 409);
});

test('student and leader permissions, college address, self and pending uniqueness', async () => {
  const e = await event();
  const path = 'events/' + e.id + '/teams';
  await api(null, path, {}, 'post', 401);
  await api(owner, path, {}, 'post', 403);
  const team = await create(e);
  await invite(team, users[0].email, 400);
  await invite(team, 'outside@example.org', 400);
  await invite(team, users[1].email, 403, 2);
  const first = await invite(team, users[1].email);
  await invite(team, users[1].email, 409);
  await api(users[1], 'invites/' + first._id + '/resend', {}, 'post', 403);
  await api(users[1], 'invites/' + first._id, null, 'delete', 403);
  await api(users[1], 'teams/' + team._id, null, 'delete', 403);
  expect(outbox).toHaveLength(1);
});

test('failure is visible after commit, resend rotates token, decline and revoke close invitations', async () => {
  const team = await create(await event());
  let committed;
  send.mockImplementationOnce(async msg => {
    committed = await Invite.countDocuments({ status: 'pending' });
    outbox.push(msg);
    throw new Error('Provider offline');
  });
  const failed = await invite(team, users[1].email);
  expect(committed).toBe(1);
  expect(failed).toMatchObject({ canResend: true, deliveryStatus: 'failed' });
  const old = link();
  const resent = await api(users[0], 'invites/' + failed._id + '/resend');
  expect(resent.deliveryStatus).toBe('console');
  await respond(1, old, 404);
  await respond(1, link(), 200, 'decline');
  await respond(1, link(), 409);
  const next = await invite(team, users[1].email);
  await api(users[0], 'invites/' + next._id, null, 'delete');
  await respond(1, link(), 409);
});

test('expiry capped at Kolkata midnight, expired links rejected', async () => {
  const tomorrow = Event.dateKey(new Date(Date.now() + 86400000));
  const team = await create(await event({ date: tomorrow }));
  const item = await invite(team, users[1].email);
  expect(item.expiresAt).toBe(new Date(tomorrow + 'T00:00:00+05:30').toISOString());
  await Invite.updateOne({ _id: item._id }, { expiresAt: new Date(0) });
  await respond(1, link(), 409);
  const next = await api(users[0], 'invites/' + item._id + '/resend');
  expect(next.status).toBe('pending');
  await respond(1, link());
});

test('rolling limit covers resends and different teams', async () => {
  const a = await create(await event());
  const b = await create(await event({ date: '2090-01-02' }));
  const item = await invite(a, users[1].email);
  for (let i = 1; i < 10; i++) await api(users[0], 'invites/' + item._id + '/resend');
  await invite(b, users[2].email, 429);
  expect(outbox).toHaveLength(10);
  await Limit.updateOne({ _id: users[0].id }, { sends: [new Date(0)] });
  await invite(b, users[2].email);
});

test('leave, organizer views and leader cancellation release the entire team and notify members', async () => {
  const e = await event();
  const team = await create(e);
  const path = 'teams/' + team._id;
  await invite(team, users[1].email);
  await respond(1, link());
  await api(users[1], path + '/members/me', null, 'delete');
  expect((await mine(e, 0)).team.status).toBe('Incomplete');
  expect((await api(owner, 'events/mine', null, 'get'))[0].teamCount).toBe(1);
  const rows = await api(owner, 'events/' + e.id + '/participants', null, 'get');
  expect(rows[0].team.status).toBe('Incomplete');
  await invite(team, users[2].email);
  await respond(2, link());
  await invite(team, users[3].email);
  const pending = link();
  await api(users[0], 'events/' + e.id + '/register', null, 'delete');
  expect(outbox.at(-1).to).toBe(users[2].email);
  await respond(3, pending, 409);
  expect(await Team.countDocuments()).toBe(0);
  expect(await Registration.countDocuments()).toBe(0);
  expect((await Event.findById(e.id)).seatsTaken).toBe(0);
});

test('cancelling the event revokes pending invites and archives team status', async () => {
  const e = await event();
  const team = await create(e);
  await invite(team, users[1].email);
  await api(owner, 'events/' + e.id, null, 'delete');
  await respond(1, link(), 409);
  const rows = await api(owner, 'events/' + e.id + '/participants', null, 'get');
  expect(rows[0].team.status).toBe('Incomplete');
  expect(await Registration.countDocuments()).toBe(0);
});

test('Brevo transport sends HTTPS with one recipient and reports provider errors', async () => {
  send.mockRestore();
  const message = { to: 'test@example.org', subject: 'Test', htmlContent: '<p>Sample</p>' };
  const transport = jest.fn().mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ ok: false });
  expect(await global.database.sendTestMessage(message, transport)).toBe('sent');
  const [url, options] = transport.mock.calls[0];
  expect(url).toBe('https://api.brevo.com/v3/smtp/email');
  expect(options.method).toBe('POST');
  expect(options.headers['api-key']).toBeTruthy();
  expect(JSON.parse(options.body)).toMatchObject({
    sender: { email: 'sender@example.org' }, to: [{ email: message.to }], htmlContent: message.htmlContent
  });
  await expect(global.database.sendTestMessage(message, transport)).rejects.toThrow('rejected');
});

test('date moves shorten pending expiry, and a moved event cannot reopen an expired link', async () => {
  const e = await event();
  const team = await create(e);
  const item = await invite(team, users[1].email);
  const tomorrow = Event.dateKey(new Date(Date.now() + 86400000));
  await api(owner, 'events/' + e.id, { date: tomorrow, title: e.title }, 'put');
  await api(owner, 'events/' + e.id, { date: '2090-01-03', title: e.title }, 'put');
  expect((await Invite.findById(item._id)).expiresAt.toISOString())
    .toBe(new Date(tomorrow + 'T00:00:00+05:30').toISOString());
});

test('two attempts with the same link cannot both succeed', async () => {
  const team = await create(await event());
  await invite(team, users[1].email);
  const token = link();
  const results = await Promise.all([1, 2].map(() => request(server).post('/api/invites/accept')
    .set('Authorization', 'Bearer ' + jwt.sign({ userId: users[1].id }, secret)).send({ token })));
  expect(results.map(r => r.status).sort()).toEqual([200, 409]);
  expect((await Team.findById(team._id)).memberCount).toBe(2);
  expect(await Registration.countDocuments()).toBe(2);
});

test('team delete releases all seats, including when a notification fails', async () => {
  const e = await event();
  const team = await create(e);
  await invite(team, users[1].email);
  await respond(1, link());
  send.mockRejectedValueOnce(new Error('Simulated delivery failure'));
  const result = await api(users[0], 'teams/' + team._id, null, 'delete');
  expect(result.failedEmails).toBe(1);
  expect((await Event.findById(e.id)).seatsTaken).toBe(0);
  expect(await Registration.countDocuments()).toBe(0);
});
