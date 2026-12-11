import { useQuery } from '@tanstack/react-query';
import { fetchHealth } from '../lib/api';

export function Settings() {
  const { data, isPending } = useQuery({
    queryKey: ['health'],
    queryFn: fetchHealth,
    refetchInterval: 30_000,
  });

  const status = isPending ? 'Server: checking…' : data ? 'Server: OK' : 'Server: offline';

  return (
    <section>
      <h1 className="text-2xl font-semibold">Settings</h1>
      <p className="mt-2 text-slate-600 dark:text-slate-400">
        Household, reminders, and server options will live here.
      </p>
      <p className="mt-4 text-base" role="status">
        {status}
      </p>
    </section>
  );
}
