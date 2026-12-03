## Public URLs (clean routes)

- `/` — landing page
- `/programs` — choose a TUPAD pathway
- `/register?program=skillpass` — official PESO application (program key retained)
- `/privacy` — applicant privacy notice
- `/pesoadmin` — staff login (authentication required; never linked from public pages)

Old `.html` bookmarks redirect to these paths. Removing `.html` does not make a page secure; protected data remains behind staff authentication and authorization.

# TUPAD Applicant Portal v8 — Modern Responsive Design

**What's new:** Corrected **Disadvantaged/Displaced Workers** wording; updated the landing page, seven-program catalog, and all four registration-step layouts. Form fields, database, staff sign-in, and application APIs are unchanged.

**Quick deploy:** Railway build `npm run build`, start `npm start`, healthcheck `/health`, Root Directory `/`. Keep existing PostgreSQL credentials and encryption keys. Admin login is still at `/pesoadmin`.

See [v8 design update and deployment notes](docs/V8-DESIGN-UPDATE.md).

---

# Rosario PESO — TUPAD Beneficiary & Applicant Portal

**Organized source edition (v6)** · Standard HTML/CSS/JavaScript · Node.js (Railway) · PostgreSQL

This update **reorganizes code rather than redesigning the website**. Its original comic-style landing page, seven program flip cards, four-page PESO Information System form, staff dashboard, secure drafts, PDF acknowledgment, Google synchronization option, and page URLs are preserved. No email/SMS notifications, applicant tracking page, or changed form questions are added.

## Start here

- **[Folder map and where to edit files](docs/ARCHITECTURE.md)**
- **[Railway build/start and troubleshooting guide](docs/RAILWAY-DEPLOYMENT.md)**
- **[Live-deployment checklist](docs/DEPLOYMENT-CHECKLIST.md)**
- **[Google Sheets/Drive setup](docs/GOOGLE-SHEETS-SETUP.md)**
- **[Detailed existing v5 functional notes](docs/ORIGINAL-V5-GUIDE.md)**

## Project layout at a glance

```text
server.js                   # Minimal entry point — DON'T move this
src/core/                  # PostgreSQL, security, PESO validation, program list
src/services/              # PDF receipts and optional Google sync
src/server/routes/         # Draft, application, staff API endpoints
src/server/                # Routing, sessions, startup, HTTP/security helpers
public/                    # Complete public website, HTML/CSS/JS/img
sql/                       # Existing PostgreSQL schema
scripts/                   # Build and hash helper
img/                       # Original source poster assets (not served)
google-apps-script/         # Optional spreadsheet integration
.env.example                 # Variable names only; NOT real credentials
tests/                     # Local/simulated verification suite
docs/                      # Deployment, architecture and operational guides
```

The `package.json` and `server.js` must be at the **GitHub repository root**. Upload the **contents** of the ZIP, not a wrapping directory. Set Railway Root Directory to `/` when those files are at the repository root.

## Railway settings

| Setting | Value |
| --- | --- |
| Builder | Railpack (Node.js) |
| Build command | `npm run build` |
| Start command | `npm start` |
| Healthcheck Path | `/health` |
| Public domain | Assign to the **website service**, not PostgreSQL |
| Database | PostgreSQL in the same project, referenced through `DATABASE_URL` |

**Required website-service variables:** `DATABASE_URL`, `DATA_ENCRYPTION_KEY` (64 hex characters), `DUPLICATE_HMAC_KEY` (a *different* 64-hex key), `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH` and `NODE_ENV=production`. Railway also supplies `PORT` automatically. See `.env.example` for names (never commit real values). **Do not overwrite existing production keys**, because submitted applicant data depends on them.

**Optional:** `GOOGLE_APPS_SCRIPT_URL` and `GOOGLE_APPS_SCRIPT_SECRET` enable a secondary Sheets/Drive copy. PostgreSQL is the actual applicant database. You do **not** need a Railway volume on the Node website service.

## Pages

| URL | Screen |
| --- | --- |
| `/` | Landing page |
| `/programs` | Program selection and flip cards |
| `/register?program=skillpass` | Existing four-page applicant form |
| `/pesoadmin` | Staff login and administration |
| `/privacy` | Draft privacy notice — requires PESO approval |
| `/health` | Service readiness as JSON |

## Checking the refactor

```bash
npm run build
npm test
npm start
```

`npm run build` validates project files and syntax; **no frontend framework or compilation is needed**. `npm test` includes offline page/asset checks and simulated draft, submit, receipt, staff login and CSRF checks. Real PostgreSQL, Railway domains and Google Sheets **cannot be verified** until connected in your deployment.

When `/health` reports `databaseReady:false`, the public pages can load, but registration and staff actions are intentionally unavailable until PostgreSQL and the required security keys are correctly configured. Do not accept real applicants until `databaseReady:true`, `staffConfigured:true`, a fictitious test submission, PDF receipt and staff review all succeed.

**Data safety:** This is a structural refactor with **no database schema migration**. If you already have live records, back up PostgreSQL and keep the original `DATA_ENCRYPTION_KEY` and `DUPLICATE_HMAC_KEY` in Railway unchanged. The original PESO form labels and field names are preserved for database compatibility.

## v7 visual and staff entry update (December 2026)

- The landing page uses the existing Rosario/PESO seals and local program posters with a new full-width responsive blue comic-style layout. The **Register Now** link goes to `/programs` in the **same browser tab**.
- Staff sign-in is accessible at `/pesoadmin`, with the HTML stored outside the publicly served directory (`src/server/views/pesoadmin.html`). The previous `/admin.html` URL responds with 404, and the public program-selection page no longer links to staff login.
- **Privacy/security:** A hidden link or secret URL does not secure staff data. Staff login, authenticated API requests, CSRF protection and role restrictions remain in place; only authorize trusted PESO staff. Keep admin credentials in Railway Variables. The plaintext password is not stored in the project and cannot be derived from the password hash.
- **No database migration:** Existing PostgreSQL tables, app/form field names, API URLs, staff session logic and Google integration are unchanged.

For Railway, keep Build Command `npm run build`, Start Command `npm start`, Healthcheck `/health`. Back up encryption keys and PostgreSQL before deployment. Do not regenerate existing encryption/HMAC keys.

## PESO admin management v11

The public landing-page badge links to `/pesoadmin` with the label “Login as PESO.”

Authenticated administrators can review and edit applicants, remove records, download six-column A4 portrait PDFs with at least one filter (Program, Barangay, Gender, Age), and create or manage additional admin/reviewer accounts. Staff edits/deletions are audited. Password hashes are stored in PostgreSQL; Railway-managed primary admin credentials remain managed through Railway Variables. Reviewer accounts have read-only access to applicant records.

Google Sheets is a reporting copy. After deploying the updated `google-apps-script/Code.gs` version in Google, changes are attempted immediately and failed deletions are retried using a reference-only outbox. The app never deletes PostgreSQL applicant data as a result of a Google Sheets sync failure.
