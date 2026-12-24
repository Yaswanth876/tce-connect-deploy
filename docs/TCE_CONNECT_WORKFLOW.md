# TCE Connect: build workflow for Antigravity agents


Based on a read of Abilash-Sankar/tce-connect-deploy (December 2026). This was a code review only. The app was not run.


## 0. Do this today, by hand


The repo is public and exposes secrets. Don't leave these for an agent.


1. backend/.env.example contains what looks like a **real MongoDB Atlas username and password**, plus a JWT secret. In Atlas, change that database user's password (or delete the user and create a new one).
2. Set a new JWT_SECRET in Render (openssl rand -hex 32). Everyone gets logged out, which is fine.
3. Replace the values in .env.example with placeholders and push. The old values stay in git history, so steps 1 and 2 are what protect you.
4. Change the live passwords for seeded accounts (admin123, organizer123).
5. In Atlas, check for unknown users, admins and events. Take a database backup.


## 1. What the code does now


| Problem | Where | Fixed in |
|---|---|---|
| Any logged-in user can make themselves admin (PUT /me accepts role) | routes/user.js | Phase 1 |
| Anyone can sign up as organizer | routes/user.js, validation.js | Phase 1 |
| GET /api/users and event lists return password hashes publicly | routes/user.js, routes/event.js | Phase 1 |
| Any student can create events; anyone can create clubs | routes/event.js, routes/club.js | Phase 1 |
| Two requests at once can overfill an event | register route | Phase 3 |
| Same person can sign up twice using different email capitals | User.js | Phase 1 |
| Deleting an event erases its history | event and admin routes | Phase 2 |
| Today's events show as "Past" from 5:30 AM IST | OrganizerDashboard.tsx | Phase 2 |
| No team feature and no email service | whole project | Phases 4, 5 |
| Mobile nav links to /organizer/dashboard; the route is /organizer-dashboard | BottomNav.tsx | Phase 6 |
| Unused mockEvents sample data | EventDetails.tsx | Phase 7 |


## 2. Rules I assumed (both of you confirm before Phase 1)


1. **Organizer login:** remove the "Event Organizer" option from web and mobile login and sign-up. There is one login form, and the server decides the role. Organizer accounts are created only by the admin. Organizers still need to sign in, or they cannot post events or see history.
   If you meant organizers should never sign in at all, then the admin must post events and view history. Change Phases 2 and 6 before starting.
2. **No duplicates:** a student can register for an event once, and for **only one event per date**. If same-day events should be allowed, drop the student + eventDateKey index.
3. **Teams:** one team per student per event. Every member takes one seat.
4. **Students** sign up with a @student.tce.edu address and a unique register number. Check this is the real college domain.


One limit: without email verification, someone can still create an account with another student's address. Add sign-up verification after Phase 4 if this matters.


## 3. Team of two


| | Member A (backend) | Member B (web and mobile) |
|---|---|---|
| Phase 0 | Together | Together |
| Phases 1 to 5 | Builds them in order | Starts Phase 6 after Phase 1, using the API contract |
| Phase 7 | Together | Together |


Use one branch per phase (phase-1-security). The other member reviews each pull request. Never run two agents on the same files at once.


**For every phase in Antigravity:** start a new conversation, choose planning mode, paste the prompt, read the plan, comment, then approve. Merge only after /verify-phase passes.


## Phase 0: set up the agents


Put this file at docs/TCE_CONNECT_WORKFLOW.md, then paste:
text
Read docs/TCE_CONNECT_WORKFLOW.md fully. Do Phase 0 only.
1. Create AGENTS.md in the repo root with the content in "AGENTS.md" below.
2. Create .agents/skills/verify-phase/SKILL.md with the content below.
3. Keep mobile/AGENTS.md as it is.
4. Install dependencies, run the web build and lint, and type-check mobile.
   Write the results to docs/BASELINE.md. Do not fix anything yet.
5. Create docs/API_CONTRACT.md listing every current endpoint and every
   endpoint planned in Phases 1-5, with request, response and error codes.


