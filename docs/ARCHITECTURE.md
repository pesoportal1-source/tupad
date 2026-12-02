# TUPAD Portal — folder map and maintenance guide

The organization follows the **same separation-of-concerns pattern** as the PESO Job Portal: a small root server, `src/` for application code, shared core functions, feature-specific routes, and self-contained frontend pages. The TUPAD website deliberately continues to serve plain HTML/CSS/JavaScript from `public/`; moving them into a Vite build would change a working deployment for no functional gain.

```text
TUPAD-Portal/
├── server.js                  Tiny Railway entry point
├── package.json               Build, start and test commands
├── .env.example               Variable names only — never real keys
├── src/
│   ├── core/
│   │   ├── programs.js         Seven fixed program IDs and names
│   │   ├── security.js         AES-GCM / HMAC / staff password utilities
│   │   ├── store.js            PostgreSQL drafts, submissions, sessions and reports
│   │   └── validation.js       PESO application validation
│   ├── services/
│   │   ├── google.js           Optional Google Sheets/Drive synchronization
│   │   └── pdf.js              Receipt PDF generator
│   └── server/
│       ├── app.js              HTTP server and error boundary
│       ├── bootstrap.js        Database startup and Railway listen
│       ├── router.js           API dispatcher and /health
│       ├── constants.js        Paths, allowed statuses and port
│       ├── http.js             JSON, errors and response security headers
│       ├── auth.js             Staff sessions, CSRF, cookie helpers
│       ├── rate-limit.js       Request limiting
│       ├── reports.js          Filters and safe CSV formatting
│       ├── static.js           Public assets + private staff page
│       ├── views/
│       │   └── pesoadmin.html   Private staff dashboard HTML
│       └── routes/
│           ├── drafts.js       Encrypted server-side draft endpoints
│           ├── applications.js Submissions and PDF receipt endpoints
│           └── staff.js        Login, admin dashboard APIs, reports
├── public/
│   ├── index.html             Landing page
│   ├── programs.html          Seven flip cards
│   ├── registration.html      Original FOUR PESO form pages, unchanged
│   ├── privacy.html           Privacy notice (review before launch)
│   ├── css/                   base + page-specific stylesheets
│   ├── js/                    landing + programs + registration + admin scripts
│   └── img/                   Images actually served by the site
├── img/                        Source poster files; not public web assets
├── sql/schema.sql             Existing PostgreSQL schema; no migration here
├── google-apps-script/Code.gs Optional Google endpoint; deployment unchanged
├── scripts/                   Build verification + staff password hash helper
├── tests/                     Offline smoke and simulated route tests
└── docs/                      Setup, architecture and launch checklist
```

## Where to make changes

| Desired edit | Files to edit |
| --- | --- |
| Landing page design | `public/index.html`, `public/css/landing.css`, `public/js/landing.js` |
| Program posters, flip effects and labels | `public/programs.html`, `public/css/programs.css`, `public/js/programs.js` |
| PESO registration appearance / behavior | `public/registration.html`, `public/css/registration.css`, `public/js/registration.js` |
| Admin dashboard UI | `src/server/views/pesoadmin.html`, `public/css/admin.css`, `public/js/admin.js` |
| Application validation (no field changes) | `src/core/validation.js` |
| PostgreSQL record queries | `src/core/store.js` and controlled changes to `sql/schema.sql` |
| Form submit / receipt API | `src/server/routes/applications.js` |
| Draft API | `src/server/routes/drafts.js` |
| Staff login, status and CSV routes | `src/server/routes/staff.js` |
| Receipt PDF layout | `src/services/pdf.js` |
| Google Sheets/Drive sync | `src/services/google.js`, `google-apps-script/Code.gs` |
| Headers, static files, network handling | `src/server/http.js`, `src/server/static.js`, `src/server/app.js` |

## Stable interfaces — do not rename casually

- Keep `server.js` at repository root; Railway starts it via `npm start`.
- Keep public page URLs `/`, `/programs.html`, `/registration.html`, `/privacy.html`. Staff sign-in is available only at `/pesoadmin`; legacy `/admin.html` is blocked.
- Preserve all the existing PESO form field names, all **seven** program keys, `/api/` endpoints and database table/column names.
- `DATABASE_URL`, `DATA_ENCRYPTION_KEY`, `DUPLICATE_HMAC_KEY`, `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH`, `NODE_ENV` remain the same Railway variables.
- **Never** regenerate encryption/HMAC keys once production data exists without a carefully planned migration and backup.
- Do not expose source modules, SQL files or `.env` settings under `public/`.

## Keeping updates safe

1. Make changes on a GitHub staging branch or separate staging Railway environment, not directly on the production branch.
2. Run `npm run build` and `npm test` in CI / Railway (Node is not required on the office PC when using GitHub web uploads and Railway builds).
3. Confirm `/health` and the landing/program pages. With a staging Postgres database and fictional applicant, test drafts, form submission, receipt and staff actions.
4. Deploy to production after checks; never point staging at the production database.

The backend refactor **does not change** user-facing design or the original four-page PESO form. The package does not add automatic notifications, application tracking, or smart form fields.
