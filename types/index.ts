// Network connection types
export type ConnectionType = 'wifi' | 'cellular' | 'none' | 'unknown';

// Re-export network analyzer types
export * from './network-analyzer';

// Test result metrics
export interface NetworkMetrics {
  latencyGateway: number | null;
  latencyDns: number | null;
  latencyInternet: number | null;
  packetLoss: number | null;
  jitter: number | null;
  downloadSpeed: number | null;
  uploadSpeed: number | null;
  dnsTime: number | null;
  signalStrength: number | null;
}

// Detected issues
export interface DetectedIssue {
  type: IssueType;
  severity: 'low' | 'medium' | 'high';
  title: string;
  description: string;
}

export type IssueType =
  | 'weak_signal'
  | 'high_latency'
  | 'packet_loss'
  | 'dns_slow'
  | 'download_slow'
  | 'upload_slow'
  | 'high_jitter'
  | 'no_internet'
  | 'no_gateway'
  | 'isp_issue'
  | 'local_network_issue'
  | 'bufferbloat';

// Recommendations
export interface Recommendation {
  id: string;
  priority: number;
  title: string;
  description: string;
  steps?: string[];
  category: 'router' | 'wifi' | 'isp' | 'device' | 'general';
}

// Full test result
export interface TestResult {
  id: string;
  userId: string;
  timestamp: string;
  location: {
    latitude: number;
    longitude: number;
  } | null;
  connectionType: ConnectionType;
  ssid: string | null;
  carrier: string | null;
  metrics: NetworkMetrics;
  qualityScore: number;
  issuesDetected: DetectedIssue[];
  recommendations: Recommendation[];
}

// Database types (matching Supabase schema)
export interface DbTestResult {
  id: string;
  user_id: string;
  timestamp: string;
  location: string | null; // PostGIS point as string
  connection_type: ConnectionType;
  ssid: string | null;
  carrier: string | null;
  latency_gateway: number | null;
  latency_dns: number | null;
  latency_internet: number | null;
  packet_loss: number | null;
  jitter: number | null;
  download_speed: number | null;
  upload_speed: number | null;
  dns_time: number | null;
  signal_strength: number | null;
  quality_score: number;
  issues_detected: DetectedIssue[];
  recommendations: Recommendation[];
}

export interface DbProfile {
  id: string;
  email: string | null;
  display_name: string | null;
  created_at: string;
}

export interface DbOutageReport {
  id: string;
  user_id: string;
  timestamp: string;
  location: string | null;
  isp_name: string | null;
  ssid: string | null;
  issue_type: 'complete_outage' | 'intermittent' | 'slow';
  reported_via: 'cellular' | 'wifi';
}

// User profile
export interface UserProfile {
  id: string;
  email: string | null;
  displayName: string | null;
  createdAt: string;
}

// Quality score level
export interface QualityLevel {
  level: 'great' | 'fair' | 'poor';
  label: string;
  color: string;
  emoji: string;
}

// Test progress state
export interface TestProgress {
  stage: TestStage;
  progress: number; // 0-100
  currentTest: string;
  completed: string[];
}

export type TestStage =
  | 'idle'
  | 'checking_connection'
  | 'testing_latency'
  | 'testing_dns'
  | 'testing_speed'
  | 'analyzing'
  | 'complete'
  | 'error';

// Quick check result (on app open)
export interface QuickCheckResult {
  connectionType: ConnectionType;
  isConnected: boolean;
  signalStrength: number | null;
  ssid: string | null;
  carrier: string | null;
}

// Service reachability
export interface ServiceCheck {
  name: string;
  url: string;
  reachable: boolean;
  latency: number | null;
}

// Comparison result (WiFi vs Cellular)
export interface ConnectionComparison {
  wifiMetrics: NetworkMetrics | null;
  cellularMetrics: NetworkMetrics | null;
  recommendation: string | null;
  wifiBetter: boolean | null;
}

// Historical trend
export interface PerformanceTrend {
  period: string;
  averageScore: number;
  testCount: number;
  commonIssues: IssueType[];
}

// Outage report input
export interface OutageReportInput {
  ispName?: string;
  ssid?: string;
  issueType: 'complete_outage' | 'intermittent' | 'slow';
  location?: {
    latitude: number;
    longitude: number;
  };
}

// Auth state
export interface AuthState {
  user: UserProfile | null;
  session: {
    access_token: string;
    refresh_token: string;
  } | null;
  isLoading: boolean;
  isAuthenticated: boolean;
}

// App store state
export interface AppState {
  // Current test
  currentTest: TestResult | null;
  testProgress: TestProgress;

  // Quick check
  quickCheck: QuickCheckResult | null;

  // History
  testHistory: TestResult[];
  historyLoading: boolean;

  // Actions
  setCurrentTest: (test: TestResult | null) => void;
  setTestProgress: (progress: TestProgress) => void;
  setQuickCheck: (check: QuickCheckResult | null) => void;
  setTestHistory: (history: TestResult[]) => void;
  addTestToHistory: (test: TestResult) => void;
  setHistoryLoading: (loading: boolean) => void;
  reset: () => void;
}
