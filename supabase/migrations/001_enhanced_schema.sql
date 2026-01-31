-- ============================================================================
-- Enhanced Network Analyzer Schema Migration
-- Run this SQL in your Supabase SQL Editor
-- ============================================================================

-- 1. Add enhanced columns to test_results table
-- ============================================================================
ALTER TABLE test_results
ADD COLUMN IF NOT EXISTS enhanced_metrics JSONB,
ADD COLUMN IF NOT EXISTS confidence_scores JSONB,
ADD COLUMN IF NOT EXISTS issue_categories JSONB;

-- Comment on new columns
COMMENT ON COLUMN test_results.enhanced_metrics IS 'Enhanced metrics including bufferbloat, latency samples, and consistency data';
COMMENT ON COLUMN test_results.confidence_scores IS 'Confidence scores for each metric category (overall, latency, speed, stability, dns)';
COMMENT ON COLUMN test_results.issue_categories IS 'Categorized issues with severity and confidence scores';

-- 2. Create network_snapshots table for topology data
-- ============================================================================
CREATE TABLE IF NOT EXISTS network_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  timestamp TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  ssid TEXT,
  topology_json JSONB NOT NULL,
  device_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS on network_snapshots
ALTER TABLE network_snapshots ENABLE ROW LEVEL SECURITY;

-- RLS policies for network_snapshots (drop if exists, then create)
DROP POLICY IF EXISTS "Users can read own network snapshots" ON network_snapshots;
CREATE POLICY "Users can read own network snapshots"
  ON network_snapshots FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own network snapshots" ON network_snapshots;
CREATE POLICY "Users can insert own network snapshots"
  ON network_snapshots FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own network snapshots" ON network_snapshots;
CREATE POLICY "Users can update own network snapshots"
  ON network_snapshots FOR UPDATE
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own network snapshots" ON network_snapshots;
CREATE POLICY "Users can delete own network snapshots"
  ON network_snapshots FOR DELETE
  USING (auth.uid() = user_id);

-- Index for faster queries
CREATE INDEX IF NOT EXISTS idx_network_snapshots_user_timestamp
  ON network_snapshots(user_id, timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_network_snapshots_ssid
  ON network_snapshots(ssid);

-- 3. Create trend_summaries table for pre-computed analytics
-- ============================================================================
CREATE TABLE IF NOT EXISTS trend_summaries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  period TEXT NOT NULL, -- '7d', '30d', '90d'
  start_date TIMESTAMPTZ NOT NULL,
  end_date TIMESTAMPTZ NOT NULL,
  average_score REAL NOT NULL,
  test_count INTEGER NOT NULL,
  score_change REAL DEFAULT 0,
  direction TEXT CHECK (direction IN ('improving', 'stable', 'degrading')),
  common_issues JSONB,
  time_of_day_patterns JSONB,
  peak_hours INTEGER[],
  worst_hours INTEGER[],
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, period)
);

-- Enable RLS on trend_summaries
ALTER TABLE trend_summaries ENABLE ROW LEVEL SECURITY;

-- RLS policies for trend_summaries
DROP POLICY IF EXISTS "Users can read own trend summaries" ON trend_summaries;
CREATE POLICY "Users can read own trend summaries"
  ON trend_summaries FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own trend summaries" ON trend_summaries;
CREATE POLICY "Users can insert own trend summaries"
  ON trend_summaries FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own trend summaries" ON trend_summaries;
CREATE POLICY "Users can update own trend summaries"
  ON trend_summaries FOR UPDATE
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own trend summaries" ON trend_summaries;
CREATE POLICY "Users can delete own trend summaries"
  ON trend_summaries FOR DELETE
  USING (auth.uid() = user_id);

-- Index for trend_summaries
CREATE INDEX IF NOT EXISTS idx_trend_summaries_user_period
  ON trend_summaries(user_id, period);

-- 4. Create discovered_devices table (cloud backup)
-- ============================================================================
CREATE TABLE IF NOT EXISTS discovered_devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  ip_address TEXT NOT NULL,
  hostname TEXT,
  mac_address TEXT,
  manufacturer TEXT,
  device_type TEXT CHECK (device_type IN ('router', 'computer', 'phone', 'iot', 'unknown')),
  open_ports INTEGER[],
  response_time REAL,
  network_ssid TEXT,
  first_seen TIMESTAMPTZ DEFAULT NOW(),
  last_seen TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, ip_address, network_ssid)
);

