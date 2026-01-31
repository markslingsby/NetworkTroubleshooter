import { useState, useEffect, useCallback } from 'react';
import {
  calculateTrend,
  getScoreHistory,
  getMetricHistory,
  calculateTimeOfDayPatterns,
  comparePeriods,
} from '@/services/trendAnalysis';
import { getLocalTestResults } from '@/services/localStorage';
import type { TrendData, TimeOfDayPattern, TestResult } from '@/types';

interface UseTrendsResult {
  // Trend data
  trend: TrendData | null;
  timeOfDayPatterns: TimeOfDayPattern[];
  scoreHistory: { date: string; score: number; testCount: number }[];

  // Loading states
  isLoading: boolean;
  error: string | null;

  // Actions
  refresh: () => Promise<void>;
  changePeriod: (period: '7d' | '30d' | '90d') => void;

  // Current period
  period: '7d' | '30d' | '90d';
}

export function useTrends(initialPeriod: '7d' | '30d' | '90d' = '30d'): UseTrendsResult {
  const [trend, setTrend] = useState<TrendData | null>(null);
  const [timeOfDayPatterns, setTimeOfDayPatterns] = useState<TimeOfDayPattern[]>([]);
  const [scoreHistory, setScoreHistory] = useState<{ date: string; score: number; testCount: number }[]>([]);
  const [period, setPeriod] = useState<'7d' | '30d' | '90d'>(initialPeriod);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadTrendData = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const periodDays = period === '7d' ? 7 : period === '30d' ? 30 : 90;

      // Load all data in parallel
      const [trendData, history, results] = await Promise.all([
        calculateTrend(period),
        getScoreHistory(periodDays),
        getLocalTestResults(500),
      ]);

      // Filter results for time-of-day patterns
      const startDate = new Date(Date.now() - periodDays * 24 * 60 * 60 * 1000);
      const filteredResults = results.filter((r) => new Date(r.timestamp) >= startDate);
      const patterns = calculateTimeOfDayPatterns(filteredResults);

      setTrend(trendData);
      setScoreHistory(history);
      setTimeOfDayPatterns(patterns);
    } catch (err) {
      console.error('Error loading trends:', err);
      setError(err instanceof Error ? err.message : 'Failed to load trends');
    } finally {
      setIsLoading(false);
    }
  }, [period]);

  useEffect(() => {
    loadTrendData();
  }, [loadTrendData]);

  const changePeriod = useCallback((newPeriod: '7d' | '30d' | '90d') => {
    setPeriod(newPeriod);
  }, []);

  return {
    trend,
    timeOfDayPatterns,
    scoreHistory,
    isLoading,
    error,
    refresh: loadTrendData,
    changePeriod,
    period,
  };
}

interface UseMetricTrendResult {
  data: { date: string; value: number; testCount: number }[];
  isLoading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

export function useMetricTrend(
  metric: 'downloadSpeed' | 'uploadSpeed' | 'latencyInternet' | 'packetLoss',
  days: number = 30
): UseMetricTrendResult {
  const [data, setData] = useState<{ date: string; value: number; testCount: number }[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const history = await getMetricHistory(metric, days);
      setData(history);
    } catch (err) {
      console.error('Error loading metric trend:', err);
      setError(err instanceof Error ? err.message : 'Failed to load data');
    } finally {
      setIsLoading(false);
    }
  }, [metric, days]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return {
    data,
    isLoading,
    error,
    refresh: loadData,
  };
}

interface UsePeriodComparisonResult {
  current: { avgScore: number; avgDownload: number | null; avgLatency: number | null };
  previous: { avgScore: number; avgDownload: number | null; avgLatency: number | null };
  changes: { score: number; download: number | null; latency: number | null };
  isLoading: boolean;
  error: string | null;
}

export function usePeriodComparison(
  currentDays: number = 7,
  previousDays: number = 7
): UsePeriodComparisonResult {
  const [data, setData] = useState<{
    current: { avgScore: number; avgDownload: number | null; avgLatency: number | null };
    previous: { avgScore: number; avgDownload: number | null; avgLatency: number | null };
    changes: { score: number; download: number | null; latency: number | null };
  }>({
    current: { avgScore: 0, avgDownload: null, avgLatency: null },
    previous: { avgScore: 0, avgDownload: null, avgLatency: null },
    changes: { score: 0, download: null, latency: null },
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadData = async () => {
      setIsLoading(true);
      setError(null);

      try {
        const comparison = await comparePeriods(currentDays, previousDays);
        setData(comparison);
      } catch (err) {
        console.error('Error loading comparison:', err);
        setError(err instanceof Error ? err.message : 'Failed to load data');
      } finally {
        setIsLoading(false);
      }
    };

    loadData();
  }, [currentDays, previousDays]);

  return {
    ...data,
    isLoading,
    error,
  };
}
