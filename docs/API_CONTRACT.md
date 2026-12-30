# TCE Connect API

## Current implementation after Phase 5

Source review of backend/src/index.js, routes, middleware and models. Prefix paths with /api except GET / and GET /health. Bodies and responses use JSON unless indicated. A dash means no body. Authenticated requests send Authorization: Bearer <JWT>. Every protected route can return 401, every admin or owner route can return 403, rate-limited API routes can return 429, API calls during startup return 503, and unexpected server failures can return 500. Tables show additional errors. Errors use {error}. Invalid event IDs return 400 on the events router. Admin user deletes can return 500 on malformed IDs.

- Credentials = {email,password}. Session = {token,user:{id,name,email,role,clubName}}. Message = {message}.
- User = {_id,name,email,role,department,clubName,year,registerNumber}. Passwords are never serialized.
- Signup = {name,email,password,department?,year?,registerNumber}. Minimum password length 6. Requires @student.tce.edu and a unique trimmed register number. Role is always student. Email is trimmed and lowercased at signup and login.
- Club input = {name,description?,members?,portalUrl?}. Members is a nonnegative integer. Club includes _id.
- Event input = {title,date,description?,time?,venue?,department?,type,poster,maxParticipants?,participationType?,minTeamSize?,maxTeamSize?}. ISO date. `type` is required on create and must be `technical` or `non-technical` (legacy `cultural`/`sports` values remain readable in existing records). `poster` = {filename?,mimeType,data} is required on create and optional on update; accepts JPG, JPEG or PNG (validated by MIME type, extension and file magic bytes) up to 5 MB and stored persistently in MongoDB GridFS. `club` is never taken from the request body: the server derives it automatically from the authenticated organizer's email using `CLUB_AI_ASSOCIATION_EMAIL` → `AI Association`, `CLUB_FORGE_EMAIL` → `FORGE Club`, and `CLUB_DATA_INTELLIGENCE_EMAIL` → `Data Intelligence Club`. Event adds _id, organizer ID on creation, club, posterUrl, participantCount, seatsTaken, eventDateKey, status, participationType and timestamps (internal `posterFileId` is never returned). Expanded event includes organizer {_id,name} and omits participants. Student bearer tokens add isRegistered on public reads and registration responses. Invalid supplied tokens return 401.
- Analytics = {stats:{totalUsers,totalEvents,activeClubs,todaysEventsCount},todaysEvents,pastEvents,upcomingEvents,organizers}. Admin event lists populate organizer name and email.
  `activeClubs` counts distinct clubs represented by current organizers. The stored club name takes priority over the configured email mapping. Unassigned organizers are skipped. Names are compared case-insensitively after trimming and collapsing whitespace. Removing the last organizer removes that club from the count.

