import { getDatabase, isSQLiteAvailable } from './database';
import type {
  TestResult,
  NetworkMetrics,
  DetectedIssue,
  Recommendation,
  EnhancedDetectedIssue,
  EnhancedRecommendation,
  TestConfidenceScores,
  LocalTestResult,
  TrendCache,
  DiscoveredDevice,
  NetworkTopology,
} from '@/types';

// ============================================================================
// Test Results CRUD
// ============================================================================

/**
 * Save a test result to local SQLite storage
 */
export async function saveLocalTestResult(
  result: TestResult,
  enhanced?: {
    confidenceScores?: TestConfidenceScores;
    enhancedIssues?: EnhancedDetectedIssue[];
    enhancedRecommendations?: EnhancedRecommendation[];
  }
): Promise<void> {
  const available = await isSQLiteAvailable();
  if (!available) {
    console.log('SQLite not available, skipping local save');
    return;
  }

  const db = await getDatabase();

  await db.runAsync(
    `INSERT OR REPLACE INTO local_test_results (
      id, timestamp, synced, user_id, connection_type, ssid, carrier,
      location_latitude, location_longitude,
      metrics_json, quality_score, issues_json, recommendations_json,
      confidence_scores_json, enhanced_issues_json, enhanced_recommendations_json,
      updated_at
    ) VALUES (?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
    [
      result.id,
      result.timestamp,
      result.userId || null,
      result.connectionType,
      result.ssid || null,
      result.carrier || null,
      result.location?.latitude ?? null,
      result.location?.longitude ?? null,
      JSON.stringify(result.metrics),
      result.qualityScore,
      JSON.stringify(result.issuesDetected),
      JSON.stringify(result.recommendations),
      enhanced?.confidenceScores ? JSON.stringify(enhanced.confidenceScores) : null,
      enhanced?.enhancedIssues ? JSON.stringify(enhanced.enhancedIssues) : null,
      enhanced?.enhancedRecommendations ? JSON.stringify(enhanced.enhancedRecommendations) : null,
    ]
  );
}

/**
 * Get a test result by ID
 */
export async function getLocalTestResult(id: string): Promise<TestResult | null> {
  const available = await isSQLiteAvailable();
  if (!available) {
    return null;
  }

  const db = await getDatabase();
  const row = await db.getFirstAsync<LocalTestResultRow>(
    'SELECT * FROM local_test_results WHERE id = ?',
    [id]
  );

  return row ? rowToTestResult(row) : null;
}

/**
 * Get all local test results
 */
export async function getLocalTestResults(
  limit: number = 100,
  offset: number = 0
): Promise<TestResult[]> {
  const available = await isSQLiteAvailable();
  if (!available) {
    return [];
  }

  const db = await getDatabase();
  const rows = await db.getAllAsync<LocalTestResultRow>(
    'SELECT * FROM local_test_results ORDER BY timestamp DESC LIMIT ? OFFSET ?',
    [limit, offset]
  );

  return rows.map(rowToTestResult);
}

/**
 * Get unsynced test results
 */
export async function getUnsyncedTestResults(): Promise<TestResult[]> {
  const available = await isSQLiteAvailable();
  if (!available) {
    return [];
  }

  const db = await getDatabase();
  const rows = await db.getAllAsync<LocalTestResultRow>(
    'SELECT * FROM local_test_results WHERE synced = 0 ORDER BY timestamp ASC'
  );

  return rows.map(rowToTestResult);
}

/**
 * Mark a test result as synced
 */
export async function markTestResultSynced(id: string): Promise<void> {
  const available = await isSQLiteAvailable();
  if (!available) return;

  const db = await getDatabase();
  await db.runAsync(
    'UPDATE local_test_results SET synced = 1, updated_at = datetime(\'now\') WHERE id = ?',
    [id]
  );
}

/**
 * Delete old synced test results (keep last N)
 */
export async function pruneOldTestResults(keepCount: number = 500): Promise<number> {
  const available = await isSQLiteAvailable();
  if (!available) return 0;

  const db = await getDatabase();

  const result = await db.runAsync(
    `DELETE FROM local_test_results
     WHERE synced = 1 AND id NOT IN (
       SELECT id FROM local_test_results
       ORDER BY timestamp DESC
       LIMIT ?
     )`,
    [keepCount]
  );

  return result.changes;
}

// ============================================================================
// Trend Cache CRUD
// ============================================================================

/**
 * Save or update trend cache
 */
export async function saveTrendCache(
  period: string,
  avgScore: number,
  testCount: number,
  commonIssues?: { type: string; count: number }[],
  timeOfDay?: { hour: number; avgScore: number; count: number }[],
  expiresAt?: string
): Promise<void> {
  const available = await isSQLiteAvailable();
  if (!available) {
    return;
  }

  const db = await getDatabase();

  await db.runAsync(
    `INSERT OR REPLACE INTO trend_cache (
      period, avg_score, test_count, common_issues_json, time_of_day_json,
      created_at, expires_at
    ) VALUES (?, ?, ?, ?, ?, datetime('now'), ?)`,
    [
      period,
      avgScore,
      testCount,
      commonIssues ? JSON.stringify(commonIssues) : null,
      timeOfDay ? JSON.stringify(timeOfDay) : null,
      expiresAt || null,
    ]
  );
}

/**
 * Get trend cache for a period
 */
export async function getTrendCache(period: string): Promise<TrendCache | null> {
  const available = await isSQLiteAvailable();
  if (!available) {
    return null;
  }

  const db = await getDatabase();
  const row = await db.getFirstAsync<TrendCacheRow>(
    `SELECT * FROM trend_cache
     WHERE period = ?
     AND (expires_at IS NULL OR expires_at > datetime('now'))`,
    [period]
  );

  if (!row) return null;

  return {
    period: row.period,
    avgScore: row.avg_score,
    testCount: row.test_count,
    createdAt: row.created_at,
  };
}

/**
 * Clear expired trend cache entries
 */
export async function clearExpiredTrendCache(): Promise<void> {
  const available = await isSQLiteAvailable();
  if (!available) return;

  const db = await getDatabase();
  await db.runAsync(
    'DELETE FROM trend_cache WHERE expires_at IS NOT NULL AND expires_at <= datetime(\'now\')'
  );
}

// ============================================================================
// Network Topology / Discovered Devices
// ============================================================================

/**
 * Save a discovered device
 */
export async function saveDiscoveredDevice(device: DiscoveredDevice): Promise<void> {
  const available = await isSQLiteAvailable();
  if (!available) {
    return;
  }

  const db = await getDatabase();

  await db.runAsync(
    `INSERT OR REPLACE INTO discovered_devices (
      ip_address, hostname, mac_address, manufacturer, open_ports_json,
      response_time, device_type, last_seen
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      device.ipAddress,
      device.hostname || null,
      device.macAddress || null,
      device.manufacturer || null,
      JSON.stringify(device.openPorts),
      device.responseTime,
      device.deviceType || null,
      device.lastSeen,
    ]
  );
}

