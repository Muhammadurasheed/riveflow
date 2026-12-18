# RiveFlow

Collective payments where a group pays toward one shared obligation with a verified payee, contributor-visible ledger, and verifiable QR receipts.

## Repository Layout

```text
riveflow/
├─ backend/          # NestJS API (port 4000) + Prisma + pg-boss + OpenAPI
├─ frontend/         # Active Next.js App Router UI (Vercel root)
├─ riveflow-frontend/ # Additional app source retained in the repository
├─ render.yaml       # Render backend deployment blueprint
└─ .github/          # CI workflows
```

> `frontend/` and `backend/` are strictly independent (no npm workspaces, no cross-folder imports). The sole contract between them is `backend/openapi.json`, consumed in `frontend/` via `npm run gen:api`.

## Local Quick Start

1. **Backend:**
   ```bash
   cd backend
   cp -n .env.example .env   # preserves any existing credentials
   npm install
   npx prisma generate
   # Use a development DATABASE_URL and DIRECT_URL before running migrations.
   npx prisma migrate dev
   npm run start:dev
   ```
   Verify `http://localhost:4000/health` and Swagger docs at `http://localhost:4000/docs`.

2. **Frontend:**
   ```bash
   cd frontend
   cp -n .env.example .env.local   # preserves any existing Firebase settings
   npm ci
   npm run gen:api
   npm run dev
   ```
   Set the existing Firebase web app values in `.env.local`. Set
   `NEXT_PUBLIC_API_URL` to the backend URL. Do not copy backend service
   credentials into the frontend environment.
   Open `http://localhost:3101`.

The existing Vercel project continues to use `frontend/` as its root. Keep its
environment variables and project settings unchanged. If the public app URL
changes, update `FRONTEND_ORIGIN` and `PUBLIC_APP_URL` in the Render backend
environment.
