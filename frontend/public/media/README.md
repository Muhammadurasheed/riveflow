# RiveFlow Media Drop-In Slots

Drop your rendered 3D assets or looping animations into this directory (`public/media/`).
The frontend checks for these filenames automatically without requiring code changes:

1. **Hero transfer animation** (checked in order):
   - `public/media/globe-transfers.webm`
   - `public/media/globe-transfers.mp4`
   - `public/media/globe-transfers.gif`

2. **Cross-border route map animation** (checked in order):
   - `public/media/globe-routes.webm`
   - `public/media/globe-routes.mp4`
   - `public/media/globe-routes.gif`

3. **Hero 3D sandstone/glass backdrop** (optional):
   - `public/media/hero-backdrop.webp`
   - `public/media/hero-backdrop.png`
   - `public/media/hero-backdrop.jpg`

All motion slots respect `prefers-reduced-motion` and `Save-Data` settings.