| Method and path | Access | Body | Success | Additional errors |
|---|---|---|---|---|
| GET / | Public | - | 200 plain text TCE Connect Backend API is running | - |
| GET /health | Public (no auth, no strict rate limit) | - | 200 `{"status":"ok"}` when MongoDB is connected and startup initialization is complete | 503 `{"status":"starting"}` |
| POST /users/register | Public | Signup | 201 Message | 400,409 duplicate |
| POST /users/login | Student or organizer | Credentials | 200 Session | 400,401,403 admin account |
| GET /users/me | Auth | - | 200 User | 404 |
| PUT /users/me | Auth | {name?,department?,year?} only | 200 User | 400,404 |
| GET /users/me/events | Auth | - | 200 Expanded event[] | - |
| PUT /users/me/password | Auth | {currentPassword,newPassword} | 200 Message | 400,401,404 |
| GET /users | Admin | - | 200 User[] | - |
| GET /clubs | Public | - | 200 Club[] | - |
| POST /clubs | Admin | Club input | 201 Club | 400 |
| GET /events | Public | - | 200 published Expanded event[] | 401 invalid supplied token |
| GET /events/my-club | Organizer | - | 200 {club,email} | 401,403 unmapped email |
| GET /events/posters/:fileId | Public | - | 200 image/jpeg or image/png | 400 invalid ID,404 |
| GET /events/mine | Organizer | - | 200 own Event[] newest creation first with registrationCount and teamCount | 401,403 |
| GET /events/:id/history | Owner/admin | - | 200 History[] newest first | 400,404 |
| GET /events/:id/participants | Owner/admin | - | 200 {student,team?}[] | 400,404 |
| POST /events | Organizer | Event input | 201 Event | 400,403 unmapped email |
| GET /events/:id | Public | - | 200 Expanded event | 400,404 |
| PUT /events/:id | Organizer owner | Event input | 200 Expanded event | 400,403 unmapped email,404,409 |
| DELETE /events/:id | Organizer owner | - | 200 Message, cancelled | 400,404,409 |
| POST /events/:id/register | Student | - | 200 Expanded event | 400 team/ID,403 role,404,409 duplicate/date/full/past/cancelled |
| DELETE /events/:id/register | Student | - | 200 Expanded event | 400 ID,403 role,404,409 absent/cancelled |
| POST /admin/login | Public | Credentials | 200 Session | 400,401,403 |
| POST /admin/organizers | Admin | {name,email,password,department?,clubName?} | 201 User with organizer role | 400,409 |
| DELETE /admin/organizers/:id | Admin | - | 200 Message | 400 invalid ID,404 |
| GET /admin/analytics | Admin | - | 200 Analytics | - |
| GET /admin/users | Admin | - | 200 User[] | - |
| GET /admin/events | Admin | - | 200 Event[] with organizer summary | - |
| GET /admin/clubs | Admin | - | 200 Club[] | - |
| DELETE /admin/events/:id | Admin | - | 200 Message, cancelled | 400,404,409 |
| DELETE /admin/users/:id | Admin | - | 200 Message | 404 |

## Event history and cancellation

Event writes require a MongoDB replica set or sharded cluster with transaction support. Each API create, edit or cancellation commits the event and its history entry together. History contains {_id,event,actor,action,changes,timestamp}. Actor exposes _id, name and role. Actions are created, updated and cancelled. Changes map modified field names to {old,new}. Legacy events have no synthetic timeline. The migration derives their eventDateKey from the stored date.

The server derives eventDateKey as YYYY-MM-DD in Asia/Kolkata. Today counts as upcoming. Status starts published. Participation defaults to solo. Team events require integer sizes with 2 <= minTeamSize <= maxTeamSize. Published counts use seatsTaken. Cancelled counts use the historical roster size, with zero active seats. teamCount includes all teams retained for the event, including cancelled event history. Participant summaries expose _id, name, email, role, department, year and registerNumber.

Cancellation snapshots the roster in EventHistory, removes live registrations and releases dates in a single transaction. The snapshot is accessible through the participants endpoint only. Public lists and dated analytics exclude cancelled entries. GET /users/me/events includes them for registered students. Direct access to a cancelled event returns 404 except for registered viewers, the owner and admins. Further edits, cancellations and registration changes return 409.

## Phase 1 rollout

Before starting the server or seeds against an existing database, run npm run check:duplicates from backend with MONGODB_URI pointing at an authorized offline copy. The report reads raw collections without building indexes. It returns grouped document IDs, with exit 0 for clean, 1 for conflicts and 2 for errors. Resolve conflicts and review legacy whitespace or missing student numbers before rollout. No automatic cleanup occurs. Server startup waits for indexes. Set JWT_SECRET for the server and ADMIN_PASSWORD or ORGANIZER_PASSWORD for the respective seeds.

## Registration and migration

Only authenticated students may register for published solo events on or after today in Kolkata. Both operations use the student ID from the verified session and take no request body. The response includes participantCount and isRegistered. GET /users/me/events returns active memberships and cancelled events from history. A cancelled event has isRegistered false. Admin account deletion releases that student's active seats.

Registration stores event, student, eventDateKey and an optional team. MongoDB enforces unique (event, student) and (student, eventDateKey) pairs. The seat update and registration insert or removal commit together. A date conflict returns 409 with the occupied event title and date. Changing a date updates all registrations atomically. A conflict rolls back the event, history and memberships. Reducing capacity below seats taken or changing participation type with existing registrations also returns 409.

