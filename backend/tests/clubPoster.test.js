/** @jest-environment ./tests/environment.js */
const { app, User, connection } = global.database;
const request = require('supertest');
const jwt = require('jsonwebtoken');

const VALID_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);
const VALID_PNG_DATA_URL = `data:image/png;base64,${VALID_PNG_BUFFER.toString('base64')}`;
// Minimal valid JPEG SOI + APP0 header bytes for signature testing
const VALID_JPEG_BUFFER = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
  0x01, 0x01, 0x00, 0x48, 0x00, 0x48, 0x00, 0x00, 0xff, 0xd9,
]);
const VALID_JPEG_DATA_URL = `data:image/jpeg;base64,${VALID_JPEG_BUFFER.toString('base64')}`;

const CLUB_EMAILS = {
  ai: 'ai.lead@example.org',
  forge: 'forge.lead@example.org',
  di: 'di.lead@example.org',
  unauthorized: 'outside.club@example.org',
};

const tokens = {};
const baseEvent = {
  title: 'Campus Event',
  description: 'Event description',
  date: '2030-05-10',
  venue: 'Main Auditorium',
  type: 'technical',
  poster: {
    filename: 'event-poster.png',
    mimeType: 'image/png',
    data: VALID_PNG_DATA_URL,
  },
};

function auth(roleOrKey) {
  return roleOrKey ? { Authorization: 'Bearer ' + tokens[roleOrKey] } : {};
}

beforeAll(async () => {
  await User.init();
  process.env.CLUB_AI_ASSOCIATION_EMAIL = ` ${CLUB_EMAILS.ai.toUpperCase()} `;
  process.env.CLUB_FORGE_EMAIL = CLUB_EMAILS.forge;
  process.env.CLUB_DATA_INTELLIGENCE_EMAIL = CLUB_EMAILS.di;

  const accounts = [
    ['ai', CLUB_EMAILS.ai, 'organizer'],
    ['forge', CLUB_EMAILS.forge, 'organizer'],
    ['di', CLUB_EMAILS.di, 'organizer'],
    ['unauthorized', CLUB_EMAILS.unauthorized, 'organizer'],
    ['student', 'poster.student@student.tce.edu', 'student'],
  ];

  for (const [key, email, role] of accounts) {
    const user = await User.create({
      name: key,
      email,
      role,
      password: 'unused',
      ...(role === 'student' ? { registerNumber: 'POSTER-S1' } : {}),
    });
    tokens[key] = jwt.sign({ userId: user.id }, global.database.secret);
  }
});

afterAll(() => {
  delete process.env.CLUB_AI_ASSOCIATION_EMAIL;
  delete process.env.CLUB_FORGE_EMAIL;
  delete process.env.CLUB_DATA_INTELLIGENCE_EMAIL;
});

test('all three authorized club emails auto-assign the right club and ignore body spoofing', async () => {
  const cases = [
    ['ai', 'AI Association', 'FORGE Club'],
    ['forge', 'FORGE Club', 'Data Intelligence Club'],
    ['di', 'Data Intelligence Club', 'AI Association'],
  ];

  for (const [key, expectedClub, spoofedClub] of cases) {
    const clubRes = await request(app)
      .get('/api/events/my-club')
      .set(auth(key))
      .expect(200);
    expect(clubRes.body).toEqual({ club: expectedClub, email: CLUB_EMAILS[key] });

    const created = await request(app)
      .post('/api/events')
      .set(auth(key))
      .send({ ...baseEvent, title: `${expectedClub} Event`, club: spoofedClub })
      .expect(201);
    expect(created.body.club).toBe(expectedClub);
    expect(created.body.posterUrl).toMatch(/^\/api\/events\/posters\/[a-f0-9]{24}$/i);
    expect(created.body).not.toHaveProperty('posterFileId');

    const updated = await request(app)
      .put(`/api/events/${created.body._id}`)
      .set(auth(key))
      .send({
        title: `${expectedClub} Updated`,
        date: baseEvent.date,
        type: 'non-technical',
        club: spoofedClub,
      })
      .expect(200);
    expect(updated.body.club).toBe(expectedClub);
    expect(updated.body.type).toBe('non-technical');
    expect(updated.body.posterUrl).toBe(created.body.posterUrl);
  }
});

test('unauthorized organizer email and unconfigured env vars are blocked with 403', async () => {
  await request(app).get('/api/events/my-club').set(auth('student')).expect(403);
  await request(app).get('/api/events/my-club').set(auth('unauthorized')).expect(403);
  await request(app)
    .post('/api/events')
    .set(auth('unauthorized'))
    .send(baseEvent)
    .expect(403);

  const saved = process.env.CLUB_AI_ASSOCIATION_EMAIL;
  delete process.env.CLUB_AI_ASSOCIATION_EMAIL;
  try {
    await request(app).get('/api/events/my-club').set(auth('ai')).expect(403);
    await request(app).post('/api/events').set(auth('ai')).send(baseEvent).expect(403);
  } finally {
    process.env.CLUB_AI_ASSOCIATION_EMAIL = saved;
  }
});

