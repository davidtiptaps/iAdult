import { useState } from 'react';
import { applyUpdate, useUpdateState } from '../lib/update';

/** Floating card at the top: follows the light/dark theme and clears the iPhone notch. */
export function UpdateBanner() {
  const { available, newVersion } = useUpdateState();
  const [hidden, setHidden] = useState(false);
  if (!available || hidden) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-50 px-3 pt-[calc(0.5rem+env(safe-area-inset-top))]">
      <div
        role="status"
        className="pointer-events-auto mx-auto flex max-w-xl items-center gap-3 rounded-card border border-line bg-card px-4 py-3 text-ink shadow-card"
      >
        <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full bg-accent" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{newVersion ? `Update to ${newVersion}` : 'Update ready'}</p>
          <p className="text-sm text-ink-2">Reloads the app. Nothing is lost.</p>
        </div>
        <button
          className="inline-flex min-h-[44px] items-center rounded-lg bg-accent px-4 text-base font-semibold text-on-accent"
          onClick={applyUpdate}
        >
          Update app
        </button>
        <button
          aria-label="Dismiss"
          className="inline-flex h-11 w-8 items-center justify-center text-ink-2"
          onClick={() => setHidden(true)}
        >
          ×
        </button>
      </div>
    </div>
  );
}
