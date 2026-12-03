import { NextRequest, NextResponse } from 'next/server';
import { googleAuth } from '@/lib/google';
import { MAX_FILE_SIZE } from '@/lib/config';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    const { uploadUrl, size } = await request.json();
    if (typeof uploadUrl !== 'string' || !Number.isSafeInteger(size) || size <= 0 || size > MAX_FILE_SIZE) {
      return NextResponse.json({ error: 'Invalid upload session.' }, { status: 400 });
    }
    const url = new URL(uploadUrl);
    if (url.protocol !== 'https:' || url.hostname !== 'www.googleapis.com' || url.pathname !== '/upload/drive/v3/files') {
      return NextResponse.json({ error: 'Invalid upload session.' }, { status: 400 });
    }
    const token = await googleAuth().getAccessToken();
    if (!token.token) throw new Error('Unable to authorize Google Drive.');
    const response = await fetch(url, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token.token}`, 'Content-Range': `bytes */${size}` },
    });
    if (response.status === 308) {
      const range = response.headers.get('range');
      const offset = range ? Number(range.split('-').pop()) + 1 : 0;
      return NextResponse.json({ complete: false, offset });
    }
    if (!response.ok) {
      console.error('Upload verification rejected:', response.status, await response.text());
      return NextResponse.json({ complete: false }, { status: 200 });
    }
    const file = await response.json();
    return NextResponse.json({ complete: Boolean(file.id) });
  } catch (error) {
    console.error('Upload verification error:', error);
    return NextResponse.json({ error: 'Could not verify upload.' }, { status: 500 });
  }
}
