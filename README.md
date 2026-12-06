# RiveFlow

Collective payments where a group pays toward one shared obligation with a verified payee, contributor-visible ledger, and verifiable QR receipts.

## Repository Layout

```text
riveflow/
├─ backend/    # NestJS API (port 4000) + Prisma + pg-boss + OpenAPI
├─ frontend/   # Next.js 15 App Router (port 3000) + Tailwind v4
├─ render.yaml # Render backend deployment blueprint
└─ .github/    # CI workflows
```

> `frontend/` and `backend/` are strictly independent (no npm workspaces, no cross-folder imports). The sole contract between them is `backend/openapi.json`, consumed in `frontend/` via `npm run gen:api`.

## Local Quick Start

1. **Backend:**
   ```bash
   cd backend
   cp .env.example .env   # fill in your Supabase, Upstash, Firebase, Kora, etc.
   npm install
   npx prisma generate
   npx prisma migrate dev --name init
   npm run start:dev
   ```
   Verify `http://localhost:4000/health` and Swagger docs at `http://localhost:4000/docs`.

2. **Frontend:**
   ```bash
   cd frontend
   cp .env.example .env.local
   npm install
   npm run assets:optimize
   npm run gen:api
   npm run dev
   ```
   Open `http://localhost:3000` to verify live API health connectivity.
