import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { discardFailedOutbox, getPendingSummary } from '@/lib/offlineDb';
import { syncPending } from '@/lib/offlineSync';
import { useToast } from '@/hooks/use-toast';
import { WifiOff, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';

const OfflineSyncBanner = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [pendingCount, setPendingCount] = useState(0);
  const [failedCount, setFailedCount] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const syncingRef = useRef(false);

  const refreshCounts = useCallback(async () => {
    const summary = await getPendingSummary().catch(() => ({ total: 0, failed: 0 }));
    setPendingCount(summary.total);
    setFailedCount(summary.failed);
    return summary;
  }, []);

  const runSync = useCallback(async () => {
    if (!user || syncingRef.current || !navigator.onLine) return;
    syncingRef.current = true;
    setSyncing(true);
    const result = await syncPending().finally(() => {
      syncingRef.current = false;
      setSyncing(false);
    });
    await refreshCounts();
    if (result.synced > 0) {
      toast({ title: 'Offline data synced!', description: `${result.synced} record${result.synced === 1 ? '' : 's'} uploaded.` });
    }
    if (result.failed > 0) {
      toast({
        title: 'Some records could not sync',
        description: `${result.failed} record${result.failed === 1 ? '' : 's'} will be retried when you tap Sync Now.`,
        variant: 'destructive',
      });
    }
  }, [user, refreshCounts, toast]);

  const discardFailed = async () => {
    if (!confirm(`Discard ${failedCount} record${failedCount === 1 ? '' : 's'} that could not sync? They will be lost from this device.`)) return;
    const discarded = await discardFailedOutbox().catch(() => 0);
    await refreshCounts();
    toast({ title: 'Failed records discarded', description: `${discarded} record${discarded === 1 ? '' : 's'} removed from the sync queue.` });
  };

  useEffect(() => {
    if (!user) return;
    const goOffline = () => setIsOffline(true);
    const goOnline = () => {
      setIsOffline(false);
      runSync();
    };
    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goOnline);
    refreshCounts().then(summary => {
      if (navigator.onLine && summary.total > 0) runSync();
    });
    return () => {
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', goOnline);
    };
  }, [user, refreshCounts, runSync]);

  if (!isOffline && pendingCount === 0) return null;

  return (
    <div className="bg-warning/10 border border-warning/30 text-warning rounded-lg px-4 py-2 flex items-center justify-between text-sm">
      <div className="flex items-center gap-2">
        {isOffline ? (
          <>
            <WifiOff className="h-4 w-4" />
            <span>You're offline. Changes are saved on this device and will sync when connected.</span>
          </>
        ) : (
          <>
            <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
            <span>
              {pendingCount} record{pendingCount === 1 ? '' : 's'} pending sync
              {failedCount > 0 ? ` · ${failedCount} could not sync` : ''}
            </span>
          </>
        )}
      </div>
      {!isOffline && pendingCount > 0 && (
        <div className="flex items-center gap-1">
          {failedCount > 0 && (
            <Button variant="ghost" size="sm" onClick={discardFailed} disabled={syncing} className="text-destructive hover:text-destructive">
              Discard failed
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={runSync} disabled={syncing}>
            {syncing ? 'Syncing...' : 'Sync Now'}
          </Button>
        </div>
      )}
    </div>
  );
};

export default OfflineSyncBanner;
