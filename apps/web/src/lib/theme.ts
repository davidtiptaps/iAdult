export type ThemeChoice = 'light' | 'dark' | 'system';
const KEY = 'iadult.theme';

export function getTheme(): ThemeChoice {
  const v = localStorage.getItem(KEY);
  return v === 'light' || v === 'dark' ? v : 'system';
}

export function applyTheme(choice: ThemeChoice): void {
  if (choice === 'system') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', choice);
  syncThemeColor(choice);
}

const PAGE_COLOR = { light: '#e8e9ee', dark: '#14151b' } as const;
let mq: MediaQueryList | undefined;

/** Keep the browser/iOS status bar colour equal to the page background. */
function syncThemeColor(choice: ThemeChoice): void {
  mq ??= window.matchMedia('(prefers-color-scheme: dark)');
  if (!mq.onchange) mq.onchange = () => syncThemeColor(getTheme());
  const mode = choice === 'system' ? (mq.matches ? 'dark' : 'light') : choice;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', PAGE_COLOR[mode]);
}

export function setTheme(choice: ThemeChoice): void {
  if (choice === 'system') localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, choice);
  applyTheme(choice);
}
