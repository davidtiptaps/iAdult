import { and, eq, isNull } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';
import type { Db } from '../db/client.js';
import { devices, notifications, userPrefs, users } from '../db/schema.js';

export interface PushMessage {
  title: string;
  body: string;
  data: Record<string, unknown>;
}
/** Delivers one push to one device subscription. Tests inject a fake; the real server uses web-push. */
export interface PushSender {
  send(subscription: Record<string, unknown>, message: PushMessage): Promise<'ok' | 'gone'>;
}

export const NOTIFICATION_CATEGORIES = ['assigned', 'overdue', 'security', 'digest', 'general'] as const;
export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

export function defaultPrefs(): { categories: Record<string, boolean>; units: Record<string, string> } {
  return {
    categories: Object.fromEntries(NOTIFICATION_CATEGORIES.map((c) => [c, true])),
    units: {},
  };
}

/** "22:00" to "07:00" style quiet hours in the user's local time, may wrap midnight. */
export function inQuietHours(start: string, end: string, localHHMM: string): boolean {
  if (start === end) return false;
  return start < end
    ? localHHMM >= start && localHHMM < end
    : localHHMM >= start || localHHMM < end;
}

export function localHHMM(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
  return parts;
}

export interface NotifyInput {
  userId: string;
  kind: string;
  category: NotificationCategory;
  title: string;
  body?: string;
  itemId?: string | null;
  data?: Record<string, unknown>;
  /** Security notices ignore quiet hours. */
  ignoreQuietHours?: boolean;
}

/**
 * Stores a notification and, when the person's preferences allow, pushes it to each of their
 * non-revoked devices. Category switched off means nothing is stored or sent.
 */
export async function notify(
  db: Db,
  push: PushSender | undefined,
  now: Date,
  tzFallback: string,
  input: NotifyInput,
): Promise<string | null> {
  const user = db.select().from(users).where(eq(users.id, input.userId)).get();
  if (!user || user.status !== 'active') return null;
  const prefs = db.select().from(userPrefs).where(eq(userPrefs.userId, input.userId)).get();
  const categories = prefs?.categories ?? defaultPrefs().categories;
  if (categories[input.category] === false) return null;

  const id = uuidv7();
  db.insert(notifications)
    .values({
      id,
      userId: input.userId,
      kind: input.kind,
      category: input.category,
      title: input.title,
      body: input.body ?? '',
      itemId: input.itemId ?? null,
      data: input.data ?? {},
      createdAt: now.toISOString(),
    })
    .run();

  const quiet =
    !input.ignoreQuietHours &&
    prefs &&
    inQuietHours(prefs.quietHoursStart, prefs.quietHoursEnd, localHHMM(now, user.timezone ?? tzFallback));
  if (push && !quiet) {
    const targets = db
      .select()
      .from(devices)
      .where(and(eq(devices.userId, input.userId), isNull(devices.revokedAt)))
      .all();
    for (const d of targets) {
      if (!d.pushSubscription) continue;
      const result = await push
        .send(d.pushSubscription, {
          title: input.title,
          body: input.body ?? '',
          data: { ...(input.data ?? {}), itemId: input.itemId ?? null, notificationId: id },
        })
        .catch(() => 'ok' as const);
      if (result === 'gone') {
        db.update(devices).set({ pushSubscription: null }).where(eq(devices.id, d.id)).run();
      }
    }
    db.update(notifications)
      .set({ pushedAt: now.toISOString() })
      .where(eq(notifications.id, id))
      .run();
  }
  return id;
}
