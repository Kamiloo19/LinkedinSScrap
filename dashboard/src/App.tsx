import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { CircleAlert, RefreshCw } from 'lucide-react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { AppProvider, ToastProvider, useApp } from './store';
import { Atmosphere, Sidebar, Sigil, Toasts, Topbar } from './components/Shell';
import { JobDrawer } from './components/JobDrawer';
import { Button, EmptyState, Skeleton } from './components/ui';

const Overview = lazy(() => import('./pages/Overview'));
const Explorer = lazy(() => import('./pages/Explorer'));
const Campaigns = lazy(() => import('./pages/Campaigns'));
const Saved = lazy(() => import('./pages/Saved'));
const Tracker = lazy(() => import('./pages/Tracker'));
const Analytics = lazy(() => import('./pages/Analytics'));
const Scraper = lazy(() => import('./pages/Scraper'));
const DataPage = lazy(() => import('./pages/DataPage'));
const Settings = lazy(() => import('./pages/Settings'));

export default function App() {
  return (
    <ToastProvider>
      <AppProvider>
        <Root />
      </AppProvider>
    </ToastProvider>
  );
}

function Root() {
  const { state } = useApp();
  const { motion: motionPref, density, ambient } = state.settings;
  useEffect(() => {
    const el = document.documentElement;
    el.dataset.density = density;
    el.dataset.ambient = ambient ? 'on' : 'off';
    el.dataset.motion = motionPref === 'reduce' ? 'reduce' : 'normal';
  }, [density, ambient, motionPref]);
  return (
    <MotionConfig reducedMotion={motionPref === 'reduce' ? 'always' : motionPref === 'full' ? 'never' : 'user'}>
      <Atmosphere />
      <Layout />
      <Toasts />
    </MotionConfig>
  );
}

function Layout() {
  const { route, dataset, load } = useApp();
  const [mobileNav, setMobileNav] = useState(false);
  return (
    <div className="relative z-10 flex h-full">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[70] focus:px-3 focus:py-2 focus:bg-plate focus:text-cyan">
        Skip to content
      </a>
      <Sidebar mobileOpen={mobileNav} onMobileClose={() => setMobileNav(false)} />
      <div className="flex-1 min-w-0 flex flex-col">
        <Topbar onMenu={() => setMobileNav(true)} />
        <main id="main" className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
          {!dataset && load.phase === 'loading' ? (
            <BootScreen />
          ) : !dataset && load.phase === 'error' ? (
            <LoadError />
          ) : (
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={route}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: [0.2, 0.8, 0.2, 1] }}
                className="min-h-full"
              >
                <Suspense fallback={<PageSkeleton />}>
                  <Page />
                </Suspense>
              </motion.div>
            </AnimatePresence>
          )}
        </main>
      </div>
      <JobDrawer />
    </div>
  );
}

function Page() {
  const { route } = useApp();
  switch (route) {
    case 'overview':
      return <Overview />;
    case 'explorer':
      return <Explorer />;
    case 'campaigns':
      return <Campaigns />;
    case 'saved':
      return <Saved />;
    case 'tracker':
      return <Tracker />;
    case 'analytics':
      return <Analytics />;
    case 'scraper':
      return <Scraper />;
    case 'data':
      return <DataPage />;
    case 'settings':
      return <Settings />;
  }
}

function BootScreen() {
  const { load } = useApp();
  const p = load.progress;
  return (
    <div className="h-full grid place-items-center p-8">
      <div className="flex flex-col items-center gap-5 w-[320px]">
        <motion.div animate={{ rotate: 360 }} transition={{ duration: 14, ease: 'linear', repeat: Infinity }}>
          <Sigil size={64} />
        </motion.div>
        <div className="text-center">
          <div className="font-display text-[15px] font-semibold">{load.message || 'Loading'}</div>
          <div className="font-mono text-[11px] text-tx-3 mt-1">{p ? `${p[0]} / ${p[1]} files` : 'Parsing export files'}</div>
        </div>
        <div className="conduit flowing w-full">
          <span style={{ width: p ? `${(p[0] / Math.max(1, p[1])) * 100}%` : '35%' }} />
        </div>
      </div>
    </div>
  );
}

function LoadError() {
  const { load, reload, navigate, mode } = useApp();
  return (
    <div className="plate mx-3 sm:mx-5 my-5">
      <EmptyState
        icon={CircleAlert}
        title="Job data could not be loaded"
        body={
          <>
            <span className="font-mono text-[12px] text-crimson">{load.message}</span>
            <br />
            {mode === 'github'
              ? 'The dashboard is reading exports from GitHub. Check the repository settings, or run the local server with npm start.'
              : 'Check that the server is running and the output folder is readable.'}
          </>
        }
        action={
          <>
            <Button variant="primary" icon={RefreshCw} onClick={() => reload()}>
              Try again
            </Button>
            <Button onClick={() => navigate('settings')}>Open settings</Button>
          </>
        }
      />
    </div>
  );
}

function PageSkeleton() {
  return (
    <div className="px-5 py-5 grid grid-cols-4 gap-4">
      {Array.from({ length: 4 }).map((_, i) => (
        <Skeleton key={i} className="h-28" />
      ))}
      <Skeleton className="h-72 col-span-4" />
    </div>
  );
}
