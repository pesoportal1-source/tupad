# TUPAD v5 — launch checklist

- [ ] Back up v4 code and existing Sheets first; plan migration of any pre-existing applications.
- [ ] Add Railway PostgreSQL, reference `DATABASE_URL` in the website service, configure backups.
- [ ] Generate/store **two distinct 64-character hex** secrets: `DATA_ENCRYPTION_KEY`, `DUPLICATE_HMAC_KEY`; back them up securely.
- [ ] Generate staff password hashes (prefer one account per staff member); set `ADMIN_USERNAME` / `ADMIN_PASSWORD_HASH` or `STAFF_USERS_JSON`.
- [ ] Set `NODE_ENV=production` for secure cookies and HTTPS HSTS; do not store credentials in GitHub.
- [ ] Review/approve the privacy notice with the office privacy officer and publish a verified contact channel and retention policy.
- [ ] Test `/health` `databaseReady:true`, `staffConfigured:true`.
- [ ] Submit a dummy four-page application for **each** of the seven programs; verify titles, form content, references and PDF receipts.
- [ ] Attempt a duplicate in another program; confirm `duplicate_review` and proper staff handling (including a legitimate same-name case).
- [ ] Test browser refresh autosave; check no personal identifiers or signatures are stored in localStorage.
- [ ] Log in with an admin account and reviewer account; confirm dashboard, role restrictions, status changes and audit log.
- [ ] Test filtering, pagination, CSV export and Excel formula safety.
- [ ] If using Google, update Apps Script to v5 and test spreadsheet + restricted signature folder + failed sync retry.
- [ ] Test on Android/iPhone widths and desktop, keyboard navigation, validation and PDF download.
- [ ] Have an authorized reviewer assess security/privacy compliance and accessible use before public launch.
