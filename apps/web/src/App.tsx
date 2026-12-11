import { Navigate, Route, Routes } from 'react-router-dom';
import { TabBar } from './components/TabBar';
import { Today } from './routes/Today';
import { Items } from './routes/Items';
import { Add } from './routes/Add';
import { Search } from './routes/Search';
import { Settings } from './routes/Settings';

export function App() {
  return (
    <div className="min-h-dvh pb-[calc(4.5rem+env(safe-area-inset-bottom))] pt-[env(safe-area-inset-top)]">
      <main className="mx-auto max-w-xl px-4 py-6">
        <Routes>
          <Route path="/" element={<Today />} />
          <Route path="/items" element={<Items />} />
          <Route path="/add" element={<Add />} />
          <Route path="/search" element={<Search />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <TabBar />
    </div>
  );
}
