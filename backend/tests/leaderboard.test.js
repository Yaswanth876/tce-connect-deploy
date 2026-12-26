/** @jest-environment ./tests/environment.js */
const { app, User, Event, Leaderboard, setClubEmails } = global.database;
const request = require('supertest');
const jwt = require('jsonwebtoken');

const tokens = {};
const users = {};

const individualEntries = [
  { position: 1, studentName: 'Ananya K', registerNumber: '22CS001', academicYear: '3rd Year' },
  { position: 2, studentName: 'Karthik R', registerNumber: '22CS014', academicYear: '3rd Year' },
  { position: 3, studentName: 'Meera S', registerNumber: '23CS042', academicYear: '2nd Year' },
];

const teamEntries = [
  {
    position: 1,
    teamName: 'Byte Wizards',
    members: [
      { name: 'Arun M', registerNumber: '22CS010', academicYear: '3rd Year' },
      { name: 'Divya P', registerNumber: '22CS011', academicYear: '3rd Year' },
    ],
  },
  {
    position: 2,
    teamName: 'Code Crafters',
    members: [
      { name: 'Surya V', registerNumber: '23IT005', academicYear: '2nd Year' },
      { name: 'Neha T', registerNumber: '23IT006', academicYear: '2nd Year' },
    ],
  },
  {
    position: 3,
    teamName: 'Algo Ninjas',
    members: [
      { name: 'Vikram S', registerNumber: '21EC020', academicYear: '4th Year' },
    ],
  },
];

async function call(method, path, role, status, body) {
  const query = request(app)[method]('/api/' + path);
  if (role) query.set('Authorization', 'Bearer ' + tokens[role]);
  if (body !== undefined) query.send(body);
  const response = await query.expect(status);
  expect(response.text).not.toMatch(/"password"/);
  expect(response.text).not.toMatch(/tokenHash/);
  return response.body;
}

function daysOffsetISO(days) {
  const d = new Date(Date.now() + days * 86400000);
  return d.toISOString();
}

beforeAll(async () => {
  await Promise.all([User.init(), Event.init(), Leaderboard.init()]);
  setClubEmails({
    CLUB_AI_ASSOCIATION_EMAIL: 'org1@student.tce.edu',
    CLUB_FORGE_EMAIL: 'org2@student.tce.edu',
  });

  const defs = [
    { key: 'org1', name: 'Org One', role: 'organizer', email: 'org1@student.tce.edu', clubName: 'AI Association' },
    { key: 'org2', name: 'Org Two', role: 'organizer', email: 'org2@student.tce.edu', clubName: 'FORGE Club' },
    { key: 'student', name: 'Student One', role: 'student', email: 'stu1@student.tce.edu', registerNumber: '22CS900' },
    { key: 'admin', name: 'Admin One', role: 'admin', email: 'admin@tce.edu' },
  ];

  for (const def of defs) {
    const user = await User.create({
      name: def.name,
      role: def.role,
      email: def.email,
      clubName: def.clubName || '',
      registerNumber: def.registerNumber,
      password: 'unused',
    });
    users[def.key] = user;
    tokens[def.key] = jwt.sign({ userId: user.id }, global.database.secret);
  }
});

beforeEach(async () => {
  await Leaderboard.deleteMany({});
  await Event.deleteMany({});
});

async function makeEvent(ownerKey, overrides = {}) {
  return Event.create({
    title: 'Sample Event',
    description: 'Description',
    date: new Date(daysOffsetISO(-5)),
    venue: 'Auditorium',
    type: 'technical',
    club: users[ownerKey].clubName,
    organizer: users[ownerKey]._id,
    participationType: 'solo',
    status: 'published',
    ...overrides,
  });
}

test('unauthenticated requests return 401', async () => {
  await call('get', 'leaderboards', null, 401);
  await call('get', 'leaderboards/mine', null, 401);
  await call('get', 'leaderboards/admin', null, 401);
  await call('post', 'leaderboards', null, 401, {});
});

