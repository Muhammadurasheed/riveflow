---
name: nextjs-frontend-standards
description: >-
  Enforce Next.js 15 App Router patterns, typed OpenAPI client usage,
  dynamic next/og routes, SSE with ETag polling fallback, and in-app webview
  handling in frontend/. Use for any Next.js route, hook, or data fetch.
---

# Next.js 15 Frontend Standards

1. **Contract-First Types:** Never hand-type backend API responses. Run `npm run gen:api` after any `backend/openapi.json` update and import types from `src/lib/api/schema.d.ts`.
2. **SSR & Privacy Metadata:** Public Flow pages (`/f/[slug]`) MUST server-render initial state, set `robots: { index: false, follow: false }`, and render dynamic OG cards via `next/og` (`1200×630`).
3. **Realtime Hook (`useFlowStream`):** Connect `EventSource` to `/public/flows/:slug/stream`; on connection drop or unsupported proxy, automatically fall back to 8-second ETag-aware TanStack Query polling.
4. **In-App Browser Resilience:** Detect `WhatsApp`, `Instagram`, `FBAN/FBAV`, `Twitter/X`, and `TikTok` user agents before launching Kora Checkout; force Kora **Redirect mode** inside webviews so popup blockers never trap payments. Persist pending `reference` in `localStorage` for reload recovery.
5. **Performance & Boundaries:** Ship `error.tsx` & `global-error.tsx` (plain language, zero stack trace), `not-found.tsx` (`E5`), and `offline` detection (`E6`). Keep client JS lean for 360px 3G/4G Android devices.