/**
 * Get all discovered devices
 */
export async function getDiscoveredDevices(): Promise<DiscoveredDevice[]> {
  const available = await isSQLiteAvailable();
  if (!available) return [];

  const db = await getDatabase();
  const rows = await db.getAllAsync<DiscoveredDeviceRow>(
    'SELECT * FROM discovered_devices ORDER BY last_seen DESC'
  );

  return rows.map(rowToDiscoveredDevice);
}

/**
 * Get recently seen devices (within last N hours)
 */
export async function getRecentDevices(hoursAgo: number = 24): Promise<DiscoveredDevice[]> {
  const available = await isSQLiteAvailable();
  if (!available) {
    return [];
  }

  const db = await getDatabase();
  const cutoff = new Date(Date.now() - hoursAgo * 60 * 60 * 1000).toISOString();

  const rows = await db.getAllAsync<DiscoveredDeviceRow>(
    'SELECT * FROM discovered_devices WHERE last_seen >= ? ORDER BY last_seen DESC',
    [cutoff]
  );

  return rows.map(rowToDiscoveredDevice);
}

/**
 * Delete old discovered devices
 */
export async function pruneOldDevices(daysOld: number = 30): Promise<number> {
  const available = await isSQLiteAvailable();
  if (!available) return 0;

  const db = await getDatabase();
  const cutoff = new Date(Date.now() - daysOld * 24 * 60 * 60 * 1000).toISOString();

  const result = await db.runAsync(
    'DELETE FROM discovered_devices WHERE last_seen < ?',
    [cutoff]
  );

  return result.changes;
}

