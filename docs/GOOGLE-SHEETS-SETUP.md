# Google Sheets / Drive setup — v5

**Read [README.md](../README.md) first.** v5 uses PostgreSQL as its primary application database. The Google Sheets connection is an **optional secondary copy** with private signature files in Drive. It does not replace a PostgreSQL database or the staff dashboard.

1. Create a private Google Spreadsheet in the approved PESO Google account, for example `Rosario PESO — TUPAD Registration`.
2. Open **Extensions → Apps Script** and paste the entire contents of `../google-apps-script/Code.gs`. Save.
3. In Apps Script **Project Settings → Script Properties**, add `TUPAD_WEBHOOK_SECRET` with a new secret of at least 24 random characters. Optionally add a restricted `TUPAD_SIGNATURE_FOLDER_ID`.
4. **Deploy → New deployment → Web app → Execute as: Me → Who has access: Anyone** (if permitted by your account). Authorize the Apps Script to access this Spreadsheet and a private Drive folder; copy the `/exec` URL.
5. In your website's **Railway Variables** add `GOOGLE_APPS_SCRIPT_URL` and `GOOGLE_APPS_SCRIPT_SECRET` using the exact values from steps 3–4. Redeploy.
6. Make a fictitious test application, then confirm its reference is stored in PostgreSQL, its row appears in the correct program tab, and the private signature image exists in Drive. Verify that retrying the same sync updates the row instead of adding another one.
7. In `/pesoadmin`, an `admin` account can click **Sync Google Sheets** for up to 15 pending/failed records per click. A failed Google sync **does not mean** the submission failed; the database remains authoritative.

**Existing v4 script deployments must be updated to v5.** The action and duplicate logic changed. Existing Sheets rows are not cleared; the v5 script upserts by application reference in the program tab and leaves the old hidden `_REGISTRY` tab untouched. Historical v4 applications are not automatically in v5 PostgreSQL or duplicate checking.

**Security:** The Google script's Web App access is public to allow the Railway server to call it, but each POST must include the strong shared secret. The URL and secret are server-side only. Keep the Spreadsheet, Drive signatures, Google account and backups restricted to authorized personnel. Apply the office's privacy/data-retention policy before processing real information.

## v11: Reflect administrator edits and deletions in Google Sheets

The v11 integration also supports `delete_application` and automatic movement between program tabs when an administrator changes a selected pathway.

**Required after merging the v11 website code:**
1. Open your existing spreadsheet and select **Extensions → Apps Script**.
2. Replace **Code.gs** with the latest repository file at `google-apps-script/Code.gs`.
3. Choose **Deploy → Manage deployments**, select the existing Web app, click **Edit**, choose **New version**, then **Deploy**. Updating the *existing* deployment retains the same `/exec` endpoint URL.
4. Keep the `TUPAD_WEBHOOK_SECRET` script property and Railway's `GOOGLE_APPS_SCRIPT_SECRET` private and unchanged.
5. Test with **fictitious** applicant entries: edit a record and verify its row changes, move it to a different program and verify the old row disappears, then delete it and verify Google Sheets removal. Confirm any signature file is moved to the Drive trash.
6. If Google is temporarily unavailable, the applicant deletion remains in the PostgreSQL `sheet_deletion_queue` (reference only, no applicant data). Sign in as a PESO admin and click **Sync Google Sheets** to retry outstanding removals and updates.

A successful website save always means **PostgreSQL changed**. Google Sheets updates are attempted immediately but not guaranteed until the endpoint confirms them. The dashboard shows a warning if Google sync requires a retry.

**Important:** Committing `Code.gs` to GitHub does **not** update an Apps Script Web app that was already deployed. You must publish a new script version in Google.