### AGENTS.md
markdown
# TCE Connect
Stack: Express + Mongoose (backend/), React + Vite (frontend/), Expo (mobile/), MongoDB Atlas.
Plan: docs/TCE_CONNECT_WORKFLOW.md. API: docs/API_CONTRACT.md.


## Rules
- Work on one phase only. List the files you will change before editing.
- The server enforces every rule. UI checks are only for convenience.
- Never trust role, userId or organizer from the request body.
- Never return password hashes or invite tokens.
- Never commit secrets or .env files. Never touch the production database.
- Enforce uniqueness with database indexes, not only "find then save".
- Event dates are compared as YYYY-MM-DD in Asia/Kolkata.
- Errors are JSON { "error": "message" }. Use 400, 401, 403, 404, 409.
- Add tests for every rule. Never delete or weaken a test to make it pass.
- If something is unclear or conflicts with the plan, stop and ask.
- Update docs/API_CONTRACT.md when an endpoint changes.


### .agents/skills/verify-phase/SKILL.md
markdown
---
name: verify-phase
description: Check that a finished phase of TCE Connect really works before merging.
---
1. Run backend tests, web build and lint, and mobile type-check. Compare with docs/BASELINE.md.
2. For each "Done when" line of the phase, show the test or screenshot that proves it.
3. For UI changes, use the browser against a local backend and a test database.
4. Search the diff for secrets, console.log of personal data and removed tests.
5. Report PASS or FAIL per line. Do not mark unverified items as PASS.


## Phase 1: security and test setup
text
Do Phase 1 from docs/TCE_CONNECT_WORKFLOW.md.
- Split backend/src/index.js into app.js (exports the app) and index.js (connects, listens).
- Add Jest, Supertest and mongodb-memory-server as a replica set.
- Public sign-up always creates a student. Ignore any role sent by the client.
- Require @student.tce.edu and a unique registerNumber for students.
  Store emails trimmed and lowercased. Lowercase at login too.
- PUT /users/me accepts only name, department, year.
- Make GET /users admin-only. Every populate() selects only safe fields.
  Public event responses give participant counts, not participant details.
  A logged-in student gets isRegistered.
- Only organizers create events. Only admins create clubs.
- Add admin-only POST /api/admin/organizers, with a form in AdminDashboard.
- Seed scripts read passwords from environment variables.
- Write a script that reports existing duplicate emails or register numbers
  before unique indexes are created. Do not delete data.


**Done when:** tests show that a student cannot become organizer or admin, cannot create events or clubs, no response contains password, and Test@... and test@... are one account.


## Phase 2: organizer event history (requirement 1)
text
Do Phase 2.
- Event: add eventDateKey, status (published|cancelled), participationType
  (solo|team), minTeamSize, maxTeamSize. Validate 2 <= min <= max for teams.
- New EventHistory model: event, actor, action (created|updated|cancelled),
  changes (old and new values), timestamp. Write it on every such action.
- Organizer and admin "delete" now sets status=cancelled.
- GET /api/events/mine: all of this organizer's events, newest first, with
  registration and team counts.
- GET /api/events/:id/history and /participants: owner or admin only.
- OrganizerDashboard: after posting an event, immediately show the history
  list with the new event highlighted. Tabs: Upcoming, Past, Cancelled.
  Each event opens its timeline and participants. Today counts as Upcoming.
- Public lists hide cancelled events. Students registered for one see "Cancelled".


**Done when:** posting an event shows it in history at once; an edit and a cancel both appear in the timeline; another organizer gets 403.


## Phase 3: no duplicate registration (requirement 2)
text
Do Phase 3.
- New Registration model: event, student, eventDateKey, team (optional).
- Unique index {event, student}. Unique index {student, eventDateKey}.
- Add Event.seatsTaken. Register inside a MongoDB transaction: increase
  seatsTaken only if seatsTaken < maxParticipants and the event is published
  and not past, then insert the Registration.
- Turn duplicate-key errors into 409 with a clear message that says which
  event already uses that date.
- Cancelling registration deletes the record and frees the seat, in a transaction.
- Cancelling an event deletes its Registrations so students are free that date.
  Keep a copy of the participant list in EventHistory.
