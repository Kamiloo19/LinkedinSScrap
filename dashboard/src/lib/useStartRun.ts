import { useCallback, useState } from 'react';
import { ApiError, serverApi, triggerWorkflow } from './api';
import { useApp, useRun, useToast } from '../store';
import type { Campaign } from './types';

export interface RunParams {
  keywords: string;
  keywordVariants: string[];
  location: string;
  resultsPerSession: number;
  timePosted: Campaign['timePosted'];
  enrichJobDetails: boolean;
  includeKeywords: string[];
  excludeKeywords: string[];
}

export function campaignParams(c: Campaign): RunParams {
  return {
    keywords: c.keywords,
    keywordVariants: c.keywordVariants,
    location: c.location,
    resultsPerSession: c.resultsPerSession,
    timePosted: c.timePosted,
    enrichJobDetails: c.enrichJobDetails,
    includeKeywords: c.includeKeywords,
    excludeKeywords: c.excludeKeywords
  };
}

/**
 * Starts a real scrape: on the local server through the run manager, or in
 * static mode by dispatching the existing GitHub Actions workflow.
 */
export function useStartRun() {
  const { mode, update, refreshActions } = useApp();
  const { poll } = useRun();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);

  const start = useCallback(
    async (params: RunParams, campaign?: Campaign) => {
      setBusy(true);
      const stamp = (status: string, runId: string | null) =>
        campaign &&
        update((s) => ({
          ...s,
          campaigns: s.campaigns.map((c) => (c.id === campaign.id ? { ...c, lastRunAt: new Date().toISOString(), lastRunId: runId, lastRunStatus: status } : c))
        }));
      try {
        if (mode === 'server') {
          const res = await serverApi.startRun({ ...params, campaign: campaign ? { id: campaign.id, name: campaign.name } : undefined });
          stamp('running', res.current?.id || null);
          toast({ tone: 'info', title: 'Scrape started', body: 'Follow progress and logs in Scraper Activity.' });
          poll();
          return true;
        }
        const res = await triggerWorkflow({
          keywords: params.keywords,
          location: params.location,
          results: params.resultsPerSession,
          timePosted: params.timePosted,
          campaignId: campaign?.id,
          campaignName: campaign?.name,
          keywordVariants: campaign ? params.keywordVariants : undefined
        });
        if (!res.success) throw new Error(res.error || 'The workflow could not be started');
        stamp('dispatched', null);
        toast({ tone: 'info', title: 'GitHub Actions workflow dispatched', body: 'New exports appear after the workflow commits them (usually a few minutes).' });
        setTimeout(refreshActions, 6000);
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const status = err instanceof ApiError ? err.status : 0;
        toast({
          tone: status === 409 || status === 429 ? 'warn' : 'error',
          title: status === 409 ? 'A scrape is already running' : status === 429 ? 'Too soon for another run' : 'Scrape could not start',
          body:
            mode === 'github' && status === 404
              ? 'Static mode needs the Vercel /api/trigger function with GITHUB_TOKEN set. Locally, run npm start instead.'
              : msg
        });
        return false;
      } finally {
        setBusy(false);
      }
    },
    [mode, update, poll, toast, refreshActions]
  );
  return { start, busy };
}
