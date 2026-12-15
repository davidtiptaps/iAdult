import { applyUpdate, useUpdateState } from '../lib/update';
import { btnPrimary } from './Avatar';

export function UpdateBanner() {
  const { available } = useUpdateState();
  if (!available) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-0 top-0 z-50 mx-auto flex max-w-xl items-center justify-between gap-3 bg-ink px-4 py-2 pt-[calc(0.5rem+env(safe-area-inset-top))] text-page"
    >
      <span>A new version of iAdult is ready.</span>
      <button className={btnPrimary} onClick={applyUpdate}>Update app</button>
    </div>
  );
}
