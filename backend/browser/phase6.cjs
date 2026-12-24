// Build frontend with VITE_API_URL=/api or http://127.0.0.1:5186/api.
// Run with playwright-core on NODE_PATH and Edge installed. No external mail or database.
const assert = require('node:assert/strict');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { chromium } = require('playwright-core');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const express = require('express');
const base = 'http://127.0.0.1:5186';
Object.assign(process.env, { NODE_ENV: 'test', JWT_SECRET: randomUUID(), FRONTEND_URL: base, EMAIL_MODE: 'console' });
const app = require('../src/app');
const User = require('../src/models/User');
const Events = require('../src/models/Event');
const Registration = require('../src/models/Registration');
const password = randomUUID();
let browser, db, server;
const inbox = [];
require('../src/services/mailer').send = async message => {
  inbox.push(message);
  return 'console';
};

async function page() {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  p.setDefaultTimeout(12000);
  p.on('pageerror', error => console.error('Page error', error.name));
  return p;
}
const click = (p, name) => p.getByRole('button', { name, exact: true }).click();
async function login(p, email) {
  await p.locator('#email').fill(email);
  assert.equal(await p.locator('#role').count(), 0);
  await p.locator('#password').fill(password);
  await click(p, 'Sign In');
}

async function run() {
  db = await MongoMemoryReplSet.create({ binary: { version: '7.0.14' }, replSet: { count: 1 } });
  await mongoose.connect(db.getUri());
  await Promise.all(mongoose.modelNames().map(name => mongoose.model(name).init()));
  const hash = await require('bcryptjs').hash(password, 4);
  await User.create({ name: 'Staff', role: 'organizer', email: 'staff@tce.edu', password: hash });
  await User.create({ name: 'Leader', registerNumber: 'QA101', email: 'lead@student.tce.edu', password: hash });
  const dist = path.resolve(__dirname, '../../frontend/dist');
  app.use(express.static(dist));
  app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  server = app.listen(5186, '127.0.0.1');
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const staff = await page();
  await staff.goto(base + '/login');
  await login(staff, 'staff@tce.edu');
  await click(staff, 'Create New Event');
  for (const [id, value] of Object.entries({ eventTitle: 'Robotics', eventDate: '2090-01-01',
    eventVenue: 'Lab', eventDescription: 'Build challenge' })) await staff.locator('#' + id).fill(value);
  await staff.locator('input[value=team]').check();
  await staff.locator('[name=maxTeamSize]').fill('3');
  await click(staff, 'Create Event');
  await staff.locator('[data-highlighted=true]').getByText('Robotics').waitFor();
  const event = await Events.findOne({ title: 'Robotics' });
  assert.equal(event.maxTeamSize, 3);
  await staff.goto(base + '/events');
  await staff.getByPlaceholder(/AI Hackathon/).fill('Design');
  await staff.locator('form input[type=date]').fill('2090-01-01');
  await staff.getByPlaceholder(/Mech Seminar/).fill('Hall B');
  await staff.getByPlaceholder(/Brief details/).fill('Demo');
  await staff.locator('input[value=team]').check();
  await click(staff, 'Publish Event');
  await staff.locator('[data-highlighted=true]').getByText('Design').waitFor();
  const second = await Events.findOne({ title: 'Design' });
  assert.equal(second.participationType, 'team');
  console.log('PASS role routing and both team forms');

  const lead = await page();
  await lead.goto(base + '/login');
  await login(lead, 'lead@student.tce.edu');
  await lead.waitForURL('**/student-dashboard');
  // Immediately opening an event must not clear a session during dashboard validation.
  await lead.goto(base + '/events/' + event.id);
  await lead.getByText('Robotics', { exact: true }).first().waitFor();
  assert.ok(await lead.evaluate(() => Boolean(localStorage.getItem('tce_token'))));
  console.log('Creating the first team');
  await lead.getByLabel('Team name').fill('Comets');
  await click(lead, 'Create team');
  await lead.getByText('Incomplete', { exact: true }).waitFor();
  const email = 'friend@student.tce.edu';
  await lead.getByLabel('Student email').fill(email);
  await click(lead, 'Send invitation');
  await lead.getByText(email, { exact: true }).waitFor();
  assert.equal(inbox.length, 1);
  const link = inbox[0].htmlContent.match(/href="([^"]+)"/)[1];
  const friend = await page();
  await friend.goto(link);
  await friend.getByRole('link', { name: 'Create one' }).click();
  for (const [id, value] of Object.entries({ name: 'Friend', email, password, confirmPassword: password,
    department: 'CS', registerNumber: 'QA102' })) await friend.locator('#' + id).fill(value);
  await friend.locator('#year').selectOption('II');
  assert.equal(await friend.locator('#role').count(), 0);
  await click(friend, 'Create Account');
  await friend.waitForURL('**/login');
  await login(friend, email);
  await friend.getByRole('button', { name: 'Accept invitation' }).waitFor();
  assert.ok(friend.url() === link);
  assert.equal(await Registration.countDocuments(), 1);
  await click(friend, 'Accept invitation');
  await friend.getByText('Complete', { exact: true }).waitFor();
  await friend.getByText('Leader (Leader)', { exact: true }).waitFor();
  assert.equal(await Registration.countDocuments(), 2);
  await lead.reload();
  await lead.getByText('accepted', { exact: true }).waitFor();
  console.log('PASS invitation survives signup and login, explicit acceptance, membership and invite status');
  await friend.goto(base + '/events/' + second.id);
  console.log('Checking second team conflict');
  await friend.getByLabel('Team name').fill('Second');
  await click(friend, 'Create team');
  await friend.getByText(/Robotics already uses/).waitFor();
  console.log('PASS server date conflict shown');
  await friend.goto(base + '/events/' + event.id);
  friend.once('dialog', dialog => dialog.accept());
  await click(friend, 'Leave team');
  console.log('Checking departure');
  await friend.getByLabel('Team name').waitFor();
  await lead.reload();
  await lead.getByLabel('Student email').fill(email);
  await click(lead, 'Send invitation');
  await lead.getByRole('button', { name: 'Resend' }).waitFor();
  const returning = await page();
  await returning.goto(inbox.at(-1).htmlContent.match(/href="([^"]+)"/)[1]);
  await login(returning, email);
  await click(returning, 'Decline');
  await returning.waitForURL('**/events');
  await lead.reload();
  await lead.getByText('declined', { exact: true }).waitFor();
  console.log('PASS leave, returning student login and decline');
}

run().catch(async error => {
  console.error(error.message.replace(/token=[a-f0-9]+/gi, 'token=[redacted]'));
  process.exitCode = 1;
}).finally(async () => {
  await browser?.close();
  server?.close();
  await mongoose.disconnect();
  await db?.stop();
});
