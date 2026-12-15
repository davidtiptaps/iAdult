import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { TabBar } from './components/TabBar';
import { AppLock } from './components/AppLock';
import { useMe, useSetupStatus } from './lib/auth';
import { Today } from './routes/Today';
import { Items } from './routes/Items';
import { Add } from './routes/Add';
import { Search } from './routes/Search';
import { Settings } from './routes/Settings';
import { Setup } from './routes/Setup';
import { Join } from './routes/Join';
import { SignIn } from './routes/SignIn';
import { Gallery } from './routes/Gallery';

const Shell = ({ children, tabs }: { children: React.ReactNode; tabs: boolean }) => (
  <div className="min-h-dvh pb-[calc(4.5rem+env(safe-area-inset-bottom))] pt-[env(safe-area-inset-top)]">
    <main className="mx-auto max-w-xl px-4 py-6">{children}</main>
    {tabs && <TabBar />}
  </div>
);

export function App() {
  const loc = useLocation();
  const me = useMe();
  const setup = useSetupStatus();

  // Public pages work whether or not anyone is signed in.
  if (import.meta.env.DEV && loc.pathname === '/dev/gallery') return <Gallery />;
  if (loc.pathname === '/setup') return <Shell tabs={false}><Setup /></Shell>;
  if (loc.pathname.startsWith('/join/')) {
    return (
      <Shell tabs={false}>
        <Routes>
          <Route path="/join/:token" element={<Join />} />
        </Routes>
      </Shell>
    );
  }
  if (me.isPending || setup.isPending) return <Shell tabs={false}><p>Loading…</p></Shell>;
  if (!me.data) {
    return (
      <Shell tabs={false}>
        {setup.data?.needsSetup ? (
          <section className="space-y-3">
            <h1 className="text-2xl font-semibold">Welcome to iAdult</h1>
            <p>Nobody has set up this household yet. Open the setup link that the server printed in its window.</p>
          </section>
        ) : (
          <SignIn />
        )}
      </Shell>
    );
  }
  return (
    <Shell tabs>
      <AppLock me={me.data}>
        <Routes>
          <Route path="/" element={<Today />} />
          <Route path="/items" element={<Items />} />
          <Route path="/add" element={<Add />} />
          <Route path="/search" element={<Search />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppLock>
    </Shell>
  );
}
