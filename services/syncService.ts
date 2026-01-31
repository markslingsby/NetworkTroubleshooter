import * as Network from 'expo-network';
import {
  getUnsyncedTestResults,
  markTestResultSynced,
  getSetting,
  setSetting,
  getPendingSyncItems,
  updateSyncQueueItem,
} from './localStorage';
import { saveTestResult } from './supabase';
import type { TestResult, OfflineState } from '@/types';

let syncInProgress = false;
let lastSyncAttempt: Date | null = null;

// Minimum time between sync attempts (in ms)
const MIN_SYNC_INTERVAL = 30000; // 30 seconds

/**
 * Check if device is online
 */
export async function isOnline(): Promise<boolean> {
  try {
    const state = await Network.getNetworkStateAsync();
    return state.isConnected === true && state.isInternetReachable === true;
  } catch {
    return false;
  }
}

/**
 * Get current offline state
 */
export async function getOfflineState(): Promise<OfflineState> {
  const online = await isOnline();
  const lastSyncTime = await getSetting('last_sync_time');
  const pendingResults = await getUnsyncedTestResults();

  return {
    isOffline: !online,
    pendingSyncCount: pendingResults.length,
    lastSyncTime,
    syncInProgress,
  };
}

/**
 * Sync all pending test results to Supabase
 */
export async function syncPendingResults(): Promise<{
  synced: number;
  failed: number;
  errors: string[];
}> {
  // Prevent concurrent syncs
  if (syncInProgress) {
    return { synced: 0, failed: 0, errors: ['Sync already in progress'] };
  }

  // Rate limit sync attempts
  if (lastSyncAttempt && Date.now() - lastSyncAttempt.getTime() < MIN_SYNC_INTERVAL) {
    return { synced: 0, failed: 0, errors: ['Rate limited'] };
  }

  // Check connectivity
  const online = await isOnline();
  if (!online) {
    return { synced: 0, failed: 0, errors: ['Device is offline'] };
  }

  syncInProgress = true;
  lastSyncAttempt = new Date();

  let synced = 0;
  let failed = 0;
  const errors: string[] = [];

  try {
    const unsyncedResults = await getUnsyncedTestResults();

    for (const result of unsyncedResults) {
      try {
        const savedResult = await saveTestResult(result);

        if (savedResult) {
          await markTestResultSynced(result.id);
          synced++;
        } else {
          failed++;
          errors.push(`Failed to sync result ${result.id}: No response from server`);
        }
      } catch (error) {
        failed++;
        const message = error instanceof Error ? error.message : 'Unknown error';
        errors.push(`Failed to sync result ${result.id}: ${message}`);
      }
    }

    // Process sync queue
    const queueResults = await processSyncQueue();
    synced += queueResults.synced;
    failed += queueResults.failed;
    errors.push(...queueResults.errors);

    // Update last sync time
    if (synced > 0) {
      await setSetting('last_sync_time', new Date().toISOString());
    }
  } finally {
    syncInProgress = false;
  }

  return { synced, failed, errors };
}

/**
 * Process the sync queue for other operations
 */
async function processSyncQueue(): Promise<{
  synced: number;
  failed: number;
  errors: string[];
}> {
  let synced = 0;
  let failed = 0;
  const errors: string[] = [];

  const pendingItems = await getPendingSyncItems();

  for (const item of pendingItems) {
    try {
      // For now, we only handle test result syncs directly
      // Sync queue is for future extensibility (e.g., network snapshots)
      if (item.tableName === 'test_results' && item.operation === 'insert') {
        // Already handled above
        await updateSyncQueueItem(item.id, true);
        synced++;
      } else {
        // Mark as processed for unhandled operations
        await updateSyncQueueItem(item.id, true);
        synced++;
      }
    } catch (error) {
      failed++;
      const message = error instanceof Error ? error.message : 'Unknown error';
      await updateSyncQueueItem(item.id, false, message);
      errors.push(`Queue item ${item.id}: ${message}`);
    }
  }

  return { synced, failed, errors };
}

/**
 * Schedule periodic sync (call this on app start)
 */
let syncIntervalId: ReturnType<typeof setInterval> | null = null;

export function startPeriodicSync(intervalMs: number = 60000): void {
  if (syncIntervalId) {
    return; // Already running
  }

  // Do an initial sync
  syncPendingResults().catch((err) => {
    console.error('Initial sync failed:', err);
  });

  // Schedule periodic syncs
  syncIntervalId = setInterval(async () => {
    const online = await isOnline();
    if (online) {
      syncPendingResults().catch((err) => {
        console.error('Periodic sync failed:', err);
      });
    }
  }, intervalMs);
}

/**
 * Stop periodic sync
 */
export function stopPeriodicSync(): void {
  if (syncIntervalId) {
    clearInterval(syncIntervalId);
    syncIntervalId = null;
  }
}

/**
 * Force immediate sync attempt
 */
export async function forceSync(): Promise<{
  synced: number;
  failed: number;
  errors: string[];
}> {
  // Reset rate limiting for force sync
  lastSyncAttempt = null;
  return syncPendingResults();
}

/**
 * Sync listener callback type
 */
type SyncListener = (state: OfflineState) => void;

const syncListeners: Set<SyncListener> = new Set();

/**
 * Subscribe to sync state changes
 */
export function addSyncListener(listener: SyncListener): () => void {
  syncListeners.add(listener);
  return () => syncListeners.delete(listener);
}

/**
 * Notify all sync listeners
 */
async function notifySyncListeners(): Promise<void> {
  const state = await getOfflineState();
  syncListeners.forEach((listener) => {
    try {
      listener(state);
    } catch (err) {
      console.error('Sync listener error:', err);
    }
  });
}

/**
 * Network state change handler
 */
export function setupNetworkListener(): () => void {
  const subscription = Network.addNetworkStateListener(async (state) => {
    if (state.isConnected && state.isInternetReachable) {
      // Device came online, attempt sync
      const result = await syncPendingResults();
      if (result.synced > 0 || result.failed > 0) {
        await notifySyncListeners();
      }
    }
    await notifySyncListeners();
  });

  return () => subscription.remove();
}
