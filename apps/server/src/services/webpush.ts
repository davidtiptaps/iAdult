import webpush from 'web-push';
import type { PushMessage, PushSender } from './notifications.js';

/** Real Web Push delivery. Only used by the running server; tests use a fake sender. */
export function createWebPushSender(vapid: { publicKey: string; privateKey: string }): PushSender {
  webpush.setVapidDetails('mailto:admin@iadult.invalid', vapid.publicKey, vapid.privateKey);
  return {
    async send(subscription, message: PushMessage) {
      try {
        await webpush.sendNotification(subscription as unknown as webpush.PushSubscription, JSON.stringify(message));
        return 'ok';
      } catch (err) {
        const code = (err as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) return 'gone';
        throw err;
      }
    },
  };
}
