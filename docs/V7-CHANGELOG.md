# TUPAD Portal v7 - Landing Page & Staff Access

## Summary

- Updated landing page only (blue comic look, stronger hierarchy, three local program-poster previews, simple three-step journey, fully responsive).
- Landing **Register Now** navigates to `/programs.html` in the same browser tab. Back in browser returns to landing.
- Public **PESO staff sign in** link removed from `public/programs.html`.
- Staff dashboard HTML moved from `public/admin.html` to `src/server/views/pesoadmin.html`, served exclusively via the `/pesoadmin` route, marked `noindex` and `no-store`.
- Old `/admin.html` returns `404`. `/api/staff/*` still requires login and CSRF where appropriate.
- Existing PostgreSQL schema, data, registration fields, program cards and other features unchanged.

## Deployment

1. Replace repository project files with the contents of this ZIP, removing the old tracked `public/admin.html` file.
2. Use Railway Root Directory `/` (if package.json is in repository root), Build Command `npm run build`, Start Command `npm start`, Healthcheck `/health`.
3. Keep the *existing* `DATA_ENCRYPTION_KEY` and `DUPLICATE_HMAC_KEY`, `ADMIN_USERNAME` and `ADMIN_PASSWORD_HASH` in Railway. Updating project files does not set or retrieve credentials.
4. Confirm `/`, `/programs.html`, `/registration.html?program=skillpass`, `/pesoadmin`, and `/health` work. `/admin.html` must return 404.
5. Test one fictitious application and staff sign-in before accepting real submissions.

## Credentials

The administrative username is whatever is stored in Railway `ADMIN_USERNAME`; the password is the original plaintext entered when generating `ADMIN_PASSWORD_HASH`. There is no default admin password. An existing password cannot be recovered from the one-way scrypt hash. If it is lost, create a **new** hash using the approved offline generator and update `ADMIN_PASSWORD_HASH` in Railway. **Do not** change the database encryption/HMAC keys to reset a password.

Do not rely on keeping `/pesoadmin` obscure for security. Sign-in, authentication, authorization, CSRF and rate limiting remain the real protections.
