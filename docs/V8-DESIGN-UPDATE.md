# TUPAD v8 — Modern responsive design

## What changed
- Correct official TUPAD name throughout the prominent landing and program description: **Tulong Panghanapbuhay sa Ating Disadvantaged/Displaced Workers**.
- Modernized the landing page with a softer, unified blue identity, refined hero borders/shadows, green same-tab Register Now button, and locally hosted program previews.
- Rebuilt the program-selection **presentation**: a clear hero, three-step orientation, responsive multi-column cards, full-poster fronts, colorful backs with icons and easy-to-find Register buttons, program guidance, and an animation control. All seven keys and registration routes remain unchanged.
- Used optimized **680-pixel wide WebP poster images**, generated from the original 941 × 1672 PNG files. The original PNG sources remain in the source `img/` directory; the website serves `/public/img/*.webp`.
- Modernized the presentation of the four-page PESO registration: clearer brand header, selected program title, progress stepper, spacious fields, softer panels, improved table styling, readable mobile layouts, accessible focus states, and a clearer navigation bar.
- Preserved **all 90 form controls**, their names and values, the four page sequence, draft autosave behavior, signature capture, review step and submission mechanism.
- Did **not change** the database schema, PostgreSQL operations, admin routes, authentication code, or the Google synchronization service.

## Files to edit for future design changes
- Landing: `public/index.html`, `public/css/landing.css`, `public/css/landing-modern.css`
- Programs: `public/programs.html`, `public/css/programs.css`, `public/css/programs-modern.css`, `public/js/programs.js`
- Registration: `public/registration.html`, `public/css/registration.css`, `public/css/registration-modern.css`, `public/js/registration.js`
- Images: `public/img/*.webp` (optimized), `img/*.png` (original design source)
- Staff login: `/pesoadmin` (not linked publicly)

## GitHub and Railway deployment

Extract and upload **the contents** of this project at the GitHub repository root, not under another nested folder. In Railway's TUPAD website service:

- Root Directory: `/`
- Build Command: `npm run build`
- Start Command: `npm start`
- Healthcheck Path: `/health`
- Public Networking: the same service/domain and the server's assigned `PORT`

**Do not** regenerate or change your working `DATABASE_URL`, `DATA_ENCRYPTION_KEY`, `DUPLICATE_HMAC_KEY`, `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH`, or your PostgreSQL database. The update is predominantly HTML/CSS/images.

After deployment, verify `/`, `/programs.html`, `/registration.html?program=skillpass`, `/pesoadmin`, and `/health`. Perform a fictitious registration and confirm it reaches the admin dashboard before collecting real records.

## Verification

- `npm run build` — verifies source scripts, required CSS, and poster image files.
- `npm test` — checks routes, form availability, database readiness failures, admin security paths and the seven program keys.
- Browser previews at 390, 768 and 1440 pixel widths; checked no horizontal viewport overflow and functional flip-card transitions.

For production, verify against your real Railway PostgreSQL service; local tests cannot confirm the live infrastructure.
