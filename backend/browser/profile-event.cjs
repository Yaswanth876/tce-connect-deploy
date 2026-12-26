// Build frontend with VITE_API_URL=/api. Requires playwright-core and Edge.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright-core');

async function run() {
  const browser = await chromium.launch({ channel: 'msedge' });
  try {
    for (const role of ['organizer', 'student']) {
      const page = await browser.newPage();
      page.setDefaultTimeout(5000);
      let registrations = 0;
      await page.addInitScript(role => {
        localStorage.tce_token = 'mock.' + btoa(JSON.stringify({ exp: 4102444800 })) + '.mock';
        localStorage.tce_user_role = role;
        localStorage.tce_isAuthenticated = 'true';
      }, role);
      await page.route('**/*', route => {
        const { pathname, hostname } = new URL(route.request().url());
        if (hostname !== 'ui.test') return route.abort();
        if (pathname === '/api/users/me') return route.fulfill({
          json: { name: 'Test User', role, clubName: 'Test Club', email: 'test@example.org', department: 'CSE' },
        });
        if (pathname === '/api/users/me/events') {
          registrations++;
          return route.fulfill({ json: [] });
        }
        if (pathname === '/api/events') return route.fulfill({ json: [
          { _id: 'z', title: 'Design Day', club: 'Zen Club', type: 'technical' },
          { _id: 'a', title: 'Code Day', club: 'AI Club', type: 'technical' },
          { _id: 'c', title: 'Arts Night', type: 'cultural' },
          { _id: 's', title: 'Relay Race', type: 'sports' },
        ] });
        if (pathname === '/api/events/mine') return route.fulfill({ json: [{
          _id: 'demo', title: 'Campus Day', club: 'Test Club', eventDateKey: '2099-01-01', status: 'published',
          participantCount: 1, maxParticipants: 10, type: 'technical',
        }] });
        if (pathname === '/api/events/my-club') return route.fulfill({ json: { club: 'Test Club' } });
        if (pathname === '/api/clubs' || pathname === '/api/events/demo/history') return route.fulfill({ json: [] });
        if (pathname === '/api/events/demo/participants') return route.fulfill({ json: [{
          student: { _id: 'one', name: 'Anu', email: 'anu@example.org', role: 'student',
            registerNumber: '24CS07', department: 'CSE', year: 'II' },
          team: { name: 'Team A', status: 'Complete' },
        }] });
        if (pathname === '/api/events/demo') return route.fulfill({ json: {
          _id: 'demo', title: 'Campus Day', date: '2099-01-01', eventDateKey: '2099-01-01',
          club: 'AI Club', organizer: { name: 'Test Organizer' },
          status: 'published', venue: 'Main Hall', time: '10 AM', description: 'Open to all',
          posterUrl: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1400"/>',
        } });
        const file = pathname.startsWith('/assets/') ? pathname : 'index.html';
        return route.fulfill({ path: path.join(__dirname, '../../frontend/dist', file) });
      });
      await page.goto('http://ui.test/profile');
      await page.getByText('test@example.org', { exact: true }).first().waitFor();
      assert.equal(await page.getByText('My Registered Events').count(), role === 'student' ? 1 : 0);
      assert.equal(registrations > 0, role === 'student');
      assert.equal(await page.locator('a[href="/clubs"]').count() > 0, role === 'student');
      assert.equal(await page.getByText('Test Club', { exact: true }).count(), role === 'student' ? 1 : 0);
      if (role === 'organizer') {
        await page.goto('http://ui.test/events');
        await page.getByText('Design Day', { exact: true }).waitFor();
        assert.equal(await page.getByText(/Create New Event|Publish Event/).count(), 0);
        await page.goto('http://ui.test/organizer-dashboard');
        await page.getByRole('button', { name: 'Create New Event' }).waitFor();
        await page.getByText('View registrations').waitFor();
        assert.equal(await page.locator('a[href="/clubs"]').count(), 0);
        assert.equal(await page.getByText(/Test Club/).count(), 0);
        await page.getByRole('button', { name: 'Edit', exact: true }).click();
        await page.locator('#eventTitle').waitFor();
        assert.equal(await page.locator('#eventClub').count(), 0);
        await page.keyboard.press('Escape');
        await page.getByText('View registrations').click();
        const dialog = page.getByRole('dialog');
        await dialog.getByText('24CS07').waitFor();
        const details = await dialog.innerText();
        for (const field of ['Anu', 'anu@example.org', 'CSE', 'II', 'Team A', 'Complete']) {
          assert.ok(details.includes(field), field);
        }
        const download = page.waitForEvent('download');
        await dialog.getByText('Export to CSV').click();
        const csv = await require('node:fs/promises').readFile(await (await download).path(), 'utf8');
        assert.ok(csv.includes('"Anu","anu@example.org","student","24CS07","CSE","II","Team A","Complete"'));
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: 'Timeline' }).click();
        await dialog.getByText('No changes recorded yet.').waitFor();
        assert.equal(await dialog.getByText('24CS07').count(), 0);
        continue;
      }
      await page.goto('http://ui.test/events');
      await page.getByText('Design Day', { exact: true }).waitFor();
      assert.equal(await page.getByRole('button', { name: /^(Cultural|Sports)/i }).count(), 0);
      await page.getByText('Arts Night', { exact: true }).waitFor();
      await page.getByText('Relay Race', { exact: true }).waitFor();
      const titles = page.getByText(/^(Design Day|Code Day)$/);
      assert.deepEqual(await titles.allTextContents(), ['Design Day', 'Code Day']);
      await page.getByText('Club A–Z').click();
      assert.deepEqual(await titles.allTextContents(), ['Code Day', 'Design Day']);
      await page.getByLabel('Filter by club').selectOption('AI Club');
      assert.deepEqual(await titles.allTextContents(), ['Code Day']);
      await page.getByPlaceholder(/Search by title/).fill('Design');
      await page.getByText('Reset Filters').click();
      await page.getByText('Design Day', { exact: true }).waitFor();
      assert.deepEqual(await titles.allTextContents(), ['Design Day', 'Code Day']);
      await page.goto('http://ui.test/events/demo');
      await page.getByText('Register Now').waitFor();
      assert.equal(await page.locator('main header p').innerText(), 'Organized by AI Club');
      await page.getByText('Test Organizer', { exact: true }).waitFor();
      for (const width of [1280, 768, 375]) {
        await page.setViewportSize({ width, height: 800 });
        const poster = await page.locator('main img').boundingBox();
        assert.ok(poster.height > poster.width && poster.x >= 16);
        assert.ok(Math.abs(poster.width / poster.height - 9 / 14) < 0.01);
        for (const label of ['Main Hall', '10 AM', 'Open to all', 'Register Now', 'Contact Organizer']) {
          const box = await page.getByText(label, { exact: true }).boundingBox();
          assert.ok(width >= 768 ? box.x > poster.x + poster.width : box.y > poster.y + poster.height);
          assert.ok(box.x + box.width <= width - 16);
        }
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      }
      await page.setViewportSize({ width: 1280, height: 800 });
      const image = page.locator('main img');
      await image.evaluate(async img => {
        img.src = 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900"/>';
        await img.decode();
      });
      const wide = await image.boundingBox();
      assert.ok(Math.abs(wide.width / wide.height - 16 / 9) < 0.01);
      assert.ok(wide.x + wide.width < (await page.getByText('Register Now').boundingBox()).x);
    }
  } finally {
    await browser.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
