import { supabase } from './supabase';

// Receipts, odometer scans and booklet photos live in one private bucket.
// The database stores the file's path; a temporary link is created when needed.
export const PHOTO_BUCKET = 'receipts';

const LINK_SECONDS = 60 * 60;
const REUSE_MS = 50 * 60 * 1000; // stop reusing a link 10 minutes before it expires
const cache = new Map<string, { url: string; until: number }>();

/** Rows saved by older builds hold a full public URL; newer ones hold the path. */
export function photoPath(stored: string): string {
  const marker = `/object/public/${PHOTO_BUCKET}/`;
  const at = stored.indexOf(marker);
  return at === -1 ? stored : decodeURIComponent(stored.slice(at + marker.length));
}

/** A link that opens the photo for one hour. Only works for the signed-in owner's photos. */
export async function temporaryPhotoUrl(stored: string): Promise<string | null> {
  const path = photoPath(stored);
  const hit = cache.get(path);
  if (hit && hit.until > Date.now()) return hit.url;
  const { data, error } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrl(path, LINK_SECONDS);
  if (error || !data?.signedUrl) {
    console.warn('[photos] no link:', error?.message);
    return null;
  }
  cache.set(path, { url: data.signedUrl, until: Date.now() + REUSE_MS });
  return data.signedUrl;
}

/** Call on sign-out so the next account on this phone never reuses a link. */
export function clearPhotoLinks() {
  cache.clear();
}
