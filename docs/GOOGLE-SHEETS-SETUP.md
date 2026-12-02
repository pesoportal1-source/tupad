# Google Sheets / Drive setup — v5

**Read [README.md](../README.md) first.** v5 uses PostgreSQL as its primary application database. The Google Sheets connection is an **optional secondary copy** with private signature files in Drive. It does not replace a PostgreSQL database or the staff dashboard.

1. Create a private Google Spreadsheet in the approved PESO Google account, for example `Rosario PESO — TUPAD Registration`.
2. Open **Extensions → Apps Script** and paste the entire contents of `../google-apps-script/Code.gs`. Save.
3. In Apps Script **Project Settings → Script Properties**, add `TUPAD_WEBHOOK_SECRET` with a new secret of at least 24 random characters. Optionally add a restricted `TUPAD_SIGNATURE_FOLDER_ID`.
4. **Deploy → New deployment → Web app → Execute as: Me → Who has access: Anyone** (if permitted by your account). Authorize the Apps Script to access this Spreadsheet and a private Drive folder; copy the `/exec` URL.
5. In your website's **Railway Variables** add `GOOGLE_APPS_SCRIPT_URL` and `GOOGLE_APPS_SCRIPT_SECRET` using the exact values from steps 3–4. Redeploy.
6. Make a fictitious test application, then confirm its reference is stored in PostgreSQL, its row appears in the correct program tab, and the private signature image exists in Drive. Verify that retrying the same sync updates the row instead of adding another one.
7. In `/admin.html`, an `admin` account can click **Sync Google Sheets** for up to 15 pending/failed records per click. A failed Google sync **does not mean** the submission failed; the database remains authoritative.

**Existing v4 script deployments must be updated to v5.** The action and duplicate logic changed. Existing Sheets rows are not cleared; the v5 script upserts by application reference in the program tab and leaves the old hidden `_REGISTRY` tab untouched. Historical v4 applications are not automatically in v5 PostgreSQL or duplicate checking.

**Security:** The Google script's Web App access is public to allow the Railway server to call it, but each POST must include the strong shared secret. The URL and secret are server-side only. Keep the Spreadsheet, Drive signatures, Google account and backups restricted to authorized personnel. Apply the office's privacy/data-retention policy before processing real information.
