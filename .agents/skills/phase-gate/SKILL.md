---
name: phase-gate
description: >-
  Close a RiveFlow build phase (/phase-gate <id>). Use when finishing a phase
  to generate docs/phase-gates/PHASE-<id>-GATE.md with exact manual dashboard
  steps, smoke tests, proof checklist, and Go/No-Go criteria, then stop.
---

# Phase Gate Ritual

When implementation and tests for a phase are complete, **STOP coding** and create `docs/phase-gates/PHASE-<id>-GATE.md` with these exact 7 sections:

1. **What Was Built** (max 5 concise bullet lines).
2. **DO THIS NOW** (numbered, zero-ambiguity instructions assuming the reader has never used that dashboard before):
   - For EVERY required account/service (Supabase, Firebase, Upstash, Kora, Cloudinary, Resend, Render, Vercel, cron-job.org, Sentry): give the **exact website URL**, **exact menu/button clicks** to retrieve each credential, **exact variable name**, and **exact destination** (`backend/.env`, `frontend/.env.local`, Render dashboard, or Vercel dashboard — never paste real secret values in chat/markdown).
   - List exact terminal commands to run locally, in order, with expected output. Use `frontend/.env.local` for public browser configuration; keep server secrets in `backend/.env`.
3. **SMOKE TEST** (exact terminal commands with expected output + exact browser clicks at `360px` and `1280px`).
4. **PROOF** (exact items the user should paste back or verify before continuing).
5. **GO / NO-GO Criteria** (explicit pass/fail checklist for the next phase).
6. **ROLLBACK** (exact git/migration revert commands if needed).
7. **Decisions & Deviations** (anything added to `docs/DECISIONS.md` or deferred).

Paste the gate summary in chat and wait for `GATE PASSED` before starting the next phase.
