import { useState } from 'react';
import { btnPrimary, card } from './Avatar';

/** Shown once, right after registration. The server keeps only a hash, so it cannot show it again. */
export function RecoveryCodeScreen({ code, onDone }: { code: string; onDone: () => void }) {
  const [saved, setSaved] = useState(false);
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">Save your recovery code</h1>
      <p>
        If you ever lose every phone and computer you sign in on, this code gets you back in.
        <strong> It is shown only once</strong> and nobody, including the Owner, can look it up later.
      </p>
      <p
        className={`${card} select-all break-all text-center font-mono text-xl tracking-wider`}
        data-testid="recovery-code"
      >
        {code}
      </p>
      <p className="text-sm">Write it down or save it in your password manager.</p>
      <label className="flex items-center gap-3 text-base">
        <input
          type="checkbox"
          className="h-6 w-6"
          checked={saved}
          onChange={(e) => setSaved(e.target.checked)}
        />
        I have saved my recovery code
      </label>
      <button className={btnPrimary} disabled={!saved} onClick={onDone}>
        Continue
      </button>
    </section>
  );
}
