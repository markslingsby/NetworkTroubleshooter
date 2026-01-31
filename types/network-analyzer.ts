// Network Analyzer Extended Types

// Issue categories for better classification
export type IssueCategory =
  | 'isp'
  | 'router'
  | 'wifi'
  | 'extender'
  | 'dns'
  | 'device'
  | 'congestion'
  | 'external';

// Enhanced severity levels
export type Severity = 'critical' | 'high' | 'medium' | 'low';

// Difficulty ratings for recommendations
export type DifficultyRating = 'easy' | 'medium' | 'advanced';

// Confidence score metadata
export interface ConfidenceScore {
  value: number; // 0-100
  factors: ConfidenceFactor[];
}

export interface ConfidenceFactor {
  name: string;
  weight: number;
  contribution: number;
  description: string;
}

// Enhanced detected issue with confidence and category
export interface EnhancedDetectedIssue {
  type: string;
  category: IssueCategory;
  severity: Severity;
  confidence: ConfidenceScore;
  title: string;
  description: string;
  technicalDetails?: string;
  affectedMetrics: string[];
  possibleCauses: string[];
}

// Enhanced recommendation with difficulty
export interface EnhancedRecommendation {
  id: string;
  priority: number;
  title: string;
  description: string;
  steps: string[];
  category: IssueCategory;
  difficulty: DifficultyRating;
  estimatedImpact: 'high' | 'medium' | 'low';
  requiresEquipment: boolean;
  relatedIssues: string[];
}

// Enhanced metrics with additional metadata
export interface EnhancedNetworkMetrics {
  // Core metrics
  latencyGateway: number | null;
  latencyDns: number | null;
  latencyInternet: number | null;
  packetLoss: number | null;
  jitter: number | null;
  downloadSpeed: number | null;
  uploadSpeed: number | null;
  dnsTime: number | null;
  signalStrength: number | null;

  // Enhanced metrics
  bufferbloatScore?: BufferbloatResult;
  latencySamples?: LatencySamples;
  consistency?: MetricConsistency;
}

export interface BufferbloatResult {
  idleLatency: number;
  loadedLatency: number;
  increase: number;
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
}

export interface LatencySamples {
  samples: number[];
  min: number;
  max: number;
  median: number;
  standardDeviation: number;
}

export interface MetricConsistency {
  isConsistent: boolean;
  varianceScore: number; // 0-100, higher is more consistent
  outlierCount: number;
}

// Test result confidence scores
export interface TestConfidenceScores {
  overall: number;
  latency: number;
  speed: number;
  stability: number;
  dns: number;
}

// Enhanced test result
export interface EnhancedTestResult {
  id: string;
  userId: string;
  timestamp: string;
  location: {
    latitude: number;
    longitude: number;
  } | null;
  connectionType: 'wifi' | 'cellular' | 'none' | 'unknown';
  ssid: string | null;
  carrier: string | null;
  metrics: EnhancedNetworkMetrics;
  qualityScore: number;
  confidenceScores: TestConfidenceScores;
  issuesDetected: EnhancedDetectedIssue[];
  recommendations: EnhancedRecommendation[];
}

// Trend data types
export interface TrendData {
  period: string;
  startDate: string;
  endDate: string;
  averageScore: number;
  testCount: number;
  scoreChange: number;
  direction: 'improving' | 'stable' | 'degrading';
  commonIssues: IssueFrequency[];
  peakHours: number[];
  worstHours: number[];
}

export interface IssueFrequency {
  type: string;
  category: IssueCategory;
  count: number;
  percentage: number;
}

export interface TimeOfDayPattern {
  hour: number;
  averageScore: number;
  testCount: number;
  averageLatency: number | null;
  averageDownload: number | null;
}

// Network topology types
export interface NetworkNode {
  id: string;
  type: 'internet' | 'router' | 'extender' | 'device' | 'this_device';
  name: string;
  ipAddress?: string;
  macAddress?: string;
  manufacturer?: string;
  lastSeen?: string;
  isOnline: boolean;
  position?: { x: number; y: number };
}

export interface NetworkConnection {
  from: string;
  to: string;
  quality: 'excellent' | 'good' | 'fair' | 'poor' | 'unknown';
  latency?: number;
  signalStrength?: number;
}

export interface NetworkTopology {
  nodes: NetworkNode[];
  connections: NetworkConnection[];
  lastUpdated: string;
}

// Device discovery types
export interface DiscoveredDevice {
  ipAddress: string;
  hostname?: string;
  macAddress?: string;
  manufacturer?: string;
  openPorts: number[];
  responseTime: number;
  lastSeen: string;
  deviceType?: 'router' | 'computer' | 'phone' | 'iot' | 'unknown';
}

// Export data formats
export interface ExportData {
  format: 'csv' | 'json';
  dateRange: {
    start: string;
    end: string;
  };
  tests: EnhancedTestResult[];
  trends?: TrendData;
  summary: ExportSummary;
}

export interface ExportSummary {
  totalTests: number;
  averageScore: number;
  mostCommonIssue: string | null;
  overallTrend: 'improving' | 'stable' | 'degrading';
  recommendations: string[];
}

// Local storage types
export interface LocalTestResult {
  id: string;
  timestamp: string;
  synced: boolean;
  metricsJson: string;
  qualityScore: number;
  issuesJson: string;
  confidenceScoresJson?: string;
}

export interface TrendCache {
  period: string;
  avgScore: number;
  testCount: number;
  createdAt: string;
}

// Offline state
export interface OfflineState {
  isOffline: boolean;
  pendingSyncCount: number;
  lastSyncTime: string | null;
  syncInProgress: boolean;
}
