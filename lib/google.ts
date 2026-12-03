import { google } from 'googleapis';
import { OAuth2Client } from 'google-auth-library';

let cachedAuth: OAuth2Client | undefined;

export function googleAuth(): OAuth2Client {
  if (cachedAuth) return cachedAuth;
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN } = process.env;
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET || !GOOGLE_REFRESH_TOKEN) throw new Error('Google Drive credentials are not configured.');
  const auth = new google.auth.OAuth2(GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET);
  auth.setCredentials({ refresh_token: GOOGLE_REFRESH_TOKEN });
  cachedAuth = auth;
  return auth;
}