### Offline migration

Use a backed-up, non-production replica set with application writes stopped. In backend set MIGRATION_MONGODB_URI explicitly to the offline copy. The utility does not load .env or use the application URI.

1. Run `npm run migrate:registrations` for a read-only report. Exit 0 means clean, 1 means conflicts, 2 means a configuration or execution failure. Conflicts identify the affected records by ID.
2. Have the data owners resolve conflicts, including duplicate entries, overlapping dates, missing students or cancellation history, invalid capacity and incomplete migrations. Run the preview again. No automatic winner is chosen.
3. On a clean copy run `npm run migrate:registrations -- --apply`. It repeats preflight, builds unique indexes, rechecks within a transaction, creates registrations or historical rosters and removes converted participant arrays. Run the preview again and verify zero pending events and no conflicts before starting the API. Startup rejects remaining legacy arrays.

## Phase 4 teams and invitations

Team = {_id,event,name,leader,memberCount,status}, including Incomplete below minimum. Invite = {_id,team,event,email,status,expiresAt,deliveryStatus,canResend}. Send after commit and expose resend on delivery failure. Pending invites are unique per team and email. Limit sends to 10/hour/leader (429, rolling hour including retries). Expiry is the earlier of 72 hours and event-day midnight in Kolkata. Only explicit POST accepts an invitation.

| Method and path | Access and request | Success | Errors |
|---|---|---|---|
| POST /events/:id/teams | Student {name} | 201 Team with leader registered | 400,404,409 seat/date/membership |
| POST /teams/:id/invites | Leader {email} college address, exclude self | 201 Invite | 400,404,409 duplicate/full/date,429 |
| POST /invites/accept | Matching student {token} | 200 Team with membership | 400,403,404,409 expired/used/full/date |
| POST /invites/decline | Matching student {token} | 200 Message | 400,403,404,409 |
| POST /invites/:id/resend | Leader, no body | 200 Invite | 400,404,409,429 |
| DELETE /invites/:id | Leader, no body | 200 Message, revoked | 400,404,409 |
| DELETE /teams/:id/members/me | Member, no body | 200 {message,failedEmails}, seat freed | 400,404,409 |
| DELETE /teams/:id | Leader, no body | 200 {message,failedEmails}, team disbanded | 400,404,409 |
| GET /events/:id/teams/me | Member, no body | 200 {team,members,invites} with invites restricted to leader | 400,404 |

Acceptance atomically checks invite status, team and event capacity and creates a registration. Leader cancellation disbands the team, releases seats, invalidates invites and emails members. Organizer participant data includes team completion status.

All team and invite operations require an authenticated student. Missing authentication returns 401. Invalid IDs and malformed input return 400. Unauthorized callers receive 403. Creating a team accepts a trimmed name of 1 to 100 characters. Its leader takes one seat immediately. Only a team leader can issue invitations to other @student.tce.edu addresses, including future signups. Invites reserve no seats. Each acceptance rechecks available seats, membership and the student's date.

Invite status is pending, accepted, declined, revoked or expired. Resending a pending or expired invite replaces its token and counts toward the same per-leader limit. Closed invites cannot be reused. The database stores only a SHA-256 digest of 32 random bytes. The emailed /invite?token=... URL is for the Phase 6 web page. Opening it performs no membership change. POST the token in the JSON request body for acceptance or decline. Only the signed-in account with the invited email may respond. Ownership of email addresses is still unverified at signup.

Members receive their team, its Complete or Incomplete status, and member names and IDs. Only leaders receive invitation details. The owner/admin participant endpoint includes team summaries. Leaving through DELETE /events/:id/register or DELETE /teams/:id/members/me releases membership. If the caller is the leader the entire team is disbanded, all seats are released and pending invites are revoked. The explicit team delete is leader-only. Team deletion and leave responses include failedEmails for disband notifications. Account deletion also cleans up memberships. Event cancellation archives team details and revokes pending invites. Moving an event earlier shortens outstanding invitation deadlines. Moving it later never extends them.