-- Enable RLS on discovered_devices
ALTER TABLE discovered_devices ENABLE ROW LEVEL SECURITY;

-- RLS policies for discovered_devices
DROP POLICY IF EXISTS "Users can read own discovered devices" ON discovered_devices;
CREATE POLICY "Users can read own discovered devices"
  ON discovered_devices FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own discovered devices" ON discovered_devices;
CREATE POLICY "Users can insert own discovered devices"
  ON discovered_devices FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own discovered devices" ON discovered_devices;
CREATE POLICY "Users can update own discovered devices"
  ON discovered_devices FOR UPDATE
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own discovered devices" ON discovered_devices;
CREATE POLICY "Users can delete own discovered devices"
  ON discovered_devices FOR DELETE
  USING (auth.uid() = user_id);

-- Indexes for discovered_devices
CREATE INDEX IF NOT EXISTS idx_discovered_devices_user
  ON discovered_devices(user_id);

CREATE INDEX IF NOT EXISTS idx_discovered_devices_last_seen
  ON discovered_devices(last_seen DESC);

-- 5. Add functions for trend calculation
-- ============================================================================
CREATE OR REPLACE FUNCTION calculate_user_trend(
  p_user_id UUID,
  p_days INTEGER DEFAULT 30
)
RETURNS TABLE (
  avg_score REAL,
  test_count BIGINT,
  score_change REAL,
  direction TEXT
) AS $$
DECLARE
  v_start_date TIMESTAMPTZ;
  v_mid_date TIMESTAMPTZ;
  v_recent_avg REAL;
  v_older_avg REAL;
BEGIN
  v_start_date := NOW() - (p_days || ' days')::INTERVAL;
  v_mid_date := NOW() - (p_days / 2 || ' days')::INTERVAL;

  -- Calculate overall average and count
  SELECT
    AVG(quality_score),
    COUNT(*)
  INTO avg_score, test_count
  FROM test_results
  WHERE user_id = p_user_id
    AND timestamp >= v_start_date;

  -- Calculate recent average (second half of period)
  SELECT AVG(quality_score) INTO v_recent_avg
  FROM test_results
  WHERE user_id = p_user_id
    AND timestamp >= v_mid_date;

  -- Calculate older average (first half of period)
  SELECT AVG(quality_score) INTO v_older_avg
  FROM test_results
  WHERE user_id = p_user_id
    AND timestamp >= v_start_date
    AND timestamp < v_mid_date;

  -- Calculate change
  IF v_older_avg IS NOT NULL AND v_recent_avg IS NOT NULL THEN
    score_change := v_recent_avg - v_older_avg;
    IF score_change >= 5 THEN
      direction := 'improving';
    ELSIF score_change <= -5 THEN
      direction := 'degrading';
    ELSE
      direction := 'stable';
    END IF;
  ELSE
    score_change := 0;
    direction := 'stable';
  END IF;

  RETURN NEXT;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 6. Add function to get time-of-day patterns
-- ============================================================================
CREATE OR REPLACE FUNCTION get_time_of_day_patterns(
  p_user_id UUID,
  p_days INTEGER DEFAULT 30
)
RETURNS TABLE (
  hour INTEGER,
  avg_score REAL,
  test_count BIGINT,
  avg_latency REAL,
  avg_download REAL
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    EXTRACT(HOUR FROM timestamp)::INTEGER as hour,
    AVG(quality_score)::REAL as avg_score,
    COUNT(*) as test_count,
    AVG(latency_internet)::REAL as avg_latency,
    AVG(download_speed)::REAL as avg_download
  FROM test_results
  WHERE user_id = p_user_id
    AND timestamp >= NOW() - (p_days || ' days')::INTERVAL
  GROUP BY EXTRACT(HOUR FROM timestamp)
  ORDER BY hour;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 7. Add updated_at trigger for all tables
-- ============================================================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply trigger to network_snapshots
DROP TRIGGER IF EXISTS update_network_snapshots_updated_at ON network_snapshots;
CREATE TRIGGER update_network_snapshots_updated_at
  BEFORE UPDATE ON network_snapshots
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Apply trigger to trend_summaries
DROP TRIGGER IF EXISTS update_trend_summaries_updated_at ON trend_summaries;
CREATE TRIGGER update_trend_summaries_updated_at
  BEFORE UPDATE ON trend_summaries
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- Migration complete!
-- ============================================================================
