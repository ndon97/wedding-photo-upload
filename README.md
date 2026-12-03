# Jaz & Nip wedding photo upload

A mobile-first guest upload page. Guests select multiple photos or videos; files go directly from their browser to the couple's Google Drive folder through Drive's resumable upload endpoint. The server only creates upload sessions and refreshes the couple's OAuth token. It never receives the file bytes.

## Upload architecture and limits

Google Drive resumable uploads let the browser send 8 MiB chunks directly to Google Drive, avoiding Vercel Function request body limits. The API server validates metadata, uses the couple's OAuth refresh token to create a resumable session in the fixed folder, and returns the session URL. The URL is a temporary upload capability; do not log or share it. This implementation assumes Google's upload endpoint accepts cross-origin `PUT` requests from the deployed site. Test this on the deployed URL and on iPhone Safari before sharing the QR code. If the browser reports a CORS error, deploy a small streaming Node backend (for example Cloud Run) that relays chunks; do not proxy whole videos through Vercel Functions.

Files are original bytes; the site does not compress or resize. Default max size is 1 GiB per file (configurable). Google Drive's own file, storage, and quota limits apply. Guests have no Drive access and cannot list/edit/delete folder contents. Files are owned/stored by the OAuth account and use its storage quota.

## Google Cloud setup

1. Create a Google Cloud project and enable **Google Drive API**.
2. Configure the OAuth consent screen as External. Add your Google account as a test user while setting up.
3. Create an OAuth client ID of type **Web application**. Add `https://developers.google.com/oauthplayground` as an authorized redirect URI for the OAuth Playground flow.
4. Open [OAuth 2.0 Playground](https://developers.google.com/oauthplayground/), click the settings gear, enable **Use your own OAuth credentials**, and enter the client ID/secret.
5. In Step 1, enter scope `https://www.googleapis.com/auth/drive.file` (or `https://www.googleapis.com/auth/drive` if Google refuses access to the existing folder with the narrower scope). Authorize with the Google account that owns or can write to the target folder. In Step 2 exchange the code, then copy the refresh token. Store it securely; never commit it.
6. Confirm the OAuth consent publishing status and refresh-token behavior before the wedding. A refresh token from an External app left in Testing expires after 7 days for Drive scopes. Publish the consent screen to Production for a long-lived token; sensitive-scope verification may be required for broader scopes. Reauthorize and replace the token if revoked or expired.

`drive.file` is intentionally the narrower scope, but test the folder access in setup. A folder shared with your account may be sufficient; if the folder is owned by a different account, authorize the owner or use the broader Drive scope as appropriate.

## Local setup

```sh
cp .env.example .env.local
# fill in credentials and folder ID
npm install
npm run dev
```

Open `http://localhost:3000`. The API refuses unsupported MIME types and files larger than `MAX_FILE_SIZE_MB`; it only creates files under `GOOGLE_DRIVE_FOLDER_ID`. The accepted MIME types are configured in `lib/config.ts`.

## Deploy to Vercel

1. Push this project to a private GitHub repository and import it in Vercel.
2. Add the variables from `.env.example` in Vercel Project Settings → Environment Variables. Keep secrets server-side; do not prefix them with `NEXT_PUBLIC_`.
3. Deploy. Test multiple images, a large video, retries, iPhone Safari, and Android Chrome on the public HTTPS URL.
4. Create a QR code for the deployed URL. Keep upload session URLs private.

Vercel Hobby may be suitable for a short event, subject to its current usage/terms and quotas. Google Drive API quota and account storage still apply. This project has no persistent database; avoid deploying multiple instances if adding in-memory protections later.

## Closing uploads

Set `UPLOADS_ENABLED=false` in the hosting environment and redeploy (or set it in runtime environment configuration). `/api/status` updates the page and `/api/upload-session` rejects new sessions. Already-created Drive upload sessions may remain usable briefly; revoke them by revoking the OAuth token in Google Account security if immediate shutdown is needed, then replace credentials before reopening.

## Security notes

- OAuth client secret and refresh token are server-only environment variables.
- The folder ID is fixed in server configuration; clients cannot choose a destination.
- The app checks origin, MIME type, and file size. MIME types come from the browser and are not proof of file contents. Public upload links can be abused; monitor Drive and disable uploads when collection ends. For stronger abuse controls, add a CAPTCHA and shared persistent rate limiter (such as Upstash) before publishing widely.
- Do not grant guests Drive permissions. Only the OAuth account needs access to the folder.