### Email configuration

Local EMAIL_MODE=console logs the message subject only. Tests intercept delivery in memory. For live sending set EMAIL_MODE=brevo, BREVO_API_KEY, MAIL_FROM (verified sender address) and FRONTEND_URL (HTTPS web origin). Configure the sender in Brevo before enabling live invites. No messages are sent from inside a transaction. The [Brevo transactional API](https://developers.brevo.com/docs/send-a-transactional-email) accepts HTTPS requests. The [free plan](https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan) lists 300 sends per day as checked on 2026-12-24.

An invitation can have deliveryStatus queued, console, sent (provider accepted the request) or failed. A failed send still creates the pending invite. Use canResend to show a retry action. No API response contains an invitation token or digest.

## Authentication and event ownership

Students and organizers sign in through `POST /api/users/login`. Admins use `POST /api/admin/login`. Both accept email and password without a bearer token. Invalid credentials return 401. Valid credentials for the wrong endpoint return 403. The server ignores caller-supplied role, userId and organizer fields. Public registration always creates a student. Only an admin can provision an organizer through `POST /api/admin/organizers`.

The login response includes the database role in user.role. New session tokens contain the user ID and timing claims. Protected requests reload the account role, so database role changes take effect on the next request.

Published events remain publicly readable. An organizer may list their own events through `GET /api/events/mine`, inspect their own history and rosters, and edit or cancel their own events. Attempts to manage another organizer's events return 403. Admin access to history, rosters and cancellation remains separate.

## Previous Events Leaderboard

One leaderboard document is allowed per completed, non-cancelled event (`eventDateKey < today` in `Asia/Kolkata`). MongoDB enforces uniqueness on `event`. `organizer` is always derived server-side from `event.organizer`.

- **Access rules**:
  - **Students**: Read-only access to all `published` leaderboards.
  - **Admins**: Read-only access to all leaderboards (`published` on `/api/leaderboards`, both `draft` and `published` on `/api/leaderboards/admin`).
  - **Organizers**: Full create, edit, draft, publish, update, and delete access **only** for their own completed, non-cancelled events. On `GET /api/leaderboards`, organizers receive only their own published event winners.
- **Validation**:
  - `eventType`: `individual` or `team`.
  - `status`: `draft` or `published`.
  - `position`: unique integer in `{1, 2, 3}` (no duplicates per event).
  - `academicYear`: one of `1st Year`, `2nd Year`, `3rd Year`, `4th Year`, `PG 1st Year`, `PG 2nd Year`.
  - Publishing (`status: "published"`) requires all three positions (1, 2, 3) with complete winner details (`studentName`, `registerNumber`, `academicYear` for individual; `teamName` and at least one complete member `{name, registerNumber, academicYear}` for team).
- **Leaderboard response**: `{_id, event, organizer, eventType, status, publishedAt, entries, createdAt, updatedAt}` with populated `event` (`title, eventDateKey, date, club, type, venue, time, posterUrl, participationType, status`) and `organizer` (`name, clubName`, plus `email` for admins only).

| Method and path | Access | Body | Success | Additional errors |
|---|---|---|---|---|
| GET /leaderboards | Auth (all roles) | - | 200 Leaderboard[] (published; own-only for organizer; optional `?eventType=&search=`) | 401 |
| GET /leaderboards/mine | Organizer | - | 200 own Leaderboard[] (draft + published) | 401,403 |
| GET /leaderboards/admin | Admin | - | 200 all Leaderboard[] (draft + published; optional `?status=&eventType=`) | 401,403 |
| GET /leaderboards/:id | Auth | - | 200 Leaderboard (drafts owner/admin only) | 400,403,404 |
| POST /leaderboards | Organizer only | {event,eventType,status,entries} | 201 Leaderboard | 400,403,404,409 duplicate/not completed/cancelled |
| PUT /leaderboards/:id | Organizer owner only | {eventType?,status?,entries?} | 200 Leaderboard | 400,403,404,409 not completed/cancelled |
| DELETE /leaderboards/:id | Organizer owner only | - | 200 Message | 400,403,404 |