test('students and admins have read-only access; only organizers can write', async () => {
  const pastEvent = await makeEvent('org1', { title: 'Quiz Finals' });
  const created = await call('post', 'leaderboards', 'org1', 201, {
    event: pastEvent.id,
    eventType: 'individual',
    status: 'published',
    entries: individualEntries,
    organizer: users.org2.id, // Must be ignored
    userId: users.org2.id,    // Must be ignored
    role: 'admin',            // Must be ignored
  });

  expect(created.organizer._id).toBe(users.org1.id);
  expect(created.status).toBe('published');

  for (const role of ['student', 'admin']) {
    await call('post', 'leaderboards', role, 403, {
      event: pastEvent.id,
      eventType: 'individual',
      status: 'draft',
      entries: [],
    });
    await call('put', 'leaderboards/' + created._id, role, 403, {
      entries: individualEntries,
    });
    await call('delete', 'leaderboards/' + created._id, role, 403);
    await call('get', 'leaderboards/mine', role, 403);
  }

  // Both student and admin can read published leaderboards
  const stuList = await call('get', 'leaderboards', 'student', 200);
  expect(stuList).toHaveLength(1);
  expect(stuList[0].event.title).toBe('Quiz Finals');
  expect(stuList[0].organizer.email).toBeUndefined();

  const adminList = await call('get', 'leaderboards', 'admin', 200);
  expect(adminList).toHaveLength(1);
  expect(adminList[0].organizer.email).toBe('org1@student.tce.edu');
});

test('only completed non-cancelled events are eligible', async () => {
  const futureEvent = await makeEvent('org1', { title: 'Upcoming Hack', date: new Date(daysOffsetISO(5)) });
  const todayEvent = await makeEvent('org1', { title: 'Today Seminar', date: new Date() });
  const cancelledEvent = await makeEvent('org1', { title: 'Cancelled Talk', status: 'cancelled' });

  for (const ev of [futureEvent, todayEvent, cancelledEvent]) {
    await call('post', 'leaderboards', 'org1', 409, {
      event: ev.id,
      eventType: 'individual',
      status: 'draft',
      entries: [],
    });
  }
});

test('organizers are strictly scoped to their own events and winners', async () => {
  const e1 = await makeEvent('org1', { title: 'AI Challenge' });
  const e2 = await makeEvent('org2', { title: 'Forge Buildathon' });

  // Cannot create leaderboard for another organizer's event
  await call('post', 'leaderboards', 'org1', 403, {
    event: e2.id,
    eventType: 'individual',
    status: 'draft',
    entries: [],
  });

  const lb1 = await call('post', 'leaderboards', 'org1', 201, {
    event: e1.id,
    eventType: 'individual',
    status: 'published',
    entries: individualEntries,
  });

  const lb2Draft = await call('post', 'leaderboards', 'org2', 201, {
    event: e2.id,
    eventType: 'team',
    status: 'draft',
    entries: [{ position: 1, teamName: 'Alpha', members: [{ name: 'A', registerNumber: '22IT001', academicYear: '2nd Year' }] }],
  });

  // Organizer /leaderboards returns ONLY their own published winners
  const org1Public = await call('get', 'leaderboards', 'org1', 200);
  expect(org1Public.map(r => r._id)).toEqual([lb1._id]);

  const org2Public = await call('get', 'leaderboards', 'org2', 200);
  expect(org2Public).toEqual([]);

  // Organizer cannot read, edit, or delete another organizer's leaderboard
  await call('get', 'leaderboards/' + lb2Draft._id, 'org1', 403);
  await call('put', 'leaderboards/' + lb2Draft._id, 'org1', 403, { status: 'published', entries: teamEntries });
  await call('delete', 'leaderboards/' + lb2Draft._id, 'org1', 403);

  // Student cannot see drafts
  await call('get', 'leaderboards/' + lb2Draft._id, 'student', 404);
  const stuList = await call('get', 'leaderboards', 'student', 200);
  expect(stuList.map(r => r._id)).toEqual([lb1._id]);

  // Admin can read both draft and published in /admin
  const adminAll = await call('get', 'leaderboards/admin', 'admin', 200);
  expect(adminAll).toHaveLength(2);
});

