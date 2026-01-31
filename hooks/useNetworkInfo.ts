import { useEffect, useState, useCallback } from 'react';
import * as Network from 'expo-network';
import type { ConnectionType, QuickCheckResult } from '@/types';
import { performQuickCheck, getConnectionType } from '@/services/networkTests';

export function useNetworkInfo() {
  const [connectionType, setConnectionType] = useState<ConnectionType>('unknown');
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [isInternetReachable, setIsInternetReachable] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const refresh = useCallback(async () => {
    setIsLoading(true);
    try {
      const networkState = await Network.getNetworkStateAsync();
      const type = await getConnectionType();

      setConnectionType(type);
      setIsConnected(networkState.isConnected ?? false);
      setIsInternetReachable(networkState.isInternetReachable ?? false);
    } catch (error) {
      console.error('Error refreshing network info:', error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return {
    connectionType,
    isConnected,
    isInternetReachable,
    isLoading,
    refresh,
  };
}

export function useQuickCheck() {
  const [result, setResult] = useState<QuickCheckResult | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const runCheck = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const checkResult = await performQuickCheck();
      setResult(checkResult);
    } catch (err) {
      console.error('Error running quick check:', err);
      setError('Failed to check network status');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    runCheck();
  }, [runCheck]);

  return {
    result,
    isLoading,
    error,
    refresh: runCheck,
  };
}
