import { NextRequest, NextResponse } from 'next/server';
import { googleAuth } from '@/lib/google';
import { ALLOWED_TYPES, MAX_FILE_SIZE } from '@/lib/config';

export const runtime = 'nodejs';
const MAX_CHUNK = 3 * 1024 * 1024;

export async function POST(request: NextRequest) {
  if (process.env.UPLOADS_ENABLED === 'false') return NextResponse.json({ error: 'Uploads are closed.' }, { status: 403 });
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return NextResponse.json({ error: 'Invalid origin.' }, { status: 403 });
  try {
    const rawUrl = request.headers.get('x-upload-url');
    const type = request.headers.get('content-type');
    const range = request.headers.get('content-range');
    if (!rawUrl || !type || !ALLOWED_TYPES.has(type) || !range) return NextResponse.json({ error: 'Invalid upload chunk.' }, { status: 400 });
    const url = new URL(rawUrl);
    if (url.protocol !== 'https:' || url.hostname !== 'www.googleapis.com' || url.pathname !== '/upload/drive/v3/files' || !url.searchParams.has('upload_id')) {
      return NextResponse.json({ error: 'Invalid upload session.' }, { status: 400 });
    }
    const match = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(range);
    if (!match) return NextResponse.json({ error: 'Invalid upload range.' }, { status: 400 });
    const [, startRaw, endRaw, totalRaw] = match;
    const start = Number(startRaw), end = Number(endRaw), total = Number(totalRaw);
    if (![start, end, total].every(Number.isSafeInteger) || total <= 0 || total > MAX_FILE_SIZE || start < 0 || end < start || end >= total || end - start + 1 > MAX_CHUNK) {
      return NextResponse.json({ error: 'Invalid upload range.' }, { status: 400 });
    }
    const body = await request.arrayBuffer();
    if (body.byteLength !== end - start + 1 || body.byteLength > MAX_CHUNK) return NextResponse.json({ error: 'Invalid chunk size.' }, { status: 400 });
    const token = await googleAuth().getAccessToken();
    if (!token.token) throw new Error('Google authorization failed.');
    const response = await fetch(url, { method: 'PUT', headers: { Authorization: `Bearer ${token.token}`, 'Content-Type': type, 'Content-Range': range }, body });
    if (response.status === 308) {
      const acknowledged = response.headers.get('range');
      const offset = acknowledged ? Number(acknowledged.split('-').pop()) + 1 : end + 1;
      return NextResponse.json({ complete: false, offset });
    }
    if (response.ok) {
      const file = await response.json();
      if (!file.id) throw new Error('Google did not confirm the file.');
      return NextResponse.json({ complete: true });
    }
    console.error('Drive chunk rejected:', response.status, await response.text());
    return NextResponse.json({ error: 'Google Drive rejected this chunk. Please retry the file.' }, { status: 502 });
  } catch (error) {
    console.error('Upload chunk error:', error);
    return NextResponse.json({ error: 'Upload interrupted. Please retry the file.' }, { status: 502 });
  }
}
