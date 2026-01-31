import { supabase } from '@/lib/supabase';
import type {
  TestResult,
  DbTestResult,
  UserProfile,
  DbProfile,
  OutageReportInput,
  DbOutageReport,
} from '@/types';

// Convert app TestResult to database format
function toDbTestResult(result: TestResult, userId: string): Omit<DbTestResult, 'id'> {
  const locationString = result.location
    ? `POINT(${result.location.longitude} ${result.location.latitude})`
    : null;

  return {
    user_id: userId,
    timestamp: result.timestamp,
    location: locationString,
    connection_type: result.connectionType,
    ssid: result.ssid,
    carrier: result.carrier,
    latency_gateway: result.metrics.latencyGateway,
    latency_dns: result.metrics.latencyDns,
    latency_internet: result.metrics.latencyInternet,
    packet_loss: result.metrics.packetLoss,
    jitter: result.metrics.jitter,
    download_speed: result.metrics.downloadSpeed,
    upload_speed: result.metrics.uploadSpeed,
    dns_time: result.metrics.dnsTime,
    signal_strength: result.metrics.signalStrength,
    quality_score: result.qualityScore,
    issues_detected: result.issuesDetected,
    recommendations: result.recommendations,
  };
}

// Convert database format to app TestResult
function fromDbTestResult(db: DbTestResult): TestResult {
  // Parse PostGIS point string: "POINT(lng lat)" or null
  let location: { latitude: number; longitude: number } | null = null;
  if (db.location) {
    const match = db.location.match(/POINT\(([-\d.]+) ([-\d.]+)\)/);
    if (match) {
      location = {
        longitude: parseFloat(match[1]),
        latitude: parseFloat(match[2]),
      };
    }
  }

  return {
    id: db.id,
    userId: db.user_id,
    timestamp: db.timestamp,
    location,
    connectionType: db.connection_type,
    ssid: db.ssid,
    carrier: db.carrier,
    metrics: {
      latencyGateway: db.latency_gateway,
      latencyDns: db.latency_dns,
      latencyInternet: db.latency_internet,
      packetLoss: db.packet_loss,
      jitter: db.jitter,
      downloadSpeed: db.download_speed,
      uploadSpeed: db.upload_speed,
      dnsTime: db.dns_time,
      signalStrength: db.signal_strength,
    },
    qualityScore: db.quality_score,
    issuesDetected: db.issues_detected || [],
    recommendations: db.recommendations || [],
  };
}

// Save test result to database
export async function saveTestResult(result: TestResult): Promise<TestResult | null> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    throw new Error('User not authenticated');
  }

  const dbResult = toDbTestResult(result, user.id);

  // Use raw SQL for PostGIS point insertion
  const { data, error } = await supabase
    .from('test_results')
    .insert({
      ...dbResult,
      // PostGIS requires using ST_GeogFromText for geography type
      location: dbResult.location
        ? supabase.rpc('st_geogfromtext', { text: dbResult.location })
        : null,
    } as unknown as DbTestResult)
    .select()
    .single();

  if (error) {
    // Fallback: try without location if PostGIS function fails
    const { data: fallbackData, error: fallbackError } = await supabase
      .from('test_results')
      .insert({
        ...dbResult,
        location: null,
      } as unknown as DbTestResult)
      .select()
      .single();

    if (fallbackError) {
      console.error('Error saving test result:', fallbackError);
      return null;
    }
    return fromDbTestResult(fallbackData);
  }

  return fromDbTestResult(data);
}

// Get user's test history
export async function getTestHistory(limit: number = 50): Promise<TestResult[]> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    throw new Error('User not authenticated');
  }

  const { data, error } = await supabase
    .from('test_results')
    .select('*')
    .eq('user_id', user.id)
    .order('timestamp', { ascending: false })
    .limit(limit);

  if (error) {
    console.error('Error fetching test history:', error);
    return [];
  }

  return (data || []).map(fromDbTestResult);
}

