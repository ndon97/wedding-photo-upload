import { NextRequest, NextResponse } from 'next/server';
import { googleAuth } from '@/lib/google';
import { ALLOWED_TYPES, MAX_FILE_SIZE } from '@/lib/config';

export const runtime = 'nodejs';
const safeName = (name: string) => name.replace(/[\\/\0-\x1f]/g, '_').slice(0, 180);

export async function POST(request: NextRequest) {
  if (process.env.UPLOADS_ENABLED === 'false') return NextResponse.json({ error: 'Uploads are closed for now.' }, { status: 403 });
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return NextResponse.json({ error: 'Invalid origin.' }, { status: 403 });
  try {
    const { name, type, size } = await request.json();
    if (typeof name !== 'string' || !name.trim() || typeof type !== 'string' || !ALLOWED_TYPES.has(type) || !Number.isSafeInteger(size) || size <= 0 || size > MAX_FILE_SIZE) {
      return NextResponse.json({ error: `Choose a supported photo or video up to ${Math.floor(MAX_FILE_SIZE / 1024 / 1024)} MB.` }, { status: 400 });
    }
    const folderId = process.env.GOOGLE_DRIVE_FOLDER_ID;
    if (!folderId) throw new Error('Google Drive folder is not configured.');
    const auth = googleAuth();
    const token = await auth.getAccessToken();
    if (!token.token) throw new Error('Unable to authorize Google Drive.');
    const response = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token.token}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': type,
        'X-Upload-Content-Length': String(size),
      },
      body: JSON.stringify({ name: safeName(name.trim()), mimeType: type, parents: [folderId] }),
    });
    const location = response.headers.get('location');
    if (!response.ok || !location) {
      const details = await response.text();
      console.error('Google Drive upload session rejected:', response.status, details);
      throw new Error('Google Drive could not start the upload.');
    }
    return NextResponse.json({ uploadUrl: location });
  } catch (error) {
    console.error('Upload session error:', error);
    return NextResponse.json({ error: 'Could not start this upload. Please try again.' }, { status: 500 });
  }
}
