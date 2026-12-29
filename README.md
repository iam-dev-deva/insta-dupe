# insta-dupe

React/Vite application with a separate Node API backend and Turso database.

## Requirements

- Node.js 22 or newer
- npm
- Turso database URL and auth token

## Environment variables

Create `.env.local` in the project root:

```env
TURSO_DATABASE_URL=libsql://your-database.turso.io
TURSO_AUTH_TOKEN=your-turso-auth-token
```

Do not commit `.env.local`. The backend server loads it automatically for local runs.

## Combined Vite development server

Install dependencies and start Vite:

```powershell
npm install
npm run dev
```

Open the URL printed by Vite (normally `http://localhost:5173`).

## Separate frontend and backend locally

Install dependencies:

```powershell
npm install
```

Start the backend on port 3000:

```powershell
npm run backend
```

In another terminal, set the backend URL and start the frontend on port 3001:

```powershell
$env:BACKEND_URL="http://127.0.0.1:3000"
$env:PORT="3001"
npm run frontend
```

Open `http://127.0.0.1:3001`.

The frontend server builds `dist/` and proxies `/api/*` requests to `BACKEND_URL`.

## Build

```powershell
npm run build
```

## Railway

Create one backend service and one frontend service.

### Backend service

- Start command: `npm run backend`
- Environment variables:
  - `TURSO_DATABASE_URL`
  - `TURSO_AUTH_TOKEN`
- Generate a public backend domain.

### Frontend service

- Start command: `npm run frontend`
- Environment variable:
  - `BACKEND_URL=https://<backend-public-domain>`
- Generate a public frontend domain.

The frontend server builds the application before starting and proxies `/api/*` to the backend.

## Security

Treat Turso auth tokens as secrets. If a token has been shared publicly or in chat, revoke it and create a replacement in the Turso dashboard.