- If an organizer changes an event date, update eventDateKey on registrations.
  If any student would clash, reject the whole change.
- Migrate Event.participants to Registration. Dry run first; report conflicts
  for us to decide. Then update every place that reads participants
  (event routes, /users/me/events, admin, web, mobile).
- Team events reject the direct register endpoint.


**Done when:** these tests pass: 20 parallel requests by one student create 1 registration; 50 students racing for 10 seats create exactly 10; a second event on the same date gets 409.


## Phase 4: teams and email invites (requirement 3)


Use an email **HTTPS API** such as Brevo. Render's free web services block SMTP ports 25, 465 and 587, so Gmail through Nodemailer will not work there. Create the account yourself, verify a sender address, and check the current free limit.
text
Do Phase 4.
- Models: Team {event, name, leader, memberCount} and
  Invite {team, event, email, tokenHash, status, expiresAt}.
  Unique pending invite per {team, email}.
- Membership is a Registration with a team id, so the Phase 3 indexes
  guarantee one team per event and one event per date.
- POST /api/events/:id/teams: creator becomes leader and takes a seat.
- POST /api/teams/:id/invites: leader only, college email only, not self,
  not already registered for this event or date, team not full.
- Token: 32 random bytes; store only its SHA-256. Expires after 72 hours or
  at the start of the event day, whichever is first.
- POST /api/invites/accept: the logged-in email must match the invited email.
  In one transaction: check invite, team size, seat limit, create Registration.
  Single use. Opening the link alone must not accept it.
- Decline, resend, revoke. Rate-limit invites (10 per hour per leader).
- A member can leave. If the leader cancels, the team is disbanded, all seats
  and invites are released, and members are emailed.
- A team below minTeamSize shows "Incomplete" to members and organizer.
- mailer service: BREVO_API_KEY, MAIL_FROM, EMAIL_MODE=console for local and
  tests. Send after the transaction commits. A failed email shows "resend".
  Escape team and event names in the email.


**Done when:** tests show that a student in team A cannot join or create team B for that event; two people accepting the last place gives one success; a forwarded, expired or reused link fails.


## Phase 5: remove organizer login option (server part)
text
Do Phase 5.
- Confirm there is one login endpoint for students and organizers and that
  role comes only from the database.
- Remove any organizer sign-up path left in the API, validation and docs.
- Test that an admin-created organizer can log in and reach only their events.


## Phase 6: web and mobile (requirements 3 and 4)
text
Do Phase 6 using docs/API_CONTRACT.md.
Web:
- Login.tsx and Register.tsx: remove the role dropdown and organizer option.
  After login, route by the role the server returns.
- Add /invite?token=... page. A signed-out user goes to login or sign-up and
  comes back with the token still there (today only pathname is kept).
- Team events: create team, invite by email, member and invite status.
- Event form: solo/team, min and max size. Update both places that create events.
- Show server error messages for 409 cases.
- Fix the BottomNav organizer path.
Mobile:
- Read mobile/AGENTS.md first.
- Same removal in (auth)/login.tsx and register.tsx.
- Organizer history, team creation and invites. Invite links may open the web page.


**Done when:** no login or sign-up screen mentions "Event Organizer"; the whole invite flow works in the browser with two test students.


## Phase 7: release
text
Do Phase 7.
- Remove unused mockEvents. Update README and TESTING_GUIDE.
- Run all checks and the manual list in the workflow.
- Write docs/DEPLOY_RUNBOOK.md: backup, migration, env vars, deploy order,
  rollback. Do not deploy or migrate production yourself.


Manual check, by both of you:


[ ] Admin creates an organizer; the organizer posts a solo and a team event and sees both in history
[ ] Student registers, tries again, then tries another event on that date
[ ] Leader invites a friend; a real email arrives (check spam); friend accepts
[ ] That friend cannot join a second team
[ ] Organizer cancels an event; it stays in history and students are told in the app
[ ] Both web and mobile work against the deployed backend


Render variables: MONGODB_URI, JWT_SECRET, FRONTEND_URL, BREVO_API_KEY, MAIL_FROM, NODE_ENV=production. Deploy the backend and web together, since the API changes. Old mobile builds need updating too.