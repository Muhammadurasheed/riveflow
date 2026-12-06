---
name: privacy-and-visibility
description: >-
  Enforce RiveFlow's "Most Private Choice Wins" visibility engine, PII
  redaction, Split member hashed token access, and Medical category locks. Use
  when building public read models, contributor feeds, CSV exports, or logs.
---

# Privacy & Visibility Enforcement

## Core Rule: Most Private Choice Wins
Effective public/organiser visibility is ALWAYS the stricter of the Flow's `ledgerVisibility` setting and the contributor's `identityMode` / `amountHidden`:

| `identityMode` | Public Sees | Organiser Sees | Rive Ops (Internal) |
|---|---|---|---|
| `PUBLIC_NAME` | Full name (unless Flow is `NAMES_ONLY`/`TOTALS_ONLY`) | Name + email | Everything |
| `FIRST_NAME` | `"Amina O."` | Name + email | Everything |
| `ANON_TO_PUBLIC` | `"Anonymous"` | Name + email | Everything |
| `ANON_TO_ALL` | `"Anonymous"` | `"Anonymous"` (amount only, **NO name/email**) | Everything (audit/fraud) |

- If `amountHidden === true` or Flow is `NAMES_ONLY` / `TOTALS_ONLY`, public feed omits numeric amount (`"contributed"`).
- **Mandatory Rules:**
  - Route EVERY public Flow response, SSE event payload, Verify page (`/verify/[code]`), and CSV export through the single pure `effectiveVisibility()` mapper.
  - Never expose `contributorEmail`, `Payee.accountNumberEnc`, `FlowMember.accessTokenHash`, or `DRAFT` existence (return identical `404` for missing and draft slugs).
  - Medical category forces anonymity options ON and defaults Proof visibility to `CONTRIBUTORS` or `REVIEWERS_ONLY`.
