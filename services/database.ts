const DB_NAME = 'network_troubleshooter.db';

let db: any = null;
let SQLite: any = null;
let sqliteChecked = false;
let sqliteAvailable = false;

// Lazy load SQLite to avoid crashes in Expo Go
async function loadSQLite(): Promise<boolean> {
  // Already checked - return cached result
  if (sqliteChecked) {
    return sqliteAvailable;
  }

  sqliteChecked = true;

  try {
    const module = await import('expo-sqlite');
    // Verify the module actually has the function we need
    // In Expo Go, the import succeeds but functions are undefined
    if (typeof module.openDatabaseAsync !== 'function') {
      console.log('expo-sqlite: native module unavailable (requires development build)');
      sqliteAvailable = false;
      return false;
    }
    SQLite = module;
    sqliteAvailable = true;
    console.log('expo-sqlite: native module loaded successfully');
    return true;
  } catch (error) {
    console.log('expo-sqlite: import failed (requires development build)');
    sqliteAvailable = false;
    return false;
  }
}

/**
 * Check if SQLite is available
 */
export async function isSQLiteAvailable(): Promise<boolean> {
  return loadSQLite();
}

/**
 * Get or initialize the database connection
 */
export async function getDatabase(): Promise<any> {
  const available = await loadSQLite();
  if (!available) {
    throw new Error('SQLite is not available. This feature requires a development build.');
  }

  if (db) {
    return db;
  }

  db = await SQLite.openDatabaseAsync(DB_NAME);
  await runMigrations(db);
  return db;
}

/**
 * Run database migrations
 */
async function runMigrations(database: SQLite.SQLiteDatabase): Promise<void> {
  // Create migrations table if it doesn't exist
  await database.execAsync(`
    CREATE TABLE IF NOT EXISTS migrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      applied_at TEXT NOT NULL
    );
  `);

  // Get applied migrations
  const applied = await database.getAllAsync<{ name: string }>(
    'SELECT name FROM migrations'
  );
  const appliedNames = new Set(applied.map((m: { name: string }) => m.name));

  // Run pending migrations
  for (const migration of MIGRATIONS) {
    if (!appliedNames.has(migration.name)) {
      console.log(`Running migration: ${migration.name}`);
      await database.execAsync(migration.sql);
      await database.runAsync(
        'INSERT INTO migrations (name, applied_at) VALUES (?, ?)',
        [migration.name, new Date().toISOString()]
      );
    }
  }
}

/**
 * Migration definitions
 */
const MIGRATIONS = [
  {
    name: '001_initial_schema',
    sql: `
      -- Local test results storage
      CREATE TABLE IF NOT EXISTS local_test_results (
        id TEXT PRIMARY KEY,
        timestamp TEXT NOT NULL,
        synced INTEGER DEFAULT 0,
        user_id TEXT,
        connection_type TEXT,
        ssid TEXT,
        carrier TEXT,
        location_latitude REAL,
        location_longitude REAL,
        metrics_json TEXT NOT NULL,
        quality_score INTEGER NOT NULL,
        issues_json TEXT NOT NULL,
        recommendations_json TEXT,
        confidence_scores_json TEXT,
        enhanced_issues_json TEXT,
        enhanced_recommendations_json TEXT,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now'))
      );

      -- Index for faster sync queries
      CREATE INDEX IF NOT EXISTS idx_local_test_results_synced
        ON local_test_results(synced);

      -- Index for timestamp queries
      CREATE INDEX IF NOT EXISTS idx_local_test_results_timestamp
        ON local_test_results(timestamp DESC);

      -- Trend cache for pre-computed analytics
      CREATE TABLE IF NOT EXISTS trend_cache (
        period TEXT PRIMARY KEY,
        avg_score REAL NOT NULL,
        test_count INTEGER NOT NULL,
        common_issues_json TEXT,
        time_of_day_json TEXT,
        created_at TEXT DEFAULT (datetime('now')),
        expires_at TEXT
      );

      -- Network snapshots for topology
      CREATE TABLE IF NOT EXISTS network_snapshots (
        id TEXT PRIMARY KEY,
        timestamp TEXT NOT NULL,
        ssid TEXT,
        topology_json TEXT NOT NULL,
        device_count INTEGER DEFAULT 0,
        synced INTEGER DEFAULT 0,
        created_at TEXT DEFAULT (datetime('now'))
      );

      -- Discovered devices cache
      CREATE TABLE IF NOT EXISTS discovered_devices (
        ip_address TEXT PRIMARY KEY,
        hostname TEXT,
        mac_address TEXT,
        manufacturer TEXT,
        open_ports_json TEXT,
        response_time REAL,
        device_type TEXT,
        last_seen TEXT NOT NULL,
        created_at TEXT DEFAULT (datetime('now'))
      );

      -- App settings/preferences
      CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT DEFAULT (datetime('now'))
      );
    `,
  },
  {
    name: '002_add_sync_metadata',
    sql: `
      -- Sync queue for tracking pending operations
      CREATE TABLE IF NOT EXISTS sync_queue (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        operation TEXT NOT NULL,
        table_name TEXT NOT NULL,
        record_id TEXT NOT NULL,
        data_json TEXT,
        attempts INTEGER DEFAULT 0,
        last_attempt TEXT,
        error_message TEXT,
        created_at TEXT DEFAULT (datetime('now'))
      );

      -- Index for processing sync queue
      CREATE INDEX IF NOT EXISTS idx_sync_queue_attempts
        ON sync_queue(attempts, created_at);
    `,
  },
];

/**
 * Close the database connection
 */
export async function closeDatabase(): Promise<void> {
  if (db) {
    await db.closeAsync();
    db = null;
  }
}

/**
 * Clear all data from the database (for testing/reset)
 */
export async function clearDatabase(): Promise<void> {
  const available = await isSQLiteAvailable();
  if (!available) return;

  const database = await getDatabase();
  await database.execAsync(`
    DELETE FROM local_test_results;
    DELETE FROM trend_cache;
    DELETE FROM network_snapshots;
    DELETE FROM discovered_devices;
    DELETE FROM sync_queue;
  `);
}

/**
 * Get database statistics
 */
export async function getDatabaseStats(): Promise<{
  testResultCount: number;
  pendingSyncCount: number;
  trendCacheCount: number;
  deviceCount: number;
}> {
  const available = await isSQLiteAvailable();
  if (!available) {
    return { testResultCount: 0, pendingSyncCount: 0, trendCacheCount: 0, deviceCount: 0 };
  }

  const database = await getDatabase();

  const testResultCount = await database.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) as count FROM local_test_results'
  );

  const pendingSyncCount = await database.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) as count FROM local_test_results WHERE synced = 0'
  );

  const trendCacheCount = await database.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) as count FROM trend_cache'
  );

  const deviceCount = await database.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) as count FROM discovered_devices'
  );

  return {
    testResultCount: testResultCount?.count ?? 0,
    pendingSyncCount: pendingSyncCount?.count ?? 0,
    trendCacheCount: trendCacheCount?.count ?? 0,
    deviceCount: deviceCount?.count ?? 0,
  };
}
