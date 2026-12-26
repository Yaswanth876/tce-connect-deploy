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

### 6. Mobile
```bash
cd mobile
npm install
cp .env.example .env   # Optional: defaults to http://localhost:5000/api
npm start
```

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