test('event type is mandatory and accepts only technical or non-technical', async () => {
  for (const invalidType of [undefined, '', 'cultural', 'sports', 'workshop']) {
    const payload = { ...baseEvent };
    if (invalidType === undefined) delete payload.type;
    else payload.type = invalidType;
    await request(app).post('/api/events').set(auth('ai')).send(payload).expect(400);
  }

  const tech = await request(app)
    .post('/api/events')
    .set(auth('ai'))
    .send({ ...baseEvent, type: 'Technical' })
    .expect(201);
  expect(tech.body.type).toBe('technical');

  const nonTech = await request(app)
    .post('/api/events')
    .set(auth('forge'))
    .send({ ...baseEvent, type: 'Non-Technical' })
    .expect(201);
  expect(nonTech.body.type).toBe('non-technical');

  await request(app)
    .put(`/api/events/${tech.body._id}`)
    .set(auth('ai'))
    .send({ title: 'Bad type', date: baseEvent.date, type: 'cultural' })
    .expect(400);
});

test('poster upload validates requirement, file type, signature, size, and persists in GridFS', async () => {
  // Missing poster on create
  const withoutPoster = { ...baseEvent };
  delete withoutPoster.poster;
  await request(app).post('/api/events').set(auth('ai')).send(withoutPoster).expect(400);

  // Unsupported MIME / extension
  await request(app)
    .post('/api/events')
    .set(auth('ai'))
    .send({
      ...baseEvent,
      poster: {
        filename: 'poster.gif',
        mimeType: 'image/gif',
        data: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
      },
    })
    .expect(400);

  // Fake extension / mismatched magic bytes
  await request(app)
    .post('/api/events')
    .set(auth('ai'))
    .send({
      ...baseEvent,
      poster: {
        filename: 'spoof.png',
        mimeType: 'image/png',
        data: 'data:image/png;base64,' + Buffer.from('not really a png file').toString('base64'),
      },
    })
    .expect(400);

  // Oversized (> 5 MB)
  const oversized = Buffer.concat([VALID_PNG_BUFFER, Buffer.alloc(5 * 1024 * 1024)]);
  await request(app)
    .post('/api/events')
    .set(auth('ai'))
    .send({
      ...baseEvent,
      poster: {
        filename: 'huge.png',
        mimeType: 'image/png',
        data: `data:image/png;base64,${oversized.toString('base64')}`,
      },
    })
    .expect(400);

  // Create with valid PNG and verify served binary + public event reads
  const created = await request(app)
    .post('/api/events')
    .set(auth('ai'))
    .send(baseEvent)
    .expect(201);

  const imageRes = await request(app)
    .get(created.body.posterUrl)
    .expect(200)
    .expect('Content-Type', /image\/png/);
  expect(imageRes.headers['x-content-type-options']).toBe('nosniff');
  expect(Buffer.compare(imageRes.body, VALID_PNG_BUFFER)).toBe(0);

  const publicEvent = await request(app).get(`/api/events/${created.body._id}`).expect(200);
  expect(publicEvent.body.posterUrl).toBe(created.body.posterUrl);
  expect(publicEvent.body.club).toBe('AI Association');
  expect(publicEvent.body.type).toBe('technical');

  // Replace poster with JPEG and confirm old GridFS file is removed
  const oldFileId = created.body.posterUrl.split('/').pop();
  const updated = await request(app)
    .put(`/api/events/${created.body._id}`)
    .set(auth('ai'))
    .send({
      title: 'Updated with JPEG',
      date: baseEvent.date,
      type: 'non-technical',
      poster: {
        filename: 'updated.jpeg',
        mimeType: 'image/jpeg',
        data: VALID_JPEG_DATA_URL,
      },
    })
    .expect(200);

  expect(updated.body.posterUrl).not.toBe(created.body.posterUrl);
  await request(app).get(`/api/events/posters/${oldFileId}`).expect(404);
  await request(app)
    .get(updated.body.posterUrl)
    .expect(200)
    .expect('Content-Type', /image\/jpeg/);

  // Student registration still works on the enhanced event
  const reg = await request(app)
    .post(`/api/events/${created.body._id}/register`)
    .set(auth('student'))
    .expect(200);
  expect(reg.body.isRegistered).toBe(true);
  expect(reg.body.participantCount).toBe(1);

  // Invalid poster ID returns 400
  await request(app).get('/api/events/posters/not-an-id').expect(400);

  // Failed transaction cleans up newly uploaded GridFS poster
  const beforeFiles = await connection.db.collection('posters.files').countDocuments();
  const history = connection.model('EventHistory');
  const failSpy = jest.spyOn(history.prototype, 'save').mockRejectedValueOnce(new Error('DB failure'));
  try {
    await request(app).post('/api/events').set(auth('ai')).send(baseEvent).expect(500);
  } finally {
    failSpy.mockRestore();
  }
  const afterFiles = await connection.db.collection('posters.files').countDocuments();
  expect(afterFiles).toBe(beforeFiles);
});
