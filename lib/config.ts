export const MAX_FILE_SIZE = Number(process.env.MAX_FILE_SIZE_MB || 1024) * 1024 * 1024;
export const ALLOWED_TYPES = new Set([
  'image/jpeg','image/png','image/heic','image/heif','image/webp','image/gif','image/avif',
  'video/mp4','video/quicktime','video/x-m4v','video/3gpp','video/webm','video/avi','video/x-matroska'
]);
