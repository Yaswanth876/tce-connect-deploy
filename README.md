# TCE Connect

A centralized campus event management and student engagement platform for Thiagarajar College of Engineering (TCE).

## Repository Structure

```text
tce-connect-deploy/
├── backend/    # Node.js + Express + Mongoose API (Render)
├── frontend/   # React + TypeScript + Vite + Tailwind CSS web app (Vercel)
├── mobile/     # React Native + Expo Router mobile app
├── docs/       # Architecture, workflow plan, and API contract
└── .github/    # CI workflows
```

## Tech Stack

- **Backend:** Node.js, Express, Mongoose (MongoDB Atlas), JWT, Jest + Supertest
- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui, TanStack Query
- **Mobile:** Expo Router, React Native, NativeWind, TanStack Query
- **Deployment:** Render (Backend) & Vercel (Frontend)

## Quick Start (Local Development)

### Prerequisites
- Node.js (v18+ or v20+)
- Local MongoDB Community Server configured as a single-node replica set (`rs0`) for development (MongoDB Atlas is reserved for production on Render)

### 1. Local MongoDB Replica Set Setup (Windows)

The backend uses MongoDB transactions, so local development requires a single-node replica set named `rs0`.

1. **Install MongoDB Community Server** (and **MongoDB Shell** `mongosh`) from the official MongoDB download page, choosing the Windows MSI installer and installing MongoDB as a Windows Service.

2. **Enable replica set `rs0`** in your MongoDB config file (usually `C:\Program Files\MongoDB\Server\<version>\bin\mongod.cfg`). Open PowerShell or your editor **as Administrator**, add the `replication` section, and make sure `bindIp` includes `127.0.0.1`:
   ```yaml
   net:
     port: 27017
     bindIp: 127.0.0.1

   replication:
     replSetName: rs0
   ```

3. **Restart the MongoDB service** (in an Administrator PowerShell window):
   ```powershell
   Restart-Service MongoDB
   ```
   *(If you prefer running `mongod` manually instead of as a service: `mongod --dbpath C:\data\db --replSet rs0 --bind_ip 127.0.0.1`.)*

4. **Initialize the replica set once** using `mongosh`:
   ```powershell
   mongosh "mongodb://127.0.0.1:27017" --eval "rs.initiate({_id: 'rs0', members: [{_id: 0, host: '127.0.0.1:27017'}]})"
   ```

5. **Verify the replica set status** (confirm `myState` is `1` / `PRIMARY`):
   ```powershell
   mongosh "mongodb://127.0.0.1:27017/tce-connect-dev?replicaSet=rs0" --eval "rs.status().myState"
   ```

### 2. Backend
```powershell
cd backend
npm install
Copy-Item .env.example .env   # Fill in local dev values
npm run dev                   # Starts API on http://localhost:5000
```

In `backend/.env`, use the local replica set URI:
```env
NODE_ENV=development
MONGODB_URI=mongodb://127.0.0.1:27017/tce-connect-dev?replicaSet=rs0
JWT_SECRET=<your-random-secret>
ADMIN_PASSWORD=<min-6-char-password>
```

> **Safety check:** When `NODE_ENV` is not `"production"`, the backend server, `create-admin.js`, all seed scripts, and `check-duplicates.js` refuse any `MONGODB_URI` whose host is not `localhost` or `127.0.0.1`. Production (Render) sets `NODE_ENV=production` and continues using MongoDB Atlas.

### 3. Create the Admin Account (Local)

With `ADMIN_PASSWORD` set in `backend/.env` (or passed for the current session):
```powershell
cd backend
$env:ADMIN_PASSWORD = "your-local-admin-password"
npm run create-admin
```
This creates `admin@tce.edu` if it does not already exist.

### 4. Create an Organizer with a Club Name (Local)

Start the backend (`npm run dev`), then log in as admin and call `POST /api/admin/organizers` with a `clubName`:

```powershell
# 1. Log in as admin to get a JWT token
$adminSession = Invoke-RestMethod `
  -Method Post `
  -Uri "http://localhost:5000/api/admin/login" `
  -ContentType "application/json" `
  -Body (@{
    email = "admin@tce.edu"
    password = "your-local-admin-password"
  } | ConvertTo-Json)

$headers = @{ Authorization = "Bearer $($adminSession.token)" }

# 2. Create an organizer assigned to a club
Invoke-RestMethod `
  -Method Post `
  -Uri "http://localhost:5000/api/admin/organizers" `
  -Headers $headers `
  -ContentType "application/json" `
  -Body (@{
    name = "AI Association Organizer"
    email = "ai-org@tce.edu"
    password = "your-local-organizer-password"
    department = "CSE"
    clubName = "AI Association"
  } | ConvertTo-Json)
```

You can also map legacy club emails via `CLUB_AI_ASSOCIATION_EMAIL`, `CLUB_FORGE_EMAIL`, and `CLUB_DATA_INTELLIGENCE_EMAIL` in `backend/.env`, though `clubName` stored on the organizer account takes priority.

Run backend tests:
```powershell
cd backend
npm test
```

### 5. Frontend
```bash
cd frontend
npm install --legacy-peer-deps
cp .env.example .env   # Optional: defaults to http://localhost:5000/api
npm run dev            # Starts Vite dev server on http://localhost:8080
```

Run frontend tests, lint, and production build:
```bash
cd frontend
npm test
npm run lint
npm run build
```

### 6. Mobile
```bash
cd mobile
npm install
cp .env.example .env   # Optional: defaults to http://localhost:5000/api
npm start
```

## Deployment & Automatic Backend Wake-Up (Atlas + Render + Vercel)

The React app wraps routes in `BackendConnectionProvider` (`frontend/src/context/BackendConnectionContext.tsx`), which probes `GET /health` before mounting API-calling pages. If the Render free-tier backend is sleeping, the request wakes it up while displaying the status screen configured in `frontend/src/config/connection.ts`:

- Per-request timeout: `10s`
- Retry interval: `3s`
- Switch from `CONNECTING` (`"Connecting to the server..."`) to `WAKING_UP` (`"Starting the application server. This may take up to a minute..."`) after: `5s`
- Total timeout (`CONNECTION_FAILED`, `"Unable to connect to the server. Please try again."` + **Retry** button): `120s`
- Ready condition: **HTTP `200`** **and** JSON body `{"status":"ok"}` (HTML pages, `503`, network errors, and CORS errors trigger a retry).
- If the backend goes to sleep while a tab stays open, a failed API call (network error, `502`/`503`/`504`, or HTML response) returns the app to the wake-up flow **without** automatically resending the failed request (so write requests are never duplicated).
- No keep-alive pings or cron jobs are used.

### Step 1: MongoDB Atlas (Database)

1. Sign in to [MongoDB Atlas](https://www.mongodb.com/cloud/atlas) and create an **M0 Free** cluster.
2. Under **Database Access**, create a database user with a strong generated password and **readWrite** access to your production database.
3. Under **Network Access**, allow Render's outbound IPs (or `0.0.0.0/0` if Render's dynamic IPs are used; restrict further if using static IPs on a paid plan).
4. Click **Connect → Drivers** and copy the `mongodb+srv://...` connection string. Replace `<password>` and specify your database name (e.g., `/tce-connect`). Never commit this URI to Git.

### Step 2: Render (Backend)

