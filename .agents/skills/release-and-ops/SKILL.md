---
name: release-and-ops
description: >-
  Manage RiveFlow deployment configs for Render, Vercel, Supabase, Upstash,
  Sentry, and cron-job.org, plus incident runbooks. Use in Phase 0 and Phase 7.
---

# Release & Operations

1. **Hosting Topology:**
   - `frontend/` -> Vercel (`Root Directory: frontend`).
   - `backend/` -> Render (`rootDir: backend`, `healthCheckPath: /health`).
   - Hackathon uptime safeguard: `cron-job.org` pings `GET /health` every 5 minutes. **Launch Blocker:** Upgrade Render to Starter (\$7/mo+) before handling real funds.
2. **Database Separation:** Never connect Antigravity or MCP tools to `riveflow-demo` or production Supabase—development/testing runs strictly against `riveflow-dev`.
3. **Secrets & Logs:** Never commit `.env*`; verify `.gitignore`. Every `.env.example` documents variable names and purpose. Alerting via Sentry + structured JSON logs.
4. **Runbooks:**
   - *Stuck `PENDING` contribution:* Automatic 2-min `pg-boss` job reconciles via `GET /merchant/api/v1/charges/:reference`.
   - *Stuck `PayoutRequest`:* Startup + 5-min recovery job queries `GET /api/v1/transactions/:reference`.
