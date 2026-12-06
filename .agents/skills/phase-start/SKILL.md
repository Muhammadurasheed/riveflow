---
name: phase-start
description: >-
  Start any RiveFlow build phase cleanly (/phase-start <id>). Use when starting
  Phase 0 through Phase 7 to load the required blueprint sections, Kora notes,
  and matching skills before writing code.
---

# Phase Start Ritual

Follow this exact sequence before touching any source file:

1. **Identify the Phase ID** (`0`, `1`, `2A`, `2B`, `3A`, `3B`, `4`, `5`, `6`, `7`).
2. **Read Canonical Docs:**
   - `GEMINI.md`
   - `docs/RIVEFLOW_BLUEPRINT.md` (the exact section for this phase plus §2 Data Model)
   - `docs/DECISIONS.md`
   - `docs/KORA_NOTES.md` (for Phases `0`, `2A`, `3A`, `6`, `7`)
   - `DESIGN.md` (for Phases `1`, `2B`, `3B`, `4`, `5`, `6`, `7`)
3. **Read the Existing Repo:** Inspect existing files in `backend/` and/or `frontend/` plus `backend/openapi.json` so naming, DTO error shapes, and conventions stay 100% consistent.
4. **Load Relevant Skills** from `.agents/skills/` matching the phase domain.
5. **Present Plan & Wait:** Output a concise plan listing:
   - Summary of how existing pieces connect
   - Exact files you will create or edit
   - Tests you will write (failing-first for money/privacy logic)
   - Any contract ambiguity or `KORA_NOTES.md` gap found
   Wait for user approval before writing implementation code.
