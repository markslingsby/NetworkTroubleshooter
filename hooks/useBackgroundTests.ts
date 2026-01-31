import { useEffect, useCallback, useRef } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { useAppStore } from '@/lib/store';
import { performQuickCheck, runFullDiagnostics, getConnectionType } from '@/services/networkTests';
import {
  calculateQualityScore,
  detectIssues,
  generateRecommendations,
  performFullAnalysis,
} from '@/services/diagnostics';
import { getLocationWithTimeout } from '@/services/location';
import { saveTestResult } from '@/services/supabase';
import { saveLocalTestResult } from '@/services/localStorage';
import { isOnline, syncPendingResults, getOfflineState } from '@/services/syncService';
import type { TestResult, TestProgress } from '@/types';

export function useBackgroundTests() {
  const {
    setQuickCheck,
    setCurrentTest,
    setTestProgress,
    addTestToHistory,
    setOfflineState,
  } = useAppStore();

  const isRunningRef = useRef(false);
  const appStateRef = useRef<AppStateStatus>(AppState.currentState);

  // Run quick check when app comes to foreground
  const runQuickCheck = useCallback(async () => {
    try {
      const result = await performQuickCheck();
      setQuickCheck(result);
      return result;
    } catch (error) {
      console.error('Quick check error:', error);
      return null;
    }
  }, [setQuickCheck]);

  // Run full diagnostic suite
  const runFullTest = useCallback(async (): Promise<TestResult | null> => {
    console.log('runFullTest called, isRunning:', isRunningRef.current);

    if (isRunningRef.current) {
      console.log('Test already in progress, skipping');
      return null;
    }

    isRunningRef.current = true;
    console.log('Starting full test...');

    try {
      // Update progress: starting
      setTestProgress({
        stage: 'checking_connection',
        progress: 0,
        currentTest: 'Checking connection...',
        completed: [],
      });

      // Get connection type
      const connectionType = await getConnectionType();

      // Get location in parallel with tests
      const locationPromise = getLocationWithTimeout(10000);

      // Progress callback for diagnostic tests
      const onProgress = (stage: string, progress: number) => {
        setTestProgress({
          stage: 'testing_latency',
          progress,
          currentTest: stage,
          completed: [],
        });
      };

      // Update progress: testing
      setTestProgress({
        stage: 'testing_latency',
        progress: 5,
        currentTest: 'Running network tests...',
        completed: [],
      });

      // Run full diagnostics
      console.log('Running full diagnostics...');
      const metrics = await runFullDiagnostics(onProgress);
      console.log('Diagnostics complete:', metrics);

      // Wait for location
      const location = await locationPromise;
      console.log('Location:', location);

      // Update progress: analyzing
      setTestProgress({
        stage: 'analyzing',
        progress: 95,
        currentTest: 'Analyzing results...',
        completed: ['latency', 'dns', 'speed'],
      });

      // Perform full analysis with enhanced classification
      const analysis = performFullAnalysis(metrics, connectionType);

      // Create test result
      const testResult: TestResult = {
        id: generateId(),
        userId: '', // Will be set by Supabase
        timestamp: new Date().toISOString(),
        location: location
          ? { latitude: location.latitude, longitude: location.longitude }
          : null,
        connectionType,
        ssid: null, // Would require native module
        carrier: null, // Would require native module
        metrics,
        qualityScore: analysis.qualityScore,
        issuesDetected: analysis.issues,
        recommendations: analysis.recommendations,
      };

      // Update state
      setCurrentTest(testResult);
      setTestProgress({
        stage: 'complete',
        progress: 100,
        currentTest: 'Complete',
        completed: ['latency', 'dns', 'speed', 'analysis'],
      });

      // Save to local SQLite first (always works offline)
      try {
        await saveLocalTestResult(testResult, {
          confidenceScores: analysis.confidenceScores,
          enhancedIssues: analysis.enhancedIssues,
          enhancedRecommendations: analysis.enhancedRecommendations,
        });
        console.log('Saved test result to local storage');
      } catch (err) {
        console.error('Error saving to local storage:', err);
      }

      // Check if online and save to Supabase
      const online = await isOnline();
      if (online) {
        // Save to Supabase (don't block on this)
        saveTestResult(testResult)
          .then((saved) => {
            if (saved) {
              addTestToHistory(saved);
            }
          })
          .catch((err) => {
            console.error('Error saving test result to Supabase:', err);
          });
      } else {
        // Offline mode - add to local history immediately
        addTestToHistory(testResult);
        console.log('Offline: test result saved locally, will sync later');
      }

      // Update offline state
      getOfflineState().then(setOfflineState).catch(console.error);

      return testResult;
    } catch (error) {
      console.error('Full test error:', error);
      setTestProgress({
        stage: 'error',
        progress: 0,
        currentTest: 'Error running tests',
        completed: [],
      });
      return null;
    } finally {
      isRunningRef.current = false;
    }
  }, [setTestProgress, setCurrentTest, addTestToHistory]);

  // Reset test state
  const resetTest = useCallback(() => {
    console.log('resetTest called, clearing state...');
    // Reset the running ref to allow new tests
    isRunningRef.current = false;
    setCurrentTest(null);
    setTestProgress({
      stage: 'idle',
      progress: 0,
      currentTest: '',
      completed: [],
    });
    console.log('State cleared, isRunning now:', isRunningRef.current);
  }, [setCurrentTest, setTestProgress]);

  // Listen for app state changes
  useEffect(() => {
    const subscription = AppState.addEventListener(
      'change',
      (nextAppState: AppStateStatus) => {
        // App came to foreground
        if (
          appStateRef.current.match(/inactive|background/) &&
          nextAppState === 'active'
        ) {
          runQuickCheck();
        }
        appStateRef.current = nextAppState;
      }
    );

    // Run initial quick check
    runQuickCheck();

    return () => {
      subscription.remove();
    };
  }, [runQuickCheck]);

  // Sync pending results when coming back online
  const syncResults = useCallback(async () => {
    try {
      const result = await syncPendingResults();
      if (result.synced > 0) {
        console.log(`Synced ${result.synced} test results`);
      }
      const state = await getOfflineState();
      setOfflineState(state);
    } catch (err) {
      console.error('Sync error:', err);
    }
  }, [setOfflineState]);

  return {
    runQuickCheck,
    runFullTest,
    resetTest,
    syncResults,
    isRunning: isRunningRef.current,
  };
}

// Generate a unique ID
function generateId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}
