import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth, useIpGate } from './lib/auth';
import { Shell } from './components/Shell';
import { Loading } from './components/ui';
import Login from './pages/Login';
import Blocked from './pages/Blocked';

const Overview = lazy(() => import('./pages/Overview'));
const Creators = lazy(() => import('./pages/Creators'));
const Shops = lazy(() => import('./pages/Shops'));
const Users = lazy(() => import('./pages/Users'));
const Roles = lazy(() => import('./pages/Roles'));
const Security = lazy(() => import('./pages/Security'));
const Audit = lazy(() => import('./pages/Audit'));
const System = lazy(() => import('./pages/System'));
const Settings = lazy(() => import('./pages/Settings'));
const Streaming = lazy(() => import('./pages/Streaming'));
const AnimeImport = lazy(() => import('./pages/AnimeImport'));
const Anime = lazy(() => import('./pages/Anime'));
const Manga = lazy(() => import('./pages/Manga'));
const MangaBook = lazy(() => import('./pages/MangaBook'));
const AppUpdates = lazy(() => import('./pages/AppUpdates'));
const Characters = lazy(() => import('./pages/sample/Characters'));
const Homepage = lazy(() => import('./pages/Homepage'));
const Community = lazy(() => import('./pages/sample/Community'));
const AI = lazy(() => import('./pages/sample/AI'));
const Finance = lazy(() => import('./pages/sample/Finance'));
const Marketing = lazy(() => import('./pages/sample/Marketing'));
const Analytics = lazy(() => import('./pages/sample/Analytics'));

export default function App() {
  const { me, ready } = useAuth();
  const gate = useIpGate();
  // Nothing (not even the sign-in page) shows until the backend says this network may use the admin.
  if (gate.status === 'checking') return <Loading label="Checking access" />;
  if (gate.status === 'blocked') return <Blocked ip={gate.ip} onRetry={() => void gate.recheck()} />;
  if (!ready) return <Loading label="Restoring session" />;
  if (!me) return <Login />;
  return (
    <Shell>
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/" element={<Overview />} />
          <Route path="/analytics" element={<Analytics />} />
          <Route path="/anime" element={<Anime />} />
          <Route path="/streaming" element={<Streaming />} />
          <Route path="/import" element={<AnimeImport />} />
          <Route path="/manga" element={<Manga />} />
          <Route path="/manga/:id" element={<MangaBook />} />
          <Route path="/app-updates" element={<AppUpdates />} />
          <Route path="/characters" element={<Characters />} />
          <Route path="/curation" element={<Homepage />} />
          <Route path="/creators" element={<Creators />} />
          <Route path="/shops" element={<Shops />} />
          <Route path="/users" element={<Users />} />
          <Route path="/roles" element={<Roles />} />
          <Route path="/community" element={<Community />} />
          <Route path="/ai" element={<AI />} />
          <Route path="/finance" element={<Finance />} />
          <Route path="/marketing" element={<Marketing />} />
          <Route path="/security" element={<Security />} />
          <Route path="/audit" element={<Audit />} />
          <Route path="/system" element={<System />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </Shell>
  );
}