// ============================================================================
// Network Snapshots
// ============================================================================

/**
 * Save a network snapshot
 */
export async function saveNetworkSnapshot(
  id: string,
  ssid: string | null,
  topology: NetworkTopology
): Promise<void> {
  const available = await isSQLiteAvailable();
  if (!available) return;

  const db = await getDatabase();

  await db.runAsync(
    `INSERT INTO network_snapshots (
      id, timestamp, ssid, topology_json, device_count, synced
    ) VALUES (?, datetime('now'), ?, ?, ?, 0)`,
    [
      id,
      ssid,
      JSON.stringify(topology),
      topology.nodes.length,
    ]
  );
}

/**
 * Get recent network snapshots
 */
export async function getNetworkSnapshots(limit: number = 10): Promise<{
  id: string;
  timestamp: string;
  ssid: string | null;
  topology: NetworkTopology;
  deviceCount: number;
}[]> {
  const available = await isSQLiteAvailable();
  if (!available) return [];

  const db = await getDatabase();
  const rows = await db.getAllAsync<{
    id: string;
    timestamp: string;
    ssid: string | null;
    topology_json: string;
    device_count: number;
  }>(
    'SELECT * FROM network_snapshots ORDER BY timestamp DESC LIMIT ?',
    [limit]
  );

  return rows.map((row: { id: string; timestamp: string; ssid: string | null; topology_json: string; device_count: number }) => ({
    id: row.id,
    timestamp: row.timestamp,
    ssid: row.ssid,
    topology: JSON.parse(row.topology_json) as NetworkTopology,
    deviceCount: row.device_count,
  }));
}

// ============================================================================
// Sync Queue
// ============================================================================

/**
 * Add an item to the sync queue
 */
export async function addToSyncQueue(
  operation: 'insert' | 'update' | 'delete',
  tableName: string,
  recordId: string,
  data?: unknown
): Promise<void> {
  const available = await isSQLiteAvailable();
  if (!available) return;

  const db = await getDatabase();

  await db.runAsync(
    `INSERT INTO sync_queue (operation, table_name, record_id, data_json)
     VALUES (?, ?, ?, ?)`,
    [operation, tableName, recordId, data ? JSON.stringify(data) : null]
  );
}

/**
 * Get pending sync items
 */
export async function getPendingSyncItems(maxAttempts: number = 5): Promise<{
  id: number;
  operation: string;
  tableName: string;
  recordId: string;
  data: unknown;
  attempts: number;
}[]> {
  const available = await isSQLiteAvailable();
  if (!available) return [];

  const db = await getDatabase();
  const rows = await db.getAllAsync<{
    id: number;
    operation: string;
    table_name: string;
    record_id: string;
    data_json: string | null;
    attempts: number;
  }>(
    'SELECT * FROM sync_queue WHERE attempts < ? ORDER BY created_at ASC',
    [maxAttempts]
  );

  return rows.map((row: { id: number; operation: string; table_name: string; record_id: string; data_json: string | null; attempts: number }) => ({
    id: row.id,
    operation: row.operation,
    tableName: row.table_name,
    recordId: row.record_id,
    data: row.data_json ? JSON.parse(row.data_json) : null,
    attempts: row.attempts,
  }));
}

