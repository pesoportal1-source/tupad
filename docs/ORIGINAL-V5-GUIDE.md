> **Archived v5 guidance:** Kept for continuity. For the reorganized project, start with [../README.md](../README.md) and [ARCHITECTURE.md](ARCHITECTURE.md).

> **Railway deployment troubleshooting (December 2026):** If your website shows Railway’s "train has not arrived" page or fails during `npm run build`, follow **[RAILWAY-DEPLOYMENT.md](RAILWAY-DEPLOYMENT.md)**. This package contains a `build` script, verified project-root layout, and smoke tests.

# Rosario PESO — TUPAD Applicant Portal v5

This is a **working application codebase** derived from the v4 TUPAD site. It retains the three public screens and all four PESO Information System form pages; v5 adds server-side encrypted drafts, PostgreSQL applicant records, a protected staff dashboard, application review before submission, PDF acknowledgment, CSV exports, duplicate-review workflow, staff audit entries and optional Google Sheets/Drive synchronization.

**No automatic email/SMS notifications, no applicant application-tracking portal, and no changes to PESO form questions or field names.** Program selection still determines the title at `/registration.html?program=<key>`.

## Pages

- `/` — original comic-style landing screen.
- `/programs.html` — original seven animated flip cards. The cards select a program key.
- `/registration.html?program=skillpass` — 4-page PESO form, with Next/Previous and final review-before-submit dialog.
- `/pesoadmin` — staff-only login, dashboard, paginated applicant list, status review, potential-duplicate flags, charts and privileged CSV export / Google sync / activity log.
- `/privacy.html` — preliminary notice; **requires official PESO review and contact information before public rollout**.
- `/health` — `databaseReady`, `staffConfigured`, `googleSheetsConfigured` booleans. These indicate configuration/readiness, not an end-to-end audit.

## Critical production setup on Railway

1. **Back up your v4 site and current Google Sheet.** v5 changes the primary application store and the Google Apps Script protocol. Existing records in an older Google Sheet are **not imported automatically** into PostgreSQL; records already submitted to v4 will not be included in v5 duplicate checks until a controlled, privacy-reviewed migration is completed.
2. Create a **PostgreSQL** database service in the same Railway project. Add a service-reference variable in your website service: `DATABASE_URL=${{Postgres.DATABASE_URL}}` (adjust `Postgres` to the actual database service name). Keep the database on private networking.
3. Generate **two different 32-byte hex keys** with the following command, run twice:
   ```bash
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```
   Add `DATA_ENCRYPTION_KEY` and `DUPLICATE_HMAC_KEY` in Railway. They must each contain **64 hex characters**. Store securely outside GitHub. **Never rotate or lose these keys without a planned migration:** loss of `DATA_ENCRYPTION_KEY` makes stored applicant details and signatures irrecoverable; loss of the HMAC key breaks older identity/receipt tokens.
4. Create the primary admin password hash locally (do **not** store the plaintext password in GitHub):
   ```bash
   node scripts/hash-password.js "a-unique-strong-password-12+-characters"
   ```
   Set `ADMIN_USERNAME` and `ADMIN_PASSWORD_HASH` in Railway. For more than one named user, set `STAFF_USERS_JSON` instead, using each account's scrypt hash and role (`admin` or `reviewer`):
   ```json
   [{"username":"manager01","hash":"scrypt$SALT$DERIVED_KEY","role":"admin"},
    {"username":"reviewer01","hash":"scrypt$SALT$DERIVED_KEY","role":"reviewer"}]
   ```
   Hash values above are examples, not valid credentials. Use real hashes from the script.
5. In Railway set `NODE_ENV=production` and start command `npm start`. Railway will install the `pg` dependency from `package.json`. You do **not** need a volume on the Node web service: PostgreSQL has persistent database storage.
6. Confirm `/health` reports `databaseReady:true` and `staffConfigured:true`. Test staff login at `/pesoadmin` with a non-production dummy applicant before inviting real applicants.
7. Ensure HTTPS. Set private sharing/retention policies, arrange database backups, review the privacy notice, and restrict access to administrator/reviewer accounts. Protect Railway variables and Postgres backups as carefully as the live database.

### Roles & administrative security

- **Admin:** can view all applications and signatures, update review statuses (including duplicate rejection), download CSV, see audit logs and manually retry Google synchronization.
- **Reviewer:** can view applications and signatures and update standard review statuses, but **cannot** export CSV, view audit logs, reject a possible duplicate definitively, or start a Google sync.
- Staff sessions are stored server-side, expire after 8 hours and use `HttpOnly`, `SameSite=Strict` cookies and anti-CSRF tokens. `NODE_ENV=production` enables the `Secure` `__Host-` cookie and HSTS header.
- All staff data routes require authentication. Staff activity is audited in PostgreSQL.
- Primary application details, government IDs, signatures and drafts are encrypted with AES-256-GCM prior to database storage. Applicant names, barangay, program and review status are indexed in plaintext to support the staff dashboard; restrict database administrator access accordingly.
- CSV export escapes spreadsheet formula-like values. The ordinary report intentionally excludes government numbers and signature images; staff can review authorized full details in the dashboard.

### Duplicates and receipts

- Each submitted record has a unique, idempotent submission ID and a reference in the form `TUPAD-YYYYMMDD-XXXXXXXX`.
- A matching normalized first name + surname + date of birth across **any program** is flagged `duplicate_review` and linked to the earlier record. It is **not treated as proof of identity**, allowing staff to verify legitimate same-name cases. Staff can mark the record verified or reject it as a duplicate. Programs are not automatically allocated by submission.
- After success, the applicant can download a one-page **PDF acknowledgment** through a private, one-use-context receipt access token returned after submission. It is not an application tracking service and it does not say the applicant has been approved.
- Retrying exactly the same successful submission ID returns the original reference; changing the content of an already-used ID is rejected.

