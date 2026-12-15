import type { Item } from './schemas/item.js';
import { addDays, daysBetween, isYmd } from './reminders.js';

/**
 * A document is an item of type "document". Its details live in `data`:
 *   category   one of DOC_CATEGORIES
 *   expiresAt  "YYYY-MM-DD" (optional)
 *   fileIds    ids of uploaded files (helpers in links.ts)
 *   files      [{ id, name, mime, size }] for showing previews without a request
 *   history    older versions after a renewal
 */
export const DOC_CATEGORIES = ['IDs', 'Car', 'Home', 'Money', 'Tax', 'Other'] as const;
export type DocCategory = (typeof DOC_CATEGORIES)[number];
export const ATTENTION_DAYS = 90;

export interface FileMeta {
  id: string;
  name: string;
  mime: string;
  size: number;
}

export const docCategory = (data: Record<string, unknown>): string => (typeof data.category === 'string' ? data.category : 'Other');

export function docFiles(data: Record<string, unknown>): FileMeta[] {
  const v = data.files;
  return Array.isArray(v) ? (v as FileMeta[]).filter((f) => f && typeof f.id === 'string') : [];
}

export interface Attention {
  itemId: string;
  title: string;
  reason: 'expired' | 'expiring' | 'missing-expiry';
  dueAt?: string;
  daysLeft?: number;
}

/** Documents needing action: expired, expiring soon, or an ID with no expiry date. Expired first, then nearest. */
export function listAttention(items: Item[], today: string, soonDays = ATTENTION_DAYS): Attention[] {
  const out: Attention[] = [];
  for (const i of items) {
    if (i.type !== 'document' || i.deletedAt || i.archivedAt) continue;
    const exp = i.data.expiresAt;
    if (isYmd(exp)) {
      const left = daysBetween(today, exp);
      if (left < 0) out.push({ itemId: i.id, title: i.title, reason: 'expired', dueAt: exp, daysLeft: left });
      else if (left <= soonDays) out.push({ itemId: i.id, title: i.title, reason: 'expiring', dueAt: exp, daysLeft: left });
    } else if (docCategory(i.data) === 'IDs') {
      out.push({ itemId: i.id, title: i.title, reason: 'missing-expiry' });
    }
  }
  const rank = { expired: 0, expiring: 1, 'missing-expiry': 2 } as const;
  return out.sort((a, b) => rank[a.reason] - rank[b.reason] || (a.dueAt ?? '').localeCompare(b.dueAt ?? ''));
}

/** Short text for a card chip: "Exp. May 2027", "Expired", "Expires in 12 days". */
export function expiryChip(expiresAt: unknown, today: string, locale = 'en-US'): { text: string; warn: boolean } | null {
  if (!isYmd(expiresAt)) return null;
  const left = daysBetween(today, expiresAt);
  if (left < 0) return { text: 'Expired', warn: true };
  if (left <= ATTENTION_DAYS) return { text: left === 0 ? 'Expires today' : `Expires in ${left} ${left === 1 ? 'day' : 'days'}`, warn: true };
  const d = new Date(`${expiresAt}T00:00:00Z`);
  return { text: `Exp. ${new Intl.DateTimeFormat(locale, { timeZone: 'UTC', month: 'short', year: 'numeric' }).format(d)}`, warn: false };
}

/** Renewal: the current files and expiry move into `history`, the new ones become current. */
export function renewDocument(
  data: Record<string, unknown>,
  next: { files: FileMeta[]; expiresAt: string },
  today: string,
): Record<string, unknown> {
  const old = { files: docFiles(data), expiresAt: typeof data.expiresAt === 'string' ? data.expiresAt : null, renewedAt: today };
  const history = Array.isArray(data.history) ? (data.history as unknown[]) : [];
  return { ...data, files: next.files, fileIds: next.files.map((f) => f.id), expiresAt: next.expiresAt, history: [...history, old] };
}

/** First date a renewed document should remind again (90 days before the new expiry), for display. */
export const nextExpiryReminder = (expiresAt: string): string => addDays(expiresAt, -90);
