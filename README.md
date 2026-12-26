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
- MongoDB Atlas (dev/test cluster) or local MongoDB instance

### 1. Backend
```bash
cd backend
npm install
cp .env.example .env   # Fill in your dev/test values
npm run dev            # Starts API on http://localhost:5000
```

Run backend tests:
```bash
cd backend
npm test
```

### 2. Frontend
```bash
cd frontend
npm install --legacy-peer-deps
cp .env.example .env   # Optional: defaults to http://localhost:5000/api
npm run dev            # Starts Vite dev server on http://localhost:8080
```

### 3. Mobile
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