### Drafts

Draft information is encrypted in the database for up to 7 days. Only an unguessable draft access key is stored in the current browser tab's `sessionStorage`, not the applicant's name, IDs or signature. Browser tabs may lose the key when closed (no cross-device accounts). The previous v4 browser `localStorage` draft is migrated where possible and deleted upon successful migration. A server outage causes a visible save failure rather than pretending the draft was saved. Do not rely on drafts as permanent submitted records.

### Google Sheets and Drive (optional)

PostgreSQL **is the primary data store**. Google Sheets is a reporting copy. If Sheets is configured, the server makes a best-effort sync after a successful database commit; a Google error **cannot erase or invalidate the committed application**. Failed syncs are shown to admins and can be retried with the **Sync Google Sheets** button (up to 15 records per click).

1. Create a private Google Spreadsheet owned by the authorized PESO account.
2. Open **Extensions → Apps Script**, replace the starter code with `../google-apps-script/Code.gs` from v5, and save.
3. Add Script Property `TUPAD_WEBHOOK_SECRET` with a new random 32–64 character value. Optionally add `TUPAD_SIGNATURE_FOLDER_ID` to use a pre-created, private folder.
4. Deploy **Web app**, **Execute as: Me**, **Access: Anyone** (where Google account/domain policy permits). The server-to-server request is authenticated by the shared secret. Never expose the URL/secret in client JavaScript.
5. In Railway set `GOOGLE_APPS_SCRIPT_URL` to the secure `/exec` URL and `GOOGLE_APPS_SCRIPT_SECRET` to the same secret.
6. Redeploy and submit a **fictitious** test application. Confirm it exists in PostgreSQL, its program spreadsheet tab contains the record and its signature file exists in the restricted Drive folder. Test a change of review status followed by **Sync Google Sheets**, then confirm the row is updated rather than duplicated.

**Important:** Google Sheets/Drive copies include sensitive personal details and an image of each signature. Limit account and folder sharing, protect the Google account with MFA, and establish approved retention controls. The v5 Apps Script must be redeployed as a **new deployment version**; the v4 script uses a different submission action and will not accept v5 sync requests. The older `_REGISTRY` sheet is left untouched to preserve existing records.

## Local run

Requires Node.js 20+ and a PostgreSQL instance. Run `npm install` then `npm start`; visit `http://localhost:3000`. In a local shell, export variables from `.env.example` (the Node server does **not** implicitly load a `.env` file). For local development, omit `NODE_ENV=production` so cookies work over `http://localhost`.

`npm test` checks JavaScript syntax, static route availability, rejection of unconfigured submissions, encryption helpers, duplicate identity normalization, PDF generation, review/registration HTML and basic protections. **Actual PostgreSQL, Apps Script, Railway and browser-to-Google tests require real credentials and infrastructure; these cannot be completed in the downloadable package itself.** Do a full production staging test before collecting real personal data.

## Files

```text
public/
  index.html                   Landing page
  programs.html                Seven flip-card programs
  registration.html            Existing 4-page PESO form + review dialog
  src/server/views/pesopesoadmin   Staff dashboard/login
  privacy.html                 Applicant data privacy page (approval needed)
  css/                         Separate page-specific style files
  js/                          Separate browser behavior files
  img/                         Rosario/PESO logos, 7 temporary poster crops
src/core/
  store.js                   PostgreSQL queries / draft and application storage
  security.js                  AES-GCM, HMAC, scrypt staff password helpers
  validation.js                Original PESO form validation
src/services/
  pdf.js                       PDF acknowledgment generator
  google.js                    Optional Google synchronization
sql/schema.sql                 Auto-created database tables/indexes
scripts/hash-password.js       Offline staff password hash generator
google-apps-script/Code.gs     Private Google Sheets/Drive endpoint
tests/                         Non-production smoke and unit tests
server.js                      HTTP router and staff/application APIs
.env.example                   Variable names only; NO REAL SECRETS
```

## Existing design

The v4 blue comic hero, posters, card back icons, gray hint and reduced floating animation are preserved. The program-selection page adds unobtrusive optional program-orientation guidance and a Pause/Resume animation button (its preference contains no applicant data). The four PESO Information System form sections retain their original labels, field names and structure. The education/training/experience tables become **labeled row cards on mobile only** without changing data collected. Replace temporary program crop images under `public/img/` with the original office assets using the same filenames.

## Operational cautions

- **Do not deploy live without database backups, securely saved encryption keys, a reviewed privacy notice and tested permissions.** Ensure Google/Sheets access is approved for the exact personal data collected.
- Confirm the official processing purpose and legal basis with the PESO office/privacy officer. Avoid collecting fields not officially needed, but this version deliberately preserves the existing official form.
- Enforce a record-retention/deletion schedule according to office policy. This package automatically expires draft access after seven days but does not automatically purge submitted applications. Manual staff review and documented retention remain necessary.
- Protect the admin login with a unique password, MFA at your Google/Railway accounts, access controls on GitHub and regular audit reviews. The dashboard has password-based staff accounts, **not built-in multi-factor authentication**.
- v5 starts the informational pages even without a configured DB to aid staging, but all application/staff APIs respond with HTTP 503 and **do not accept real submissions** until storage is ready.
