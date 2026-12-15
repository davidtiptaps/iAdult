import type { Person } from '../lib/types';

export function Avatar({
  person,
  size = 36,
  ring = false,
}: {
  person: Pick<Person, 'initials' | 'color' | 'name'>;
  size?: number;
  ring?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      title={person.name}
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white ${ring ? 'ring-2 ring-focus ring-offset-2' : ''}`}
      style={{ width: size, height: size, background: person.color, fontSize: size * 0.38 }}
    >
      {person.initials}
    </span>
  );
}

export const btn =
  'inline-flex min-h-[44px] items-center justify-center rounded-lg px-4 py-2 text-base font-medium disabled:opacity-50';
export const btnPrimary = `${btn} bg-blue-700 text-white hover:bg-blue-800`;
export const btnSecondary = `${btn} border border-ink-2/50 bg-card text-ink hover:bg-page`;
export const btnDanger = `${btn} bg-red-700 text-white hover:bg-red-800`;
export const inputCls =
  'min-h-[44px] w-full rounded-lg border border-ink-2/50 bg-card px-3 py-2 text-base text-ink';
export const card =
  'rounded-card bg-card p-4 text-ink shadow-card';
export const muted = 'text-ink-2';