test('prevents duplicate leaderboards, duplicate positions, invalid years, and incomplete publishes', async () => {
  const ev = await makeEvent('org1', { title: 'Debugging Contest' });

  // Duplicate positions
  await call('post', 'leaderboards', 'org1', 400, {
    event: ev.id,
    eventType: 'individual',
    status: 'draft',
    entries: [
      { position: 1, studentName: 'A', registerNumber: '1', academicYear: '1st Year' },
      { position: 1, studentName: 'B', registerNumber: '2', academicYear: '1st Year' },
    ],
  });

  // Invalid academic year
  await call('post', 'leaderboards', 'org1', 400, {
    event: ev.id,
    eventType: 'individual',
    status: 'published',
    entries: [
      { position: 1, studentName: 'A', registerNumber: '1', academicYear: '99th Year' },
      individualEntries[1],
      individualEntries[2],
    ],
  });

  // Incomplete publish (only 2 winners)
  await call('post', 'leaderboards', 'org1', 400, {
    event: ev.id,
    eventType: 'individual',
    status: 'published',
    entries: individualEntries.slice(0, 2),
  });

  // Valid draft succeeds
  const draft = await call('post', 'leaderboards', 'org1', 201, {
    event: ev.id,
    eventType: 'individual',
    status: 'draft',
    entries: [individualEntries[0]],
  });
  expect(draft.status).toBe('draft');

  // Duplicate leaderboard for the same event returns 409
  await call('post', 'leaderboards', 'org1', 409, {
    event: ev.id,
    eventType: 'individual',
    status: 'draft',
    entries: [],
  });
});

test('supports full team leaderboard draft -> publish -> update -> delete lifecycle', async () => {
  const ev = await makeEvent('org1', {
    title: 'Hackathon 2026',
    participationType: 'team',
    minTeamSize: 2,
    maxTeamSize: 4,
  });

  const draft = await call('post', 'leaderboards', 'org1', 201, {
    event: ev.id,
    eventType: 'team',
    status: 'draft',
    entries: [teamEntries[0]],
  });
  expect(draft.status).toBe('draft');
  expect(draft.publishedAt).toBeNull();

  // Publishing without members fails
  await call('put', 'leaderboards/' + draft._id, 'org1', 400, {
    eventType: 'team',
    status: 'published',
    entries: [
      { position: 1, teamName: 'Empty Team', members: [] },
      teamEntries[1],
      teamEntries[2],
    ],
  });

  // Publishing with all 3 valid teams succeeds
  const published = await call('put', 'leaderboards/' + draft._id, 'org1', 200, {
    eventType: 'team',
    status: 'published',
    entries: teamEntries,
  });
  expect(published.status).toBe('published');
  expect(published.publishedAt).toBeTruthy();
  expect(published.entries).toHaveLength(3);
  expect(published.entries[0].teamName).toBe('Byte Wizards');
  expect(published.entries[0].members).toHaveLength(2);

  // Updating published results persists
  const updatedEntries = [...teamEntries];
  updatedEntries[0] = { ...updatedEntries[0], teamName: 'Byte Wizards Pro' };
  const updated = await call('put', 'leaderboards/' + draft._id, 'org1', 200, {
    eventType: 'team',
    status: 'published',
    entries: updatedEntries,
  });
  expect(updated.entries[0].teamName).toBe('Byte Wizards Pro');

  // Cannot delete with invalid ID
  await call('delete', 'leaderboards/not-an-id', 'org1', 400);

  // Delete removes only the leaderboard; Event remains intact
  await call('delete', 'leaderboards/' + draft._id, 'org1', 200);
  await call('get', 'leaderboards/' + draft._id, 'org1', 404);
  expect(await Event.findById(ev.id)).not.toBeNull();
});
