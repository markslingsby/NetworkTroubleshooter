import { getLocalTestResults } from './localStorage';
import { calculateTrend } from './trendAnalysis';
import type { TestResult, ExportSummary } from '@/types';

// Lazy load native modules to avoid crashes in Expo Go
let FileSystem: any = null;
let Sharing: any = null;
let modulesLoaded = false;
let modulesAvailable = false;

async function loadModules(): Promise<boolean> {
  if (modulesLoaded) return modulesAvailable;

  modulesLoaded = true; // Mark as attempted

  try {
    const fsModule = await import('expo-file-system');
    const shareModule = await import('expo-sharing');

    // Verify modules actually have the functions we need
    // In Expo Go, imports may succeed but functions are undefined
    if (typeof fsModule.writeAsStringAsync !== 'function' || !fsModule.documentDirectory) {
      console.log('expo-file-system: native module unavailable (requires development build)');
      modulesAvailable = false;
      return false;
    }

    if (typeof shareModule.isAvailableAsync !== 'function') {
      console.log('expo-sharing: native module unavailable (requires development build)');
      modulesAvailable = false;
      return false;
    }

    FileSystem = fsModule;
    Sharing = shareModule;
    modulesAvailable = true;
    return true;
  } catch (error) {
    console.log('Export modules: import failed (requires development build)');
    modulesAvailable = false;
    return false;
  }
}

/**
 * Check if export features are available
 */
export async function isExportAvailable(): Promise<boolean> {
  return loadModules();
}

/**
 * Export test results to CSV format
 */
export async function exportToCSV(
  days: number = 30,
  filename: string = 'network_tests'
): Promise<string> {
  const available = await loadModules();
  if (!available) {
    throw new Error('Export feature requires a development build');
  }

  const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const allResults = await getLocalTestResults(1000);
  const results = allResults.filter((r) => new Date(r.timestamp) >= startDate);

  if (results.length === 0) {
    throw new Error('No test results to export');
  }

  // CSV header
  const headers = [
    'Date',
    'Time',
    'Quality Score',
    'Connection Type',
    'Download (Mbps)',
    'Upload (Mbps)',
    'Latency (ms)',
    'Packet Loss (%)',
    'Jitter (ms)',
    'DNS Time (ms)',
    'Issues',
  ];

  // CSV rows
  const rows = results.map((result) => {
    const date = new Date(result.timestamp);
    return [
      date.toLocaleDateString(),
      date.toLocaleTimeString(),
      result.qualityScore.toString(),
      result.connectionType,
      result.metrics.downloadSpeed?.toFixed(2) ?? '',
      result.metrics.uploadSpeed?.toFixed(2) ?? '',
      result.metrics.latencyInternet?.toString() ?? '',
      result.metrics.packetLoss?.toFixed(2) ?? '',
      result.metrics.jitter?.toString() ?? '',
      result.metrics.dnsTime?.toString() ?? '',
      result.issuesDetected.map((i) => i.title).join('; '),
    ];
  });

  // Combine header and rows
  const csv = [headers, ...rows]
    .map((row) =>
      row
        .map((cell) => {
          // Escape quotes and wrap in quotes if contains comma or newline
          if (cell.includes(',') || cell.includes('"') || cell.includes('\n')) {
            return `"${cell.replace(/"/g, '""')}"`;
          }
          return cell;
        })
        .join(',')
    )
    .join('\n');

  // Write to file
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const filepath = `${FileSystem.documentDirectory}${filename}_${timestamp}.csv`;

  await FileSystem.writeAsStringAsync(filepath, csv, {
    encoding: FileSystem.EncodingType.UTF8,
  });

  return filepath;
}

/**
 * Export test results to JSON format with full data
 */
export async function exportToJSON(
  days: number = 30,
  filename: string = 'network_tests'
): Promise<string> {
  const available = await loadModules();
  if (!available) {
    throw new Error('Export feature requires a development build');
  }

  const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const endDate = new Date();

  const allResults = await getLocalTestResults(1000);
  const results = allResults.filter((r) => new Date(r.timestamp) >= startDate);

  if (results.length === 0) {
    throw new Error('No test results to export');
  }

  // Calculate trend and summary
  const period = days <= 7 ? '7d' : days <= 30 ? '30d' : '90d';
  const trend = await calculateTrend(period);

  // Build summary
  const summary: ExportSummary = {
    totalTests: results.length,
    averageScore: trend.averageScore,
    mostCommonIssue: trend.commonIssues[0]?.type ?? null,
    overallTrend: trend.direction,
    recommendations: getTopRecommendations(results),
  };

  const exportData = {
    format: 'json' as const,
    dateRange: {
      start: startDate.toISOString(),
      end: endDate.toISOString(),
    },
    tests: results,
    trends: trend,
    summary,
  };

  // Write to file
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const filepath = `${FileSystem.documentDirectory}${filename}_${timestamp}.json`;

  await FileSystem.writeAsStringAsync(filepath, JSON.stringify(exportData, null, 2), {
    encoding: FileSystem.EncodingType.UTF8,
  });

  return filepath;
}

/**
 * Share an exported file
 */
export async function shareExport(filepath: string): Promise<void> {
  const available = await loadModules();
  if (!available) {
    throw new Error('Share feature requires a development build');
  }

  const canShare = await Sharing.isAvailableAsync();

  if (!canShare) {
    throw new Error('Sharing is not available on this device');
  }

  await Sharing.shareAsync(filepath, {
    mimeType: filepath.endsWith('.csv') ? 'text/csv' : 'application/json',
    dialogTitle: 'Export Network Test Results',
  });
}

