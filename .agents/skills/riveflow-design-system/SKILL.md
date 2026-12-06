---
name: riveflow-design-system
description: >-
  Apply RiveFlow's Apple/Google/Kora UI design tokens, typography, FlowVessel
  physics, ResponsiveSheet overlays, and accessibility rules per DESIGN.md.
  Use for any frontend UI component, layout, or styling task.
---

# RiveFlow Design System

**Read `DESIGN.md` completely before building UI.**

## Non-Negotiable UI Rules
1. **Tokens & Themes:** Use CSS variables (`--paper` `#F8F6F1` / `#071317`, `--river-700` `#0B5D63` / `#4CC3C8`, `--sun` `#F4A340`, etc.) across both light and dark modes. Never hardcode raw hex colors in components.
2. **Typography:** `Inter` for all UI & money (`tabular-nums`, `0.6em` baseline-raised currency symbol); `Fraunces` 600 strictly for display headlines, public Flow titles, and celebration moments.
3. **Motion & `<FlowVessel/>`:** Animate ONLY `transform` and `opacity`. Always support `prefers-reduced-motion` AND `navigator.connection?.saveData` / low `deviceMemory` (`<=2`) with a static fill + cross-fade number fallback.
4. **Overlays (`DESIGN.md` §6):** Use `ResponsiveSheet` (`vaul` bottom sheet `<768px`, `480px` right side sheet `>=768px`) for Contribute, Pledge, Report, Nudge, Cash, Payout, Share, and detail inspectors. Centered dialogs ONLY for destructive confirmations. **Never use toasts for payment results.**
5. **Resilience:** Every route/component handles Loading (skeletons), Empty (`E1`–`E4`), Error (plain Nigerian-English + recovery button), and Offline (`E6`) states cleanly at `360px` width and `48×48px` min touch targets.
