> **Current reorganized code:** This guide applies to the v6 layout. `server.js` is the tiny entry point; all application routes and backend modules are under `src/`.

# TUPAD Portal — Railway deployment fix (2 December 2026)

## Confirmed issues in the uploaded original

- `package.json` contained **no** `build` script. Railway's manually configured `npm run build` would fail with `Missing script: "build"`.
- The uploaded ZIP had one outer `tupad-main/` folder. GitHub should contain `package.json`, `server.js`, and `public/` at the *repository root*, or Railway Root Directory must be set to `/tupad-main`.
- The app previously marked the PostgreSQL pool as ready before the database schema was installed. If database initialization failed, `/health` could incorrectly report `databaseReady:true`. This is fixed.
- The original ZIP had a `test` command but no `tests/` files. A smoke test suite is now provided.

## Upload to GitHub (important)

This corrected ZIP has **no outer wrapping folder**. Extract it and upload **the contents** to the root of the GitHub repository. At the top level you must see `package.json`, `server.js`, `src/`, `public/`, and `sql/`.

If the repository has all files inside a `tupad-main` folder instead, use Railway **Root Directory: `/tupad-main`**. Otherwise, use **Root Directory: `/`**. Do not change Root Directory unless this matches the repository structure.

## Railway website service settings

- **Source**: your GitHub repository, correct branch.
- **Root Directory**: `/` if `package.json` is visible at repository root.
- **Builder**: Railpack (default).
- **Custom build command**: `npm run build` (now supported) or leave empty for automatic detection.
- **Start command**: `npm start`.
- **Healthcheck path** (optional but recommended): `/health`.
- **Public Networking**: the domain must be attached to your **web service**, not to Postgres. If it still says "train has not arrived", check the exact domain in the service's Networking settings; generate a new Railway domain if necessary. If setting an explicit target port, it must match `PORT` (automatic is safest).
- Do not use `npm run start` as the *build* command; it is the long-running web server.
- You do not need Node installed on your computer to push files with GitHub's web interface or build them on Railway.

## Environment variables (web service only)

```text
DATABASE_URL=${{Postgres.DATABASE_URL}}   # use your actual Railway PostgreSQL service name
DATA_ENCRYPTION_KEY=<EXISTING_64_HEX_CHARACTER_VALUE>
DUPLICATE_HMAC_KEY=<EXISTING_DIFFERENT_64_HEX_CHARACTER_VALUE>
ADMIN_USERNAME=<YOUR_EXISTING_USERNAME>
ADMIN_PASSWORD_HASH=<YOUR_EXISTING_SCRYPT_HASH>
NODE_ENV=production
```

The first five variables are shown in your screenshot; **NODE_ENV wasn't visible**. Add it if missing. Keep existing keys, since rotating them after real submissions will make encrypted records inaccessible.

**Caution**: Railway masks variable values; the screenshot doesn't confirm whether they are valid. The `DATABASE_URL` value must reference a *running Postgres service* in the same project. Never share database URLs, passwords, encryption keys, or password hashes publicly.

## Verification

1. Railway service **Deployments** → open latest **Build Logs**. Expect `Build verification passed` (and dependency installation success).
2. **Deploy Logs** should contain `TUPAD website listening on port ...` and ideally `PostgreSQL application storage is ready.`
3. Visit the **exact** Railway-assigned domain in Settings → Networking, then `/health`.
4. Expect `databaseReady:true` and `staffConfigured:true` to use registration and admin. If `databaseReady:false`, inspect database error logs; the public page should still load.
5. Visit `/admin.html` and sign in with `ADMIN_USERNAME` and the **original plaintext password** used to create the hash, not the hash itself.
6. Submit one **fictitious** application, download its receipt, and confirm it appears in the staff dashboard. Do not accept real applicant records until this succeeds.

## Troubleshooting

| Symptom | Check |
|---|---|
| `npm ERR! Missing script: build` | New ZIP was not uploaded in full, or Railway points at an old commit/folder |
| `Could not read package.json` or `ENOENT` | Root Directory mismatch |
| `Cannot find module 'pg'` | Run as Node/Railpack service; verify `npm install` completed from project `package.json` |
| `Application storage is NOT ready` | Postgres service running; valid DATABASE_URL reference; keys are 64 hex characters |
| Railway branded **Not Found** | Wrong/disconnected domain, wrong service or not an active deployment |
| 502 or Failed to Respond | Correct target port; app binds `0.0.0.0` and `PORT` |
| `/admin.html` works but login fails | Check `staffConfigured` and actual `ADMIN_PASSWORD_HASH` format |

The `pg` package must be installed by Railway during its normal Node deployment; no local installation is necessary.
