// App updates: the service worker downloads a new version in the background and waits.
// "Update app" tells it to take over, then the page reloads onto the new version.
import { useSyncExternalStore } from 'react';

type State = { available: boolean; checking: boolean; lastChecked: number | null; newVersion: string | null };
let state: State = { available: false, checking: false, lastChecked: null, newVersion: null };

/** The version this copy of the app was built as, e.g. "2.1.0". */
export const APP_VERSION: string = __APP_VERSION__;

async function loadNewVersion() {
  try {
    const r = await fetch('/version.json', { cache: 'no-store' });
    const v = ((await r.json()) as { version?: string }).version;
    if (v && v !== APP_VERSION) set({ newVersion: v });
  } catch {
    // offline: the banner just says "A new version"
  }
}
const listeners = new Set<() => void>();
let registration: ServiceWorkerRegistration | undefined;

function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

function watch(reg: ServiceWorkerRegistration) {
  const check = () => {
    if (reg.waiting && navigator.serviceWorker.controller) {
      set({ available: true });
      void loadNewVersion();
    }
  };
  check();
  reg.addEventListener('updatefound', () => {
    const w = reg.installing;
    w?.addEventListener('statechange', () => {
      if (w.state === 'installed') check();
    });
  });
}

export function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  void navigator.serviceWorker.register('/sw.js', { scope: '/' }).then((reg) => {
    registration = reg;
    watch(reg);
    // Look for a new version whenever the app comes back to the front, and hourly.
    const recheck = () => void checkForUpdate();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') recheck();
    });
    setInterval(recheck, 60 * 60 * 1000);
  });
}

export async function checkForUpdate(): Promise<void> {
  if (!registration) return;
  set({ checking: true });
  try {
    await registration.update();
    if (registration.waiting && navigator.serviceWorker.controller) {
      set({ available: true });
      void loadNewVersion();
    }
  } catch {
    // offline: nothing to check
  } finally {
    set({ checking: false, lastChecked: Date.now() });
  }
}

/** Activate the waiting version and reload onto it. */
export function applyUpdate() {
  const waiting = registration?.waiting;
  if (!waiting) {
    window.location.reload();
    return;
  }
  navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true });
  waiting.postMessage({ type: 'SKIP_WAITING' });
  // Safety net in case the event never arrives.
  setTimeout(() => window.location.reload(), 4000);
}

export function useUpdateState(): State {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}