/**
 * Export and share in one step
 */
export async function exportAndShare(
  format: 'csv' | 'json',
  days: number = 30
): Promise<void> {
  const filepath = format === 'csv'
    ? await exportToCSV(days)
    : await exportToJSON(days);

  await shareExport(filepath);
}

/**
 * Get list of available exports
 */
export async function listExports(): Promise<
  { name: string; path: string; size: number; date: Date }[]
> {
  const available = await loadModules();
  if (!available) {
    return [];
  }

  const directory = FileSystem.documentDirectory;
  if (!directory) return [];

  const files = await FileSystem.readDirectoryAsync(directory);
  const exports = [];

  for (const file of files) {
    if (file.startsWith('network_tests') && (file.endsWith('.csv') || file.endsWith('.json'))) {
      const filepath = `${directory}${file}`;
      const info = await FileSystem.getInfoAsync(filepath);

      if (info.exists && !info.isDirectory) {
        exports.push({
          name: file,
          path: filepath,
          size: info.size ?? 0,
          date: new Date(info.modificationTime ?? Date.now()),
        });
      }
    }
  }

  return exports.sort((a, b) => b.date.getTime() - a.date.getTime());
}

/**
 * Delete an export file
 */
export async function deleteExport(filepath: string): Promise<void> {
  const available = await loadModules();
  if (!available) {
    return;
  }

  await FileSystem.deleteAsync(filepath, { idempotent: true });
}

/**
 * Clean up old exports (keep last N)
 */
export async function cleanupOldExports(keepCount: number = 5): Promise<number> {
  const exports = await listExports();

  if (exports.length <= keepCount) return 0;

  const toDelete = exports.slice(keepCount);
  let deleted = 0;

  for (const file of toDelete) {
    try {
      await deleteExport(file.path);
      deleted++;
    } catch (err) {
      console.error(`Failed to delete ${file.name}:`, err);
    }
  }

  return deleted;
}

/**
 * Get top recommendations from results
 */
function getTopRecommendations(results: TestResult[]): string[] {
  const recommendationCounts: Record<string, number> = {};

  results.forEach((result) => {
    result.recommendations.forEach((rec) => {
      recommendationCounts[rec.title] = (recommendationCounts[rec.title] || 0) + 1;
    });
  });

  return Object.entries(recommendationCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([title]) => title);
}

/**
 * Generate a human-readable report
 */
export async function generateReport(days: number = 30): Promise<string> {
  const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const allResults = await getLocalTestResults(1000);
  const results = allResults.filter((r) => new Date(r.timestamp) >= startDate);

  if (results.length === 0) {
    return 'No test data available for the selected period.';
  }

  const period = days <= 7 ? '7d' : days <= 30 ? '30d' : '90d';
  const trend = await calculateTrend(period);

  const lines = [
    '=== Network Quality Report ===',
    '',
    `Period: ${startDate.toLocaleDateString()} - ${new Date().toLocaleDateString()}`,
    `Total Tests: ${results.length}`,
    '',
    '--- Summary ---',
    `Average Quality Score: ${trend.averageScore}/100`,
    `Trend: ${trend.direction} (${trend.scoreChange >= 0 ? '+' : ''}${trend.scoreChange} points)`,
    '',
  ];

  // Average metrics
  const avgDownload = calculateAverage(results.map((r) => r.metrics.downloadSpeed));
  const avgUpload = calculateAverage(results.map((r) => r.metrics.uploadSpeed));
  const avgLatency = calculateAverage(results.map((r) => r.metrics.latencyInternet));

  lines.push('--- Average Metrics ---');
  if (avgDownload !== null) lines.push(`Download Speed: ${avgDownload.toFixed(1)} Mbps`);
  if (avgUpload !== null) lines.push(`Upload Speed: ${avgUpload.toFixed(1)} Mbps`);
  if (avgLatency !== null) lines.push(`Latency: ${avgLatency.toFixed(0)} ms`);
  lines.push('');

  // Common issues
  if (trend.commonIssues.length > 0) {
    lines.push('--- Most Common Issues ---');
    trend.commonIssues.slice(0, 3).forEach((issue, i) => {
      lines.push(`${i + 1}. ${issue.type} (${issue.percentage}% of tests)`);
    });
    lines.push('');
  }

  // Time patterns
  if (trend.peakHours.length > 0) {
    lines.push('--- Best Times to Use Network ---');
    lines.push(trend.peakHours.map((h) => formatHour(h)).join(', '));
    lines.push('');
  }

  if (trend.worstHours.length > 0) {
    lines.push('--- Times to Avoid ---');
    lines.push(trend.worstHours.map((h) => formatHour(h)).join(', '));
    lines.push('');
  }

  lines.push('Generated by Network Troubleshooter');
  lines.push(new Date().toLocaleString());

  return lines.join('\n');
}

function calculateAverage(values: (number | null)[]): number | null {
  const valid = values.filter((v): v is number => v !== null);
  if (valid.length === 0) return null;
  return valid.reduce((a, b) => a + b, 0) / valid.length;
}

function formatHour(hour: number): string {
  if (hour === 0) return '12am';
  if (hour === 12) return '12pm';
  if (hour < 12) return `${hour}am`;
  return `${hour - 12}pm`;
}
