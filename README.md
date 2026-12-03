# LinguaFlow AI Frontend

React + TypeScript + Vite web application for LinguaFlow AI (`@linguaflow/web`), built to integrate with the NestJS backend in `../backend`.

## Tech Stack

- **React 19** + **TypeScript** (strict mode)
- **Vite** + **Tailwind CSS v4**
- **React Router** (`react-router-dom`)
- **Zustand** (auth & session media state)
- **Axios** (REST client with JWT Bearer & refresh token flow at `/api/v1`)
- **Socket.IO Client** (realtime `/realtime` namespace for live meeting audio chunks & transcripts)
- **React Hook Form** + **Zod**
- **Lucide React**

## Setup & Local Development

1. Configure environment variables:

```powershell
Copy-Item .env.example .env
```

Default `.env` connects to `http://localhost:3000` (matching `API_PORT=3000` and `CORS_ORIGIN=http://localhost:5173` in `backend/.env`).

2. Install dependencies and start the Vite dev server:

```powershell
pnpm install
pnpm dev
```

The app runs on `http://localhost:5173`.

## Verification Commands

```powershell
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```
