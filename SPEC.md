# System Design: MERN Stack Application Deployment with Automatic Backend Wake-Up

## 1. Project Overview

Deploy a MERN stack web application using separate frontend and backend hosting platforms.

- Frontend: Vercel
- Backend: Render
- Database: MongoDB Atlas
- Frontend Framework: React.js
- Backend Framework: Node.js and Express.js
- Database: MongoDB
- Source Code Management: GitHub

**Primary Objective:**

When a user opens the frontend website, the application should automatically send an initial request to the backend. If the backend is sleeping due to Render's free-tier inactivity policy, this request should trigger the backend wake-up process.

The frontend should display a loading screen until the backend becomes available.

## 2. System Architecture

USER
  |
  v
VERCEL – FRONTEND HOSTING
  |
  | User opens website
  v
REACT APPLICATION LOADS
  |
  v
BACKEND CONNECTION MANAGER
  |
  | Sends initial health-check request
  v
RENDER – BACKEND HOSTING
  |
  | Backend is already running?
  |
  +------ YES ------> Return HTTP 200
  |
  +------ NO -------> Render starts sleeping service
                         |
                         v
                    Backend initialization
                         |
                         v
                    Return HTTP 200
  |
  v
FRONTEND CONNECTION VERIFIED
  |
  v
DISPLAY APPLICATION
  |
  v
NORMAL API COMMUNICATION
  |
  v
MONGODB ATLAS DATABASE

## 3. Backend Wake-Up Mechanism

1. Create a dedicated `/health` endpoint in the Express backend.
2. When the React frontend loads, automatically send a request to the backend health endpoint.
3. If the backend is sleeping, Render receives the request and starts the service.
4. The frontend should periodically retry the health-check request until the backend responds successfully.
5. Once the backend returns HTTP 200, mark the backend as ready.
6. Allow normal API requests only after the backend connection is established.

## 4. Frontend Connection States

The frontend should support the following states:

- INITIALIZING: Frontend application is loading.
- CONNECTING: Sending a request to the backend.
- WAKING_UP: Backend is taking time to start.
- CONNECTED: Backend is responding successfully.
- CONNECTION_FAILED: Backend could not be reached after the configured retry attempts.

## 5. User Interface Behaviour

When the user opens the website:

**State 1 – Connecting**

Display:
"Connecting to the server..."

**State 2 – Backend Waking Up**

Display:
"Starting the application server. This may take up to a minute..."

**State 3 – Connected**

Automatically remove the loading screen and display the main application.

**State 4 – Connection Failed**

Display:
"Unable to connect to the server. Please try again."

Provide a Retry button.

## 6. Backend Implementation Requirements

- Implement an Express `/health` endpoint.
- Return HTTP 200 when the backend is ready.
- Use appropriate HTTP status codes.
- Ensure the backend starts listening on the port provided by Render.
- Initialize MongoDB connection properly.
- Do not expose database credentials or secret keys.
- Configure production CORS to allow the Vercel frontend domain.

## 7. Frontend Implementation Requirements

- Implement a reusable backend connection manager.
- Trigger the health-check when the application initially loads.
- Implement retry logic with a reasonable interval.
- Use a request timeout to prevent indefinite waiting.
- Display appropriate loading and error states.
- Prevent normal API requests until the backend is ready.
- Provide a manual retry option.
- Avoid unnecessary repeated backend requests after a successful connection.

## 8. Environment Variables

### Frontend – Vercel

VITE_API_URL=https://your-backend.onrender.com

### Backend – Render

PORT=10000
MONGODB_URI=your_mongodb_atlas_connection_string
JWT_SECRET=your_secure_secret
FRONTEND_URL=https://your-frontend.vercel.app
NODE_ENV=production

Note: Add the actual values through the respective hosting platform's environment variable settings. Never commit secrets to GitHub.

## 9. Security Requirements

- Configure CORS to allow only trusted frontend origins.
- Use HTTPS for all production communication.
- Keep MongoDB credentials exclusively in backend environment variables.
- Implement secure authentication and authorization.
- Validate incoming API requests.
- Apply appropriate rate limiting.
- Never expose sensitive server information through the health endpoint.

## 10. Important Hosting Limitations

- Render Free services sleep after 15 minutes of inactivity.
- The initial health-check request can trigger the backend wake-up process.
- Backend startup may take approximately one minute.
- Frontend loading screens should remain visible until the backend responds.
- A frontend-triggered wake-up does not guarantee that the backend will remain active indefinitely.
- Render free-tier instance-hour limits still apply.
- For reliable public production usage, consider an always-on paid backend service.

## 11. Expected Result

When a visitor opens the Vercel frontend URL:

1. React application loads.
2. Frontend automatically contacts the Render backend.
3. Render wakes up the backend if it is sleeping.
4. Frontend waits and retries if necessary.
5. Backend confirms readiness.
6. Main application becomes accessible.
7. Users can perform normal operations with MongoDB Atlas.

**Final Goal:** Provide a smooth user experience by automatically initiating backend availability checks and handling Render's free-tier cold-start delay without requiring users to manually visit the backend URL.