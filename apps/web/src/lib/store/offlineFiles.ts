import { apiFetch } from '../api';
import { store } from './db';

/** Is this file saved on the phone? */
export async function isKeptOffline(fileId: string): Promise<boolean> {
  return !!(await store().offlineFiles.get(fileId));
}

/** The saved copy as a Blob, or null when the file is not kept offline. */
export async function offlineBlob(fileId: string): Promise<Blob | null> {
  const row = await store().offlineFiles.get(fileId);
  return row ? new Blob([row.data], { type: row.mime }) : null;
}

/**
 * Turns "keep offline" on (downloads and saves the file) or off (deletes the saved copy).
 * Returns false if it could not be saved, for example when there is no connection or the file is locked.
 */
export async function setKeepOffline(fileId: string, keep: boolean): Promise<boolean> {
  if (!keep) {
    await store().offlineFiles.delete(fileId);
    return true;
  }
  try {
    const res = await apiFetch(`/api/files/${fileId}`);
    if (!res.ok) return false;
    const blob = await res.blob();
    await store().offlineFiles.put({ fileId, data: await blob.arrayBuffer(), mime: blob.type || 'application/octet-stream' });
    return true;
  } catch {
    return false;
  }
}
