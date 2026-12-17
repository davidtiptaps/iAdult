import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { BottomBar } from './components/ui';
import { StoreProvider } from './components/StoreProvider';
import { Docs } from './routes/Docs';
import { CustomFields } from './routes/CustomFields';
import { ItemDetail } from './routes/ItemDetail';
import { NewDocument } from './routes/NewDocument';
import { AppLock } from './components/AppLock';
import { useMe, useSetupStatus } from './lib/auth';
import { Today } from './routes/Today';
import { Items } from './routes/Items';
import { Home } from './routes/Home';
import { Checklists } from './routes/Checklists';
import { Chores } from './routes/Chores';
import { Things } from './routes/Things';
import { Add } from './routes/Add';
import { Search } from './routes/Search';
import { Settings } from './routes/Settings';
import { Setup } from './routes/Setup';
import { Join } from './routes/Join';
import { SignIn } from './routes/SignIn';
import { Gallery } from './routes/Gallery';
import { UpdateBanner } from './components/UpdateBanner';

// The shell fills the real viewport (fixed inset-0): the page scrolls inside it and the tab bar
// sits in normal flow at the bottom, so it can never float above the home indicator.
const Shell = ({ children, tabs }: { children: React.ReactNode; tabs: boolean }) => (
  <div className="fixed inset-0 flex flex-col bg-page text-ink">
    <UpdateBanner />
    <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain ${tabs ? 'pb-6' : 'pb-[env(safe-area-inset-bottom)]'}`}>
      <main className={tabs ? 'mx-auto max-w-xl' : 'mx-auto max-w-xl px-4 pb-6 pt-[calc(1.5rem+env(safe-area-inset-top))]'}>{children}</main>
    </div>
    {tabs && <BottomBar />}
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
  if (me.isPending || (!me.data && setup.isPending)) return <Shell tabs={false}><p>Loading…</p></Shell>;
  if (!me.data && me.isError) {
    // Not a sign-out: the server could not be reached (and nothing is remembered on this device yet).
    return (
      <Shell tabs={false}>
        <section className="space-y-3">
          <h1 className="text-2xl font-semibold">Can't reach iAdult</h1>
          <p>The household server is off or out of range. This page retries by itself.</p>
          <button className="rounded-xl border border-line bg-card px-4 py-3" onClick={() => void me.refetch()}>Try again</button>
        </section>
      </Shell>
    );
  }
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
        <StoreProvider userId={me.data.user.id}>
        <Routes>
          <Route path="/" element={<Today />} />
          <Route path="/home" element={<Home />} />
          <Route path="/items" element={<Navigate to="/home" replace />} />
          <Route path="/chores" element={<Chores />} />
          <Route path="/checklists" element={<Checklists />} />
          <Route path="/items/checklist" element={<Checklists />} />
          <Route path="/items/chore" element={<Chores />} />
          <Route path="/items/vehicle" element={<Things />} />
          <Route path="/items/asset" element={<Things />} />
          <Route path="/things" element={<Things />} />
          <Route path="/items/:type" element={<Items />} />
          <Route path="/item/:id" element={<ItemDetail />} />
          <Route path="/add" element={<Add />} />
          <Route path="/search" element={<Search />} />
          <Route path="/custom-fields" element={<CustomFields />} />
          <Route path="/docs" element={<Docs />} />
          <Route path="/docs/new" element={<NewDocument />} />
          <Route path="/settings" element={<div className="px-4 py-6"><Settings /></div>} />
          <Route path="/settings/:page" element={<div className="px-4 py-6"><Settings /></div>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </StoreProvider>
      </AppLock>
    </Shell>
  );
}
