import { NavLink } from 'react-router-dom';

const tabs = [
  { to: '/', label: 'Today', end: true },
  { to: '/items', label: 'Items', end: false },
  { to: '/add', label: 'Add', end: false },
  { to: '/search', label: 'Search', end: false },
  { to: '/settings', label: 'Settings', end: false },
] as const;

export function TabBar() {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 border-t border-slate-300 bg-white pb-[env(safe-area-inset-bottom)] dark:border-slate-700 dark:bg-slate-900"
    >
      <ul className="mx-auto flex max-w-xl">
        {tabs.map((tab) => (
          <li key={tab.to} className="flex-1">
            <NavLink
              to={tab.to}
              end={tab.end}
              className={({ isActive }) =>
                `flex min-h-[44px] items-center justify-center px-2 py-3 text-sm font-medium ${
                  isActive
                    ? 'text-blue-700 dark:text-blue-400'
                    : 'text-slate-600 dark:text-slate-400'
                }`
              }
            >
              {tab.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
