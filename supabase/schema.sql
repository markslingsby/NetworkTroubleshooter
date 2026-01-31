-- Network Troubleshooter Database Schema
-- Run this in your Supabase SQL Editor

-- Enable PostGIS for geographic queries
CREATE EXTENSION IF NOT EXISTS postgis;

-- Profiles table (extends Supabase Auth users)
CREATE TABLE IF NOT EXISTS profiles (
  id UUID REFERENCES auth.users ON DELETE CASCADE PRIMARY KEY,
  email TEXT,
  display_name TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Test Results table
CREATE TABLE IF NOT EXISTS test_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users ON DELETE CASCADE NOT NULL,
  timestamp TIMESTAMPTZ DEFAULT NOW(),
  location GEOGRAPHY(POINT, 4326),
  connection_type TEXT CHECK (connection_type IN ('wifi', 'cellular', 'none', 'unknown')),
  ssid TEXT,
  carrier TEXT,

  -- Network Metrics
  latency_gateway FLOAT,
  latency_dns FLOAT,
  latency_internet FLOAT,
  packet_loss FLOAT,
  jitter FLOAT,
  download_speed FLOAT,
  upload_speed FLOAT,
  dns_time FLOAT,
  signal_strength INTEGER,
  quality_score INTEGER CHECK (quality_score >= 0 AND quality_score <= 100),

  -- Analysis Results
  issues_detected JSONB DEFAULT '[]'::jsonb,
  recommendations JSONB DEFAULT '[]'::jsonb
);

-- Outage Reports table (for reporting WiFi issues via cellular)
CREATE TABLE IF NOT EXISTS outage_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users ON DELETE CASCADE NOT NULL,
  timestamp TIMESTAMPTZ DEFAULT NOW(),
  location GEOGRAPHY(POINT, 4326),
  isp_name TEXT,
  ssid TEXT,
  issue_type TEXT CHECK (issue_type IN ('complete_outage', 'intermittent', 'slow')),
  reported_via TEXT DEFAULT 'cellular' CHECK (reported_via IN ('cellular', 'wifi'))
);

-- Indexes for performance

-- Location-based queries using PostGIS GIST index
CREATE INDEX IF NOT EXISTS test_results_location_idx
  ON test_results USING GIST(location);

CREATE INDEX IF NOT EXISTS outage_reports_location_idx
  ON outage_reports USING GIST(location);

-- User-based queries
CREATE INDEX IF NOT EXISTS test_results_user_id_idx
  ON test_results(user_id);

CREATE INDEX IF NOT EXISTS test_results_timestamp_idx
  ON test_results(timestamp DESC);

CREATE INDEX IF NOT EXISTS outage_reports_user_id_idx
  ON outage_reports(user_id);

CREATE INDEX IF NOT EXISTS outage_reports_timestamp_idx
  ON outage_reports(timestamp DESC);

-- Row Level Security (RLS)
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE test_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE outage_reports ENABLE ROW LEVEL SECURITY;

-- Profiles policies
CREATE POLICY "Users can view own profile"
  ON profiles FOR SELECT
  USING (auth.uid() = id);

CREATE POLICY "Users can update own profile"
  ON profiles FOR UPDATE
  USING (auth.uid() = id);

CREATE POLICY "Users can insert own profile"
  ON profiles FOR INSERT
  WITH CHECK (auth.uid() = id);

-- Test Results policies
CREATE POLICY "Users can view own results"
  ON test_results FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own results"
  ON test_results FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own results"
  ON test_results FOR DELETE
  USING (auth.uid() = user_id);

-- Outage Reports policies
CREATE POLICY "Users can view own outage reports"
  ON outage_reports FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert outage reports"
  ON outage_reports FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Function to automatically create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, display_name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1))
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger to call the function on new user signup
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Function to get nearby outages (within radius in meters)
CREATE OR REPLACE FUNCTION get_nearby_outages(
  user_lat FLOAT,
  user_lng FLOAT,
  radius_meters INTEGER DEFAULT 5000,
  hours_back INTEGER DEFAULT 24
)
RETURNS TABLE (
  id UUID,
  timestamp TIMESTAMPTZ,
  isp_name TEXT,
  issue_type TEXT,
  distance_meters FLOAT
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    o.id,
    o.timestamp,
    o.isp_name,
    o.issue_type,
    ST_Distance(
      o.location::geography,
      ST_SetSRID(ST_MakePoint(user_lng, user_lat), 4326)::geography
    ) as distance_meters
  FROM outage_reports o
  WHERE
    o.timestamp > NOW() - (hours_back || ' hours')::interval
    AND ST_DWithin(
      o.location::geography,
      ST_SetSRID(ST_MakePoint(user_lng, user_lat), 4326)::geography,
      radius_meters
    )
  ORDER BY o.timestamp DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get area statistics
CREATE OR REPLACE FUNCTION get_area_stats(
  user_lat FLOAT,
  user_lng FLOAT,
  radius_meters INTEGER DEFAULT 5000,
  days_back INTEGER DEFAULT 7
)
RETURNS TABLE (
  avg_quality_score FLOAT,
  total_tests INTEGER,
  common_issues JSONB
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    AVG(t.quality_score)::FLOAT as avg_quality_score,
    COUNT(*)::INTEGER as total_tests,
    (
      SELECT jsonb_agg(issue_type)
      FROM (
        SELECT jsonb_array_elements(t2.issues_detected)->>'type' as issue_type
        FROM test_results t2
        WHERE
          t2.timestamp > NOW() - (days_back || ' days')::interval
          AND ST_DWithin(
            t2.location::geography,
            ST_SetSRID(ST_MakePoint(user_lng, user_lat), 4326)::geography,
            radius_meters
          )
        GROUP BY issue_type
        ORDER BY COUNT(*) DESC
        LIMIT 5
      ) top_issues
    ) as common_issues
  FROM test_results t
  WHERE
    t.timestamp > NOW() - (days_back || ' days')::interval
    AND ST_DWithin(
      t.location::geography,
      ST_SetSRID(ST_MakePoint(user_lng, user_lat), 4326)::geography,
      radius_meters
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