1. Push the repository to GitHub (after reviewing and approving changes).
2. In [Render](https://render.com/), create a **New → Web Service** (or import `backend/render.yaml` as a Blueprint).
3. Configure the service:
   - **Root Directory:** `backend`
   - **Runtime:** Node
   - **Plan:** Free
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/health`
4. Add environment variables in Render's **Environment** tab:
   - `NODE_ENV=production`
   - `MONGODB_URI=<your MongoDB Atlas connection string>` *(secret)*
   - `JWT_SECRET=<random 32+ character secret>` *(secret)*
   - `FRONTEND_URL=https://<your-frontend>.vercel.app` *(exact origin, no trailing path; required in production)*
   - Leave `PORT` unset on Render (Render injects `PORT`, typically `10000`, and the backend listens on `process.env.PORT`).
5. Deploy and verify `https://<your-backend>.onrender.com/health` returns HTTP `200` with `{"status":"ok"}`.

### Step 3: Vercel (Frontend)

1. In [Vercel](https://vercel.com/), import the GitHub repository.
2. Configure the project:
   - **Root Directory:** `frontend`
   - **Framework Preset:** Vite
   - **Install Command:** `npm install --legacy-peer-deps` *(or `npm install` if peer versions are aligned)*
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Add the public environment variable in Vercel (**Settings → Environment Variables**):
   - `VITE_API_URL=https://<your-backend>.onrender.com` *(either origin or `.../api` is accepted; only public values may use the `VITE_` prefix)*
4. Deploy and copy the production Vercel URL (e.g., `https://your-app.vercel.app`).
5. Confirm Render's `FRONTEND_URL` matches the exact Vercel production origin (and redeploy Render if you changed it).

### Environment Variables Reference

| App | Variable | Required | Visibility | Example |
|---|---|---|---|---|
| Frontend (Vercel) | `VITE_API_URL` | Yes | Public | `https://your-backend.onrender.com` (or `http://localhost:5000/api`) |
| Backend (Render) | `PORT` | Injected by Render (local default `5000`) | Public | `10000` |
| Backend (Render) | `NODE_ENV` | Yes | Public | `production` |
| Backend (Render) | `MONGODB_URI` | Yes | Secret | `mongodb+srv://...` |
| Backend (Render) | `JWT_SECRET` | Yes | Secret | Random 32+ char string |
| Backend (Render) | `FRONTEND_URL` | Yes in production | Public | `https://your-frontend.vercel.app` |
| Backend (optional) | `CLUB_AI_ASSOCIATION_EMAIL`, `CLUB_FORGE_EMAIL`, `CLUB_DATA_INTELLIGENCE_EMAIL` | No | Public/Config | `aia@tce.edu` |
| Backend (optional) | `EMAIL_MODE`, `BREVO_API_KEY`, `MAIL_FROM` | No | Secret (`BREVO_API_KEY`) | `console` or `brevo` |
| Backend (scripts only) | `ADMIN_PASSWORD`, `ORGANIZER_PASSWORD` | Seeds only | Secret | Strong password |

### How to Test a Cold Start

**Local delayed-start simulation:**
1. Stop the backend server (leave local MongoDB running).
2. Start the frontend (`cd frontend && npm run dev`) and open `http://localhost:8080` in a browser.
3. Verify the screen shows `"Connecting to the server..."` for the first 5 seconds, then switches to `"Starting the application server. This may take up to a minute..."`.
4. Wait ~30 seconds, then start the backend (`cd backend && npm run dev`).
5. Verify the frontend automatically finishes connecting once `GET /health` returns HTTP `200 {"status":"ok"}`, removes the loading screen, and stops polling `/health`.

**Real Render cold start:**
1. Wait at least 15 minutes with zero requests hitting your Render free-tier service (or verify in Render Logs that the service spun down due to inactivity).
2. Open your Vercel URL in a fresh browser tab with DevTools **Network** tab open.
3. Confirm the initial request goes to `https://<your-backend>.onrender.com/health` (not an `/api/*` endpoint).
4. Confirm the loading message transitions from `"Connecting to the server..."` to `"Starting the application server. This may take up to a minute..."` while Render boots.
5. Once `/health` returns HTTP `200` with `{"status":"ok"}`, confirm the main app renders and no further `/health` requests are sent.

> **Free-tier limitations:** Render Free services sleep after 15 minutes of inactivity and instance-hour limits apply. Cold starts typically take 30–60 seconds. For always-on public traffic, upgrade to a paid Render instance.

## Documentation

- [API Contract](docs/API_CONTRACT.md)
- [Workflow Plan](docs/TCE_CONNECT_WORKFLOW.md)
- [Deployment Guide](DEPLOYMENT.md)
- [Production Checklist](PRODUCTION_CHECKLIST.md)
- [Testing Guide](TESTING_GUIDE.md)
- [Admin Panel Guide](ADMIN_PANEL_GUIDE.md)
- [Backend Seeding Guide](backend/SEEDING_GUIDE.md)

## License

MIT
