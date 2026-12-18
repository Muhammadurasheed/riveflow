---
name: riveflow-design-system
description: >-
  Preserve the active RiveFlow frontend's editorial visual system, CSS tokens,
  typography, responsive behavior, and existing interaction patterns.
---

# RiveFlow Frontend Design System

The active app lives in `frontend/`. Its visual source of truth is
`src/app/globals.css`, its shared controls are in `src/components/ui.tsx`, and
its layout and font setup are in `src/app/layout.tsx`. Keep the existing UI
language. Do not copy patterns from the retired `frontend/` app.

## Rules

1. **CSS and tokens:** The app uses global CSS, not Tailwind or shadcn. Reuse its
   component classes and tokens: `--canvas`, `--paper`, `--paper-alt`, `--ink`,
   `--ink-soft`, `--ink-muted`, `--line`, `--accent`, `--color-crimson`,
   `--color-gold`, and `--green`. Preserve the existing dark theme.
2. **Typography:** Use the font variables loaded in `src/app/layout.tsx`:
   Bricolage Grotesque and Syne for display, Manrope and Work Sans for UI,
   JetBrains Mono for audit-style details. Keep monetary figures tabular.
3. **Money:** Read API minor units as strings and use `BigInt` for arithmetic.
   Reuse `formatMoney`, `toMinorUnits`, and `progressPercent` from
   `src/lib/money.ts`. Do not use floating-point arithmetic for money.
4. **Shared controls:** Reuse `Button`, `Field`, `CheckboxField`, `SheetModal`,
   `Notice`, and the other components in `src/components/ui.tsx` before adding
   new controls. Keep keyboard focus visible and touch targets at least 48px.
5. **Media:** Reuse approved assets from `public/media/` with `next/image`,
   meaningful alt text, and explicit `sizes`. Do not generate or add stock
   imagery. Keep the existing corridor map asset and its route animation intact
   unless the task specifically changes them.
6. **Motion:** Animate only `transform` and `opacity` where possible. Respect
   `prefers-reduced-motion` and Save-Data, following
   `src/components/globe-motion-slot.tsx`.
7. **Resilience:** Preserve loading, empty, error, and offline states. Keep the
   360px mobile layout usable and avoid horizontal overflow.
