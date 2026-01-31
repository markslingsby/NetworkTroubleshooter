import { getLocalTestResults, saveTrendCache, getTrendCache } from './localStorage';
import type {
  TestResult,
  TrendData,
  IssueFrequency,
  TimeOfDayPattern,
  IssueCategory,
} from '@/types';

/**
 * Calculate trend data for a given time period
 */
export async function calculateTrend(
  period: '7d' | '30d' | '90d' = '30d'
): Promise<TrendData> {
  const now = new Date();
  const periodDays = period === '7d' ? 7 : period === '30d' ? 30 : 90;
  const startDate = new Date(now.getTime() - periodDays * 24 * 60 * 60 * 1000);

  // Try to get from cache first
  const cacheKey = `trend_${period}`;
  const cached = await getTrendCache(cacheKey);
  if (cached) {
    // Cache is valid, but we'll still calculate fresh data for accuracy
    // This is just to show the pattern - in production you'd check cache age
  }

  // Get test results for the period
  const allResults = await getLocalTestResults(1000); // Get up to 1000 results
  const results = allResults.filter((r) => new Date(r.timestamp) >= startDate);

  if (results.length === 0) {
    return {
      period,
      startDate: startDate.toISOString(),
      endDate: now.toISOString(),
      averageScore: 0,
      testCount: 0,
      scoreChange: 0,
      direction: 'stable',
      commonIssues: [],
      peakHours: [],
      worstHours: [],
    };
  }

  // Calculate average score
  const averageScore = Math.round(
    results.reduce((sum, r) => sum + r.qualityScore, 0) / results.length
  );

  // Calculate score change (compare first half to second half)
  let scoreChange = 0;
  let direction: 'improving' | 'stable' | 'degrading' = 'stable';

  if (results.length >= 4) {
    const midpoint = Math.floor(results.length / 2);
    const recentResults = results.slice(0, midpoint); // Most recent
    const olderResults = results.slice(midpoint);

    const recentAvg = recentResults.reduce((sum, r) => sum + r.qualityScore, 0) / recentResults.length;
    const olderAvg = olderResults.reduce((sum, r) => sum + r.qualityScore, 0) / olderResults.length;

    scoreChange = Math.round(recentAvg - olderAvg);

    if (scoreChange >= 5) {
      direction = 'improving';
    } else if (scoreChange <= -5) {
      direction = 'degrading';
    }
  }

  // Calculate common issues
  const issueCount: Record<string, { count: number; category: IssueCategory }> = {};

  results.forEach((result) => {
    result.issuesDetected.forEach((issue) => {
      if (!issueCount[issue.type]) {
        issueCount[issue.type] = { count: 0, category: 'device' }; // Default category
      }
      issueCount[issue.type].count++;
    });
  });

  const commonIssues: IssueFrequency[] = Object.entries(issueCount)
    .map(([type, data]) => ({
      type,
      category: data.category,
      count: data.count,
      percentage: Math.round((data.count / results.length) * 100),
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  // Calculate time-of-day patterns
  const timeOfDayData = calculateTimeOfDayPatterns(results);

  // Find peak (best) and worst hours
  const sortedByScore = [...timeOfDayData].sort((a, b) => b.averageScore - a.averageScore);
  const peakHours = sortedByScore
    .filter((h) => h.testCount >= 2)
    .slice(0, 3)
    .map((h) => h.hour);

  const worstHours = sortedByScore
    .filter((h) => h.testCount >= 2)
    .reverse()
    .slice(0, 3)
    .map((h) => h.hour);

  // Cache the result
  await saveTrendCache(
    cacheKey,
    averageScore,
    results.length,
    commonIssues,
    timeOfDayData.map((t) => ({ hour: t.hour, avgScore: t.averageScore, count: t.testCount })),
    new Date(Date.now() + 60 * 60 * 1000).toISOString() // Expires in 1 hour
  );

  return {
    period,
    startDate: startDate.toISOString(),
    endDate: now.toISOString(),
    averageScore,
    testCount: results.length,
    scoreChange,
    direction,
    commonIssues,
    peakHours,
    worstHours,
  };
}

/**
 * Calculate time-of-day performance patterns
 */
export function calculateTimeOfDayPatterns(results: TestResult[]): TimeOfDayPattern[] {
  const hourlyData: Record<
    number,
    {
      scores: number[];
      latencies: number[];
      downloads: number[];
    }
  > = {};

  // Initialize all hours
  for (let i = 0; i < 24; i++) {
    hourlyData[i] = { scores: [], latencies: [], downloads: [] };
  }

  // Aggregate data by hour
  results.forEach((result) => {
    const hour = new Date(result.timestamp).getHours();
    hourlyData[hour].scores.push(result.qualityScore);

    if (result.metrics.latencyInternet !== null) {
      hourlyData[hour].latencies.push(result.metrics.latencyInternet);
    }
    if (result.metrics.downloadSpeed !== null) {
      hourlyData[hour].downloads.push(result.metrics.downloadSpeed);
    }
  });

  // Calculate averages
  return Object.entries(hourlyData).map(([hour, data]) => ({
    hour: parseInt(hour, 10),
    averageScore: data.scores.length > 0
      ? Math.round(data.scores.reduce((a, b) => a + b, 0) / data.scores.length)
      : 0,
    testCount: data.scores.length,
    averageLatency: data.latencies.length > 0
      ? Math.round(data.latencies.reduce((a, b) => a + b, 0) / data.latencies.length)
      : null,
    averageDownload: data.downloads.length > 0
      ? Math.round(data.downloads.reduce((a, b) => a + b, 0) / data.downloads.length * 10) / 10
      : null,
  }));
}

/**
 * Get score history for charting (date -> score)
 */
export async function getScoreHistory(
  days: number = 30
): Promise<{ date: string; score: number; testCount: number }[]> {
  const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const allResults = await getLocalTestResults(1000);
  const results = allResults.filter((r) => new Date(r.timestamp) >= startDate);

  // Group by date
  const dateScores: Record<string, { scores: number[]; count: number }> = {};

  results.forEach((result) => {
    const date = result.timestamp.split('T')[0]; // YYYY-MM-DD
    if (!dateScores[date]) {
      dateScores[date] = { scores: [], count: 0 };
    }
    dateScores[date].scores.push(result.qualityScore);
    dateScores[date].count++;
  });

  // Convert to array and sort by date
  return Object.entries(dateScores)
    .map(([date, data]) => ({
      date,
      score: Math.round(data.scores.reduce((a, b) => a + b, 0) / data.scores.length),
      testCount: data.count,
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Get metric history for detailed charting
 */
export async function getMetricHistory(
  metric: 'downloadSpeed' | 'uploadSpeed' | 'latencyInternet' | 'packetLoss',
  days: number = 30
): Promise<{ date: string; value: number; testCount: number }[]> {
  const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const allResults = await getLocalTestResults(1000);
  const results = allResults.filter((r) => new Date(r.timestamp) >= startDate);

  // Group by date
  const dateValues: Record<string, { values: number[]; count: number }> = {};

  results.forEach((result) => {
    const value = result.metrics[metric];
    if (value === null) return;

    const date = result.timestamp.split('T')[0];
    if (!dateValues[date]) {
      dateValues[date] = { values: [], count: 0 };
    }
    dateValues[date].values.push(value);
    dateValues[date].count++;
  });

  return Object.entries(dateValues)
    .map(([date, data]) => ({
      date,
      value: Math.round(data.values.reduce((a, b) => a + b, 0) / data.values.length * 10) / 10,
      testCount: data.count,
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Get comparison between time periods
 */
export async function comparePeriods(
  currentDays: number = 7,
  previousDays: number = 7
): Promise<{
  current: { avgScore: number; avgDownload: number | null; avgLatency: number | null };
  previous: { avgScore: number; avgDownload: number | null; avgLatency: number | null };
  changes: {
    score: number;
    download: number | null;
    latency: number | null;
  };
}> {
  const now = new Date();
  const currentStart = new Date(now.getTime() - currentDays * 24 * 60 * 60 * 1000);
  const previousStart = new Date(currentStart.getTime() - previousDays * 24 * 60 * 60 * 1000);

  const allResults = await getLocalTestResults(1000);

  const currentResults = allResults.filter((r) => {
    const date = new Date(r.timestamp);
    return date >= currentStart && date <= now;
  });

  const previousResults = allResults.filter((r) => {
    const date = new Date(r.timestamp);
    return date >= previousStart && date < currentStart;
  });

  const calcAverages = (results: TestResult[]) => {
    if (results.length === 0) {
      return { avgScore: 0, avgDownload: null, avgLatency: null };
    }

    const avgScore = Math.round(
      results.reduce((sum, r) => sum + r.qualityScore, 0) / results.length
    );

    const downloads = results
      .map((r) => r.metrics.downloadSpeed)
      .filter((v): v is number => v !== null);
    const avgDownload = downloads.length > 0
      ? Math.round(downloads.reduce((a, b) => a + b, 0) / downloads.length * 10) / 10
      : null;

    const latencies = results
      .map((r) => r.metrics.latencyInternet)
      .filter((v): v is number => v !== null);
    const avgLatency = latencies.length > 0
      ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)
      : null;

    return { avgScore, avgDownload, avgLatency };
  };

  const current = calcAverages(currentResults);
  const previous = calcAverages(previousResults);

  return {
    current,
    previous,
    changes: {
      score: current.avgScore - previous.avgScore,
      download:
        current.avgDownload !== null && previous.avgDownload !== null
          ? Math.round((current.avgDownload - previous.avgDownload) * 10) / 10
          : null,
      latency:
        current.avgLatency !== null && previous.avgLatency !== null
          ? current.avgLatency - previous.avgLatency
          : null,
    },
  };
}
