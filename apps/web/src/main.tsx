import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App } from './App';
import './index.css';
import { applyTheme, getTheme } from './lib/theme';
import { registerServiceWorker } from './lib/update';

applyTheme(getTheme());
registerServiceWorker();

const queryClient = new QueryClient();

// iOS home-screen apps can report a layout viewport shorter than the screen (the bar then floats
// above the home indicator). Use the full screen height when installed on a phone.
function fitHeight() {
  const standalone = (navigator as unknown as { standalone?: boolean }).standalone === true;
  const portrait = window.innerHeight >= window.innerWidth;
  const screenH = portrait ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height);
  const h = standalone && screenH > window.innerHeight && screenH - window.innerHeight < 120 ? screenH : 0;
  document.documentElement.style.setProperty('--app-h', h ? `${h}px` : '100%');
}
fitHeight();
window.addEventListener('resize', fitHeight);
window.addEventListener('orientationchange', fitHeight);

const container = document.getElementById('root');
if (!container) throw new Error('Root element not found');

createRoot(container).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
