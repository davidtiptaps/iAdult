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
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white ${ring ? 'ring-2 ring-blue-700 ring-offset-2 dark:ring-blue-400' : ''}`}
      style={{ width: size, height: size, background: person.color, fontSize: size * 0.38 }}
    >
      {person.initials}
    </span>
  );
}

export const btn =
  'inline-flex min-h-[44px] items-center justify-center rounded-lg px-4 py-2 text-base font-medium disabled:opacity-50';
export const btnPrimary = `${btn} bg-blue-700 text-white hover:bg-blue-800`;
export const btnSecondary = `${btn} border border-slate-400 bg-white text-slate-900 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100`;
export const btnDanger = `${btn} bg-red-700 text-white hover:bg-red-800`;
export const inputCls =
  'min-h-[44px] w-full rounded-lg border border-slate-400 bg-white px-3 py-2 text-base text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100';
export const card =
  'rounded-xl border border-slate-300 bg-white p-4 dark:border-slate-700 dark:bg-slate-900';
export const muted = 'text-slate-600 dark:text-slate-400';
