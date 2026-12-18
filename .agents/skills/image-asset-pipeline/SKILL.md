---
name: image-asset-pipeline
description: >-
  Add, process, and verify media used by the active RiveFlow Next.js app.
---

# RiveFlow Image and Media Assets

The active app serves media from `frontend/public/media/`. The public
map, photos, and optional motion files in that directory are consumed by the
active app. The retired `frontend/scripts/optimize-assets.mjs` pipeline is not
part of the active build.

## Rules

1. Keep raw source assets in the ignored `assets/` directory. Do not commit raw
   generations, credentials, or temporary processing files.
2. Before adding raster assets, resize them for their display area and strip
   metadata. Prefer WebP or AVIF for photographs and keep a useful alt text.
3. Use `next/image` with explicit `sizes` for page imagery. Use the existing
   media lookup route and slot names for optional globe animations.
4. Reuse user-provided or approved media. Do not generate or add stock imagery.
5. Check every asset URL under `frontend/public/media/` and validate
   its layout at 360px and 1280px.