/**
 * Update sync queue item after attempt
 */
export async function updateSyncQueueItem(
  id: number,
  success: boolean,
  errorMessage?: string
): Promise<void> {
  const available = await isSQLiteAvailable();
  if (!available) return;

  const db = await getDatabase();

  if (success) {
    await db.runAsync('DELETE FROM sync_queue WHERE id = ?', [id]);
  } else {
    await db.runAsync(
      `UPDATE sync_queue
       SET attempts = attempts + 1, last_attempt = datetime('now'), error_message = ?
       WHERE id = ?`,
      [errorMessage || null, id]
    );
  }
}

// ============================================================================
// App Settings
// ============================================================================

/**
 * Get an app setting
 */
export async function getSetting(key: string): Promise<string | null> {
  const available = await isSQLiteAvailable();
  if (!available) return null;

  const db = await getDatabase();
  const row = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM app_settings WHERE key = ?',
    [key]
  );
  return row?.value ?? null;
}

/**
 * Set an app setting
 */
export async function setSetting(key: string, value: string): Promise<void> {
  const available = await isSQLiteAvailable();
  if (!available) return;

  const db = await getDatabase();
  await db.runAsync(
    `INSERT OR REPLACE INTO app_settings (key, value, updated_at)
     VALUES (?, ?, datetime('now'))`,
    [key, value]
  );
}

// ============================================================================
// Helper Types and Functions
// ============================================================================

interface LocalTestResultRow {
  id: string;
  timestamp: string;
  synced: number;
  user_id: string | null;
  connection_type: string;
  ssid: string | null;
  carrier: string | null;
  location_latitude: number | null;
  location_longitude: number | null;
  metrics_json: string;
  quality_score: number;
  issues_json: string;
  recommendations_json: string | null;
  confidence_scores_json: string | null;
  enhanced_issues_json: string | null;
  enhanced_recommendations_json: string | null;
}

interface TrendCacheRow {
  period: string;
  avg_score: number;
  test_count: number;
  common_issues_json: string | null;
  time_of_day_json: string | null;
  created_at: string;
  expires_at: string | null;
}

interface DiscoveredDeviceRow {
  ip_address: string;
  hostname: string | null;
  mac_address: string | null;
  manufacturer: string | null;
  open_ports_json: string;
  response_time: number;
  device_type: string | null;
  last_seen: string;
}

function rowToTestResult(row: LocalTestResultRow): TestResult {
  return {
    id: row.id,
    userId: row.user_id || '',
    timestamp: row.timestamp,
    connectionType: row.connection_type as TestResult['connectionType'],
    ssid: row.ssid,
    carrier: row.carrier,
    location:
      row.location_latitude !== null && row.location_longitude !== null
        ? { latitude: row.location_latitude, longitude: row.location_longitude }
        : null,
    metrics: JSON.parse(row.metrics_json) as NetworkMetrics,
    qualityScore: row.quality_score,
    issuesDetected: JSON.parse(row.issues_json) as DetectedIssue[],
    recommendations: row.recommendations_json
      ? (JSON.parse(row.recommendations_json) as Recommendation[])
      : [],
  };
}

function rowToDiscoveredDevice(row: DiscoveredDeviceRow): DiscoveredDevice {
  return {
    ipAddress: row.ip_address,
    hostname: row.hostname || undefined,
    macAddress: row.mac_address || undefined,
    manufacturer: row.manufacturer || undefined,
    openPorts: JSON.parse(row.open_ports_json) as number[],
    responseTime: row.response_time,
    deviceType: row.device_type as DiscoveredDevice['deviceType'],
    lastSeen: row.last_seen,
  };
}