// Get single test result by ID
export async function getTestResultById(id: string): Promise<TestResult | null> {
  const { data, error } = await supabase
    .from('test_results')
    .select('*')
    .eq('id', id)
    .single();

  if (error) {
    console.error('Error fetching test result:', error);
    return null;
  }

  return fromDbTestResult(data);
}

// Delete test result
export async function deleteTestResult(id: string): Promise<boolean> {
  const { error } = await supabase
    .from('test_results')
    .delete()
    .eq('id', id);

  if (error) {
    console.error('Error deleting test result:', error);
    return false;
  }

  return true;
}

// Get user profile
export async function getUserProfile(): Promise<UserProfile | null> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return null;
  }

  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single();

  if (error) {
    console.error('Error fetching profile:', error);
    return null;
  }

  return {
    id: data.id,
    email: data.email,
    displayName: data.display_name,
    createdAt: data.created_at,
  };
}

// Update user profile
export async function updateUserProfile(
  updates: Partial<Pick<UserProfile, 'displayName'>>
): Promise<UserProfile | null> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    throw new Error('User not authenticated');
  }

  const { data, error } = await supabase
    .from('profiles')
    .update({
      display_name: updates.displayName,
      updated_at: new Date().toISOString(),
    })
    .eq('id', user.id)
    .select()
    .single();

  if (error) {
    console.error('Error updating profile:', error);
    return null;
  }

  return {
    id: data.id,
    email: data.email,
    displayName: data.display_name,
    createdAt: data.created_at,
  };
}

// Submit outage report (typically via cellular when WiFi is down)
export async function submitOutageReport(
  report: OutageReportInput,
  reportedVia: 'cellular' | 'wifi' = 'cellular'
): Promise<boolean> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    throw new Error('User not authenticated');
  }

  const locationString = report.location
    ? `POINT(${report.location.longitude} ${report.location.latitude})`
    : null;

  const { error } = await supabase
    .from('outage_reports')
    .insert({
      user_id: user.id,
      isp_name: report.ispName || null,
      ssid: report.ssid || null,
      issue_type: report.issueType,
      reported_via: reportedVia,
      location: null, // Skip PostGIS for simplicity in outage reports
    });

  if (error) {
    console.error('Error submitting outage report:', error);
    return false;
  }

  return true;
}

// Get nearby outages
export async function getNearbyOutages(
  latitude: number,
  longitude: number,
  radiusMeters: number = 5000,
  hoursBack: number = 24
): Promise<Array<{ id: string; timestamp: string; ispName: string | null; issueType: string; distanceMeters: number }>> {
  const { data, error } = await supabase.rpc('get_nearby_outages', {
    user_lat: latitude,
    user_lng: longitude,
    radius_meters: radiusMeters,
    hours_back: hoursBack,
  });

  if (error) {
    console.error('Error fetching nearby outages:', error);
    return [];
  }

  return (data || []).map((row: {
    id: string;
    timestamp: string;
    isp_name: string | null;
    issue_type: string;
    distance_meters: number;
  }) => ({
    id: row.id,
    timestamp: row.timestamp,
    ispName: row.isp_name,
    issueType: row.issue_type,
    distanceMeters: row.distance_meters,
  }));
}

// Get area statistics
export async function getAreaStats(
  latitude: number,
  longitude: number,
  radiusMeters: number = 5000,
  daysBack: number = 7
): Promise<{ avgQualityScore: number; totalTests: number; commonIssues: string[] } | null> {
  const { data, error } = await supabase.rpc('get_area_stats', {
    user_lat: latitude,
    user_lng: longitude,
    radius_meters: radiusMeters,
    days_back: daysBack,
  });

  if (error) {
    console.error('Error fetching area stats:', error);
    return null;
  }

  if (!data || data.length === 0) {
    return null;
  }

  const row = data[0];
  return {
    avgQualityScore: row.avg_quality_score || 0,
    totalTests: row.total_tests || 0,
    commonIssues: row.common_issues || [],
  };
}
