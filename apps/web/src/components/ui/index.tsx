import { useEffect, useId, useRef, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarCheck,
  CloudOff,
  FileText,
  Home,
  Inbox,
  LayoutGrid,
  Plus,
  RefreshCw,
  Search,
  Star,
  Check,
  type LucideIcon,
} from 'lucide-react';

const ICON = { strokeWidth: 1.8 } as const;

export function Page({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4 px-page pb-6 pt-[calc(1.5rem+env(safe-area-inset-top))]">
      {children}
    </div>
  );
}

export function IconButton({
  icon: Icon,
  label,
  onClick,
  to,
}: {
  icon: LucideIcon;
  label: string;
  onClick?: () => void;
  to?: string;
}) {
  const navigate = useNavigate();
  return (
    <button
      type="button"
      aria-label={label}
      onClick={() => (to ? navigate(to) : onClick?.())}
      className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-card text-ink shadow-card"
    >
      <Icon size={20} {...ICON} aria-hidden="true" />
    </button>
  );
}

export function Header({
  title,
  subtitle,
  back,
  backTo,
  action,
}: {
  title: string;
  subtitle?: string;
  back?: boolean;
  /** Where Back goes. Without it, Back returns to the previous page (or Today when there is none). */
  backTo?: string;
  action?: ReactNode;
}) {
  const navigate = useNavigate();
  const goBack = () => {
    if (backTo) navigate(backTo);
    else if (((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0) navigate(-1);
    else navigate('/');
  };
  return (
    <header className="flex items-start justify-between gap-3">
      <div className="flex min-w-0 items-start gap-3">
        {(back || backTo) && <IconButton icon={ArrowLeft} label="Back" onClick={goBack} />}
        <div className="min-w-0">
          <h1 className="text-[28px] font-bold leading-tight text-ink">{title}</h1>
          {subtitle && <p className="text-sm text-ink-2">{subtitle}</p>}
        </div>
      </div>
      {action}
    </header>
  );
}

/** Label and value rows for read views. Rows with an empty value are left out. */
export function Facts({ rows }: { rows: Array<[string, ReactNode]> }) {
  const shown = rows.filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== false);
  if (shown.length === 0) return null;
  return (
    <dl className="divide-y divide-line">
      {shown.map(([label, value]) => (
        <div key={label} className="flex min-h-11 items-center justify-between gap-4 py-2">
          <dt className="text-ink-2">{label}</dt>
          <dd className="text-right font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-card bg-card p-4 text-ink shadow-card ${className}`}>{children}</div>;
}

export function HeroCard({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`rounded-card bg-gradient-to-br from-hero-from to-hero-to p-4 text-on-hero shadow-card ${className}`}
    >
      {children}
    </div>
  );
}

export function DarkCard({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-card bg-dark-card p-4 text-on-dark shadow-card ${className}`}>{children}</div>;
}

export function Tabs({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: readonly string[];
  value: string;
  onChange: (v: string) => void;
  label: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="-mx-page flex gap-5 overflow-x-auto px-page [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {tabs.map((t) => (
        <button
          key={t}
          role="tab"
          type="button"
          aria-selected={t === value}
          onClick={() => onChange(t)}
          className={`min-h-11 shrink-0 border-b-2 text-base font-medium ${
            t === value ? 'border-accent text-ink' : 'border-transparent text-ink-2'
          }`}
        >
          {t}
        </button>
      ))}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  onDark = false,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  onDark?: boolean;
}) {
  const on = onDark ? 'bg-accent' : 'bg-toggle-on';
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-pressed={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className="inline-flex min-h-11 items-center"
    >
      <span
        className={`relative inline-block h-[30px] w-[52px] rounded-full transition-colors ${
          checked ? on : 'bg-toggle-off'
        }`}
      >
        <span
          className={`absolute top-[3px] size-6 rounded-full bg-knob transition-[left] ${
            checked ? 'left-[25px]' : 'left-[3px]'
          }`}
        />
      </span>
    </button>
  );
}

export function Chip({
  children,
  tone = 'neutral',
  selected,
  onClick,
}: {
  children: ReactNode;
  tone?: 'neutral' | 'warn';
  selected?: boolean;
  onClick?: () => void;
}) {
  const cls =
    tone === 'warn'
      ? 'bg-warn-chip text-on-warn-chip'
      : selected
        ? 'bg-dark-card text-on-dark'
        : 'border border-line bg-page text-ink-2';
  const base = `inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${cls}`;
  if (onClick) {
    return (
      <button type="button" aria-pressed={selected} onClick={onClick} className={`${base} min-h-11`}>
        {children}
      </button>
    );
  }
  return <span className={base}>{children}</span>;
}

export function ProgressBar({
  value,
  label,
  tone = 'light',
}: {
  value: number;
  label: string;
  tone?: 'light' | 'accent';
}) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      className="h-2 w-full overflow-hidden rounded-full bg-black/20"
    >
      <div className={`h-full rounded-full ${tone === 'accent' ? 'bg-accent' : 'bg-on-hero'}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Avatar({ initials, color, name, size = 32 }: { initials: string; color: string; name: string; size?: number }) {
  return (
    <span
      role="img"
      aria-label={name}
      title={name}
      className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white"
      style={{ width: size, height: size, background: color, fontSize: size * 0.38 }}
    >
      {initials}
    </span>
  );
}

export function AvatarStack({ people }: { people: { initials: string; color: string; name: string }[] }) {
  return (
    <ul className="flex -space-x-2" aria-label="People">
      {people.map((p) => (
        <li key={p.name} className="rounded-full ring-2 ring-page">
          <Avatar {...p} size={28} />
        </li>
      ))}
    </ul>
  );
}

export function Tile({
  icon: Icon,
  title,
  subtitle,
  enabled,
  onToggle,
  pinned = false,
  onPin,
  href,
}: {
  icon: LucideIcon;
  title: string;
  subtitle: string;
  enabled: boolean;
  onToggle: (v: boolean) => void;
  pinned?: boolean;
  onPin?: () => void;
  href?: string;
}) {
  const navigate = useNavigate();
  const Body = pinned ? DarkCard : Card;
  return (
    <Body className="flex flex-col gap-2">
      <div className="flex items-start justify-between">
        <span className={`inline-flex size-10 items-center justify-center rounded-full ${pinned ? 'bg-white/10' : 'bg-page'}`}>
          <Icon size={20} {...ICON} aria-hidden="true" />
        </span>
        {pinned && (
          <button
            type="button"
            aria-label={`Unpin ${title}`}
            onClick={onPin}
            className="inline-flex size-11 items-center justify-center text-accent"
          >
            <Star size={18} fill="currentColor" {...ICON} aria-hidden="true" />
          </button>
        )}
      </div>
      <button
        type="button"
        onClick={() => href && navigate(href)}
        className="min-h-11 text-left"
      >
        <span className="block text-base font-semibold">{title}</span>
        <span className={`block text-sm ${pinned ? 'text-on-dark-2' : 'text-ink-2'}`}>{subtitle}</span>
      </button>
      <div className="flex items-center justify-between">
        <span className={`text-xs ${pinned ? 'text-on-dark-2' : 'text-ink-2'}`}>{enabled ? 'On' : 'Off'}</span>
        <Toggle checked={enabled} onChange={onToggle} label={`${title} reminder`} onDark={pinned} />
      </div>
    </Body>
  );
}

export function ListRow({
  title,
  subtitle,
  leading,
  trailing,
  done = false,
  onClick,
}: {
  title: string;
  subtitle?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  done?: boolean;
  onClick?: () => void;
}) {
  const inner = (
    <>
      {leading}
      <span className="min-w-0 flex-1 text-left">
        <span className={`block truncate text-base font-medium ${done ? 'line-through opacity-60' : ''}`}>{title}</span>
        {subtitle && <span className="block truncate text-sm text-ink-2">{subtitle}</span>}
      </span>
      {trailing}
    </>
  );
  return (
    <li className="border-b border-line last:border-b-0">
      {onClick ? (
        <button type="button" onClick={onClick} className="flex min-h-11 w-full items-center gap-3 py-2">
          {inner}
        </button>
      ) : (
        <div className="flex min-h-11 items-center gap-3 py-2">{inner}</div>
      )}
    </li>
  );
}

export function RoundCheck({ checked, onChange, label, onDark = false }: { checked: boolean; onChange: (v: boolean) => void; label: string; onDark?: boolean }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className="inline-flex size-11 shrink-0 items-center justify-center"
    >
      <span
        className={`inline-flex size-6 items-center justify-center rounded-full border-2 ${
          onDark
            ? checked ? 'border-accent bg-accent text-on-accent' : 'border-on-dark-2'
            : checked ? 'border-dark-card bg-dark-card text-on-dark' : 'border-ink-2'
        }`}
      >
        {checked && <Check size={14} {...ICON} aria-hidden="true" />}
      </span>
    </button>
  );
}

const BAR_TABS: { to: string; label: string; icon: LucideIcon; end?: boolean }[] = [
  { to: '/', label: 'Today', icon: Home, end: true },
  { to: '/home', label: 'Home', icon: LayoutGrid },
  { to: '/add', label: 'Add', icon: Plus },
  { to: '/search', label: 'Search', icon: Search },
  { to: '/docs', label: 'Docs', icon: FileText },
];

/** Pages that belong to the Home tab, so it stays lit while you are in them. */
const HOME_PATHS = ['/home', '/items', '/chores', '/checklists', '/things'];

/** The Add sheet type to preselect when the + is tapped from a section page. */
export function addTypeFor(path: string): string | null {
  if (path.startsWith('/chores') || path === '/items/chore') return 'chore';
  if (path.startsWith('/checklists') || path === '/items/checklist') return 'template';
  if (path.startsWith('/things') || path === '/items/vehicle' || path === '/items/asset') return 'thing';
  if (path.startsWith('/docs')) return 'document';
  const m = /^\/items\/(reminder|bill|note)$/.exec(path);
  return m ? m[1]! : null;
}

export function BottomBar() {
  const { pathname } = useLocation();
  const addType = addTypeFor(pathname);
  return (
    <nav aria-label="Main" className="relative z-20 shrink-0 border-t border-line bg-page/90 px-4 pt-1.5 pb-[calc(0.25rem+env(safe-area-inset-bottom))] backdrop-blur-xl">
      <ul className="mx-auto flex max-w-xl items-center justify-between">
        {BAR_TABS.map(({ to, label, icon: Icon, end }) => (
          <li key={to}>
            <NavLink
              to={label === 'Add' && addType ? `/add?type=${addType}` : to}
              end={end}
              aria-label={label}
              className={({ isActive: active }) => {
                const isActive = active || (label === 'Home' && HOME_PATHS.some((p) => pathname.startsWith(p)));
                return (
                label === 'Add'
                  ? 'inline-flex size-12 items-center justify-center rounded-full bg-accent text-on-accent'
                  : `inline-flex size-12 flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] ${
                      isActive ? 'text-accent' : 'text-ink-2'
                    }`
                );
              }}
            >
              <Icon size={label === 'Add' ? 24 : 20} {...ICON} aria-hidden="true" />
              {label !== 'Add' && <span>{label}</span>}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function Sheet({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  // Keep the latest onClose in a ref so callers passing a fresh function each render
  // do not re-run the focus effect (which stole focus from inputs and closed the iOS keyboard).
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const el = ref.current;
    if (el && !el.contains(document.activeElement)) el.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeRef.current();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-30 flex items-end bg-black/40" onClick={onClose}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="mx-auto max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-card bg-card p-page pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-ink"
      >
        <h2 id={id} className="mb-3 text-xl font-bold">{title}</h2>
        {children}
      </div>
    </div>
  );
}

/** Styled "are you sure?" prompt used before every delete (never the browser confirm()). */
export function ConfirmSheet({
  open,
  title,
  text,
  confirmLabel = 'Delete',
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  text?: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="relative z-40">
      <Sheet open={open} title={title} onClose={onCancel}>
        <div role="alertdialog" aria-label="Confirm delete" className="space-y-3">
          {text && <p className="text-sm text-ink-2">{text}</p>}
          <SecondaryButton danger onClick={onConfirm}>{confirmLabel}</SecondaryButton>
          <SecondaryButton onClick={onCancel}>Keep it</SecondaryButton>
        </div>
      </Sheet>
    </div>
  );
}

export function FieldRow({ label, type, handle }: { label: string; type: string; handle?: ReactNode }) {
  return (
    <ListRow title={label} leading={handle} trailing={<Chip>{type}</Chip>} />
  );
}

export function TypePicker<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly { value: T; label: string; icon: LucideIcon }[];
  value?: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <ul aria-label={label} className="grid grid-cols-2 gap-3">
      {options.map(({ value: v, label: l, icon: Icon }) => (
        <li key={v}>
          <button
            type="button"
            aria-pressed={value === v}
            onClick={() => onChange(v)}
            className={`flex min-h-16 w-full items-center gap-3 rounded-card p-4 text-left font-semibold shadow-card ${
              value === v ? 'bg-dark-card text-on-dark' : 'bg-card text-ink'
            }`}
          >
            <Icon size={22} {...ICON} aria-hidden="true" />
            {l}
          </button>
        </li>
      ))}
    </ul>
  );
}

export function EmptyState({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return (
    <Card className="flex flex-col items-center gap-2 py-8 text-center">
      <Inbox size={28} className="text-ink-2" {...ICON} aria-hidden="true" />
      <p className="text-base font-semibold">{title}</p>
      <p className="text-sm text-ink-2">{text}</p>
      {action}
    </Card>
  );
}

export function Toast({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div role="status" className="fixed inset-x-0 bottom-24 z-40 mx-auto w-fit max-w-[90vw] rounded-full bg-dark-card px-4 py-2 text-sm text-on-dark shadow-card">
      {message}
    </div>
  );
}

export function SyncIndicator({ state }: { state: 'synced' | 'syncing' | 'offline' }) {
  const map = {
    synced: { icon: CalendarCheck, text: 'Synced' },
    syncing: { icon: RefreshCw, text: 'Syncing' },
    offline: { icon: CloudOff, text: 'Offline' },
  } as const;
  const { icon: Icon, text } = map[state];
  return (
    <span role="status" className="inline-flex items-center gap-1 text-xs text-ink-2">
      <Icon size={14} {...ICON} aria-hidden="true" />
      {text}
    </span>
  );
}

export const fieldCls =
  'min-h-11 w-full rounded-2xl border border-line bg-page px-4 py-2 text-base text-ink placeholder:text-ink-2';

export function PrimaryButton({
  children,
  onClick,
  type = 'button',
  disabled,
  keepFocus,
  onPointerUp,
}: {
  children: ReactNode;
  onClick?: () => void;
  type?: 'button' | 'submit';
  disabled?: boolean;
  /** Stops the tap blurring the focused input first (on iOS the keyboard closing shifts the layout and the tap is lost). */
  keepFocus?: boolean;
  /** Extra tap handler for iOS, where the click after a tap can get lost. */
  onPointerUp?: () => void;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      onPointerDown={keepFocus ? (e) => e.preventDefault() : undefined}
      onPointerUp={onPointerUp}
      className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-accent px-6 text-base font-semibold text-on-accent disabled:opacity-50"
    >
      {children}
    </button>
  );
}

export function SecondaryButton({ children, onClick, danger, disabled, type = 'button' }: { children: ReactNode; onClick?: () => void; danger?: boolean; disabled?: boolean; type?: 'button' | 'submit' }) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex min-h-11 w-full items-center justify-center rounded-full border border-line bg-card px-4 text-base font-medium disabled:opacity-70 ${danger ? 'text-danger' : 'text-ink'}`}
    >
      {children}
    </button>
  );
}
