import { Terminal } from 'lucide-react';
import type { ReactNode } from 'react';
import { useApp } from '../store';
import { Button, EmptyState } from './ui';

export function PageFrame({ children, intro, actions, wide }: { children: ReactNode; intro?: ReactNode; actions?: ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? 'px-3 sm:px-5 py-4 sm:py-5' : 'px-3 sm:px-5 py-4 sm:py-5 max-w-[1680px] mx-auto'}>
      {(intro || actions) && (
        <div className="flex flex-wrap items-end gap-3 mb-4">
          {intro && <p className="text-[13px] text-tx-2 max-w-[72ch] leading-relaxed">{intro}</p>}
          {actions && <div className="ml-auto flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </div>
  );
}

/** Shown by data-driven pages when no export files exist yet. */
export function NoDataYet() {
  const { mode, navigate } = useApp();
  return (
    <div className="plate mx-3 sm:mx-5 my-5">
      <EmptyState
        icon={Terminal}
        title="No job data yet"
        body={
          <>
            The dashboard reads the CSV exports the scraper writes to <code className="font-mono text-cyan text-[12px]">out/</code>. None were found
            {mode === 'github' ? ' in the configured GitHub repository.' : ' on this server.'}
            <br />
            Run a scrape from Scraper Activity, or from a terminal with <code className="font-mono text-cyan text-[12px]">npm run scrape:once</code>.
          </>
        }
        action={
          <>
            <Button variant="primary" onClick={() => navigate('scraper')}>
              Open Scraper Activity
            </Button>
            <Button onClick={() => navigate('data')}>Import a CSV</Button>
          </>
        }
      />
    </div>
  );
}

