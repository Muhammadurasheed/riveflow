---
name: image-asset-pipeline
description: >-
  Process raw Gemini-generated .jfif/.png images from assets/ into stripped-EXIF
  AVIF/WebP assets and blur placeholders inside frontend/public/images/. Use
  in Phase 0 or whenever adding or updating visual assets.
---

# Image Asset Pipeline

1. **Source Assets:** Raw Gemini generations live in `assets/images/` and `assets/illustrations/` (currently `.jfif`).
2. **Processing (`frontend/scripts/optimize-assets.mjs` using `sharp`):**
   - Strip all EXIF/metadata.
   - Resize/crop cleanly per `DESIGN.md` §7 (`I1` 2400×1350 & 1080×1350; covers `1280×720`; illustrations `800×800` / `640×640` / `800×600`).
   - Export `.avif` + `.webp` into `frontend/public/images/` (and `.png` for `I13`, `I14`–`I16`, `I17` used by `next/og` / PDFs).
   - Generate a `24px`-wide blurred base64 `blurDataURL` manifest (`frontend/src/lib/images.ts`) with meaningful `alt` text.
3. **Runtime Rules:** Use `next/image` with explicit `sizes` and `placeholder="blur"`. Set `priority` ONLY on hero (`I1`) and public Flow cover (`S16`). Apply `dark:brightness-[0.92]` on photos in dark mode.
