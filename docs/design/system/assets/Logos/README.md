# Logos

- `sunrise-school-logo.svg` — Full logo for light surfaces. Sun in #F97316, wordmark outlined in Plus Jakarta Sans Bold, #0F172A. Use in the website header and printable documents.
- `sunrise-school-logo-white.svg` — Full logo for dark surfaces: the sidebar of every portal and dark mode. Sun #F97316, wordmark #FFFFFF.
- `sunrise-school-mark.svg` — Icon-only mark, single ink #F97316. Collapsed sidebar rail, app icons, avatars for the school itself.
- `sunrise-school-mark-white.svg` — Icon-only mark, single ink #FFFFFF, for placing on an orange or photographic plate.
- `favicon.svg` — Favicon, orange mark on a #0F172A rounded tile (32 grid). Next.js: `app/icon.svg`.
- `favicon-32.png`, `favicon-16.png` — Raster favicons for browsers that skip SVG.
- `apple-icon.png` — 180 × 180 home-screen icon, square #0F172A tile (iOS rounds it). Next.js: `app/apple-icon.png`.
- `icon-512.png` — 512 × 512 icon for the web app manifest.

All marks are outlined paths, so they render the same everywhere; never retype the wordmark. The SVGs carry their own colors (they can't inherit CSS color through `<img>`).
