# RiveFlow — Deployment Guide (`docs/DEPLOY.md`)

## 1. Backend API on Render (`backend/`)
1. Create a **New Web Service** in [Render](https://dashboard.render.com) connected to your GitHub repo.
2. Render automatically reads `render.yaml` (`rootDir: backend`, `buildCommand: npm ci && npx prisma generate && npm run build`, `startCommand: npm run start:prod`, `healthCheckPath: /health`).
3. Add all environment variables listed in `backend/.env.example` inside Render's **Environment** tab (use **Supabase Pooled URL** for `DATABASE_URL` and **Direct URL** for `DIRECT_URL`).
4. **Uptime Keep-Alive (Hackathon Free Tier):**
   - Create a free monitor on [cron-job.org](https://cron-job.org).
   - URL: `https://<your-render-service>.onrender.com/health`
   - Schedule: **Every 5 minutes**.
5. **Production Blocker:** Before accepting real user funds, upgrade the Render service from `free` to **Starter ($7/mo)** so the API never sleeps or cold-restarts during webhooks or payouts.

## 2. Frontend Web on Vercel (`frontend/`)
1. Keep the existing Vercel project to preserve its environment variables and credentials.
2. Keep the existing **Root Directory** set to `frontend`.
3. Keep the **Next.js** framework preset, Node.js version, and default build output.
4. Keep the existing environment variables and Firebase web app values.
5. Do not copy server credentials from `backend/.env` into the frontend environment.
6. If the Vercel URL changes, update Render's `FRONTEND_ORIGIN` and `PUBLIC_APP_URL` values so CORS and payment return links use the new origin.
