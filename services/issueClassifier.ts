import type { NetworkMetrics, ConnectionType, IssueType } from '@/types';
import type {
  EnhancedDetectedIssue,
  EnhancedRecommendation,
  IssueCategory,
  Severity,
  ConfidenceScore,
  ConfidenceFactor,
  DifficultyRating,
  TestConfidenceScores,
} from '@/types/network-analyzer';

// Classification thresholds
const THRESHOLDS = {
  latency: {
    excellent: 20,
    good: 50,
    fair: 100,
    poor: 200,
    critical: 500,
  },
  packetLoss: {
    excellent: 0,
    good: 1,
    fair: 3,
    poor: 5,
    critical: 10,
  },
  jitter: {
    excellent: 5,
    good: 15,
    fair: 30,
    poor: 50,
    critical: 100,
  },
  downloadSpeed: {
    excellent: 100,
    good: 50,
    fair: 25,
    poor: 10,
    critical: 1,
  },
  uploadSpeed: {
    excellent: 50,
    good: 25,
    fair: 10,
    poor: 5,
    critical: 1,
  },
  dnsTime: {
    excellent: 50,
    good: 100,
    fair: 200,
    poor: 500,
    critical: 1000,
  },
  signalStrength: {
    excellent: -50,
    good: -60,
    fair: -70,
    poor: -80,
    critical: -90,
  },
};

// Issue type to category mapping
const ISSUE_CATEGORIES: Record<string, IssueCategory> = {
  no_internet: 'isp',
  isp_issue: 'isp',
  high_latency: 'congestion',
  packet_loss: 'router',
  high_jitter: 'router',
  download_slow: 'isp',
  upload_slow: 'isp',
  dns_slow: 'dns',
  weak_signal: 'wifi',
  local_network_issue: 'router',
  bufferbloat: 'router',
  no_gateway: 'router',
  congestion: 'congestion',
  wifi_interference: 'wifi',
  extender_issue: 'extender',
  device_issue: 'device',
};

/**
 * Calculate confidence score based on metric consistency and sample count
 */
function calculateConfidenceScore(
  metricName: string,
  value: number | null,
  samples?: number[],
  relatedMetrics?: { name: string; value: number | null }[]
): ConfidenceScore {
  const factors: ConfidenceFactor[] = [];
  let totalWeight = 0;
  let weightedScore = 0;

  // Factor 1: Data availability (30% weight)
  const availabilityWeight = 30;
  const availabilityScore = value !== null ? 100 : 0;
  factors.push({
    name: 'Data Availability',
    weight: availabilityWeight,
    contribution: (availabilityScore * availabilityWeight) / 100,
    description: value !== null ? 'Metric was successfully measured' : 'Metric measurement failed',
  });
  totalWeight += availabilityWeight;
  weightedScore += (availabilityScore * availabilityWeight) / 100;

  // Factor 2: Sample consistency (40% weight) - if samples available
  if (samples && samples.length > 1) {
    const consistencyWeight = 40;
    const mean = samples.reduce((a, b) => a + b, 0) / samples.length;
    const variance = samples.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / samples.length;
    const stdDev = Math.sqrt(variance);
    const coefficientOfVariation = mean > 0 ? (stdDev / mean) * 100 : 0;

    // Lower CV = more consistent = higher score
    const consistencyScore = Math.max(0, Math.min(100, 100 - coefficientOfVariation));

    factors.push({
      name: 'Sample Consistency',
      weight: consistencyWeight,
      contribution: (consistencyScore * consistencyWeight) / 100,
      description: `Measurements varied by ${coefficientOfVariation.toFixed(1)}%`,
    });
    totalWeight += consistencyWeight;
    weightedScore += (consistencyScore * consistencyWeight) / 100;
  }

  // Factor 3: Correlated metrics agreement (30% weight)
  if (relatedMetrics && relatedMetrics.length > 0) {
    const correlationWeight = 30;
    const availableRelated = relatedMetrics.filter((m) => m.value !== null);
    const correlationScore = (availableRelated.length / relatedMetrics.length) * 100;

    factors.push({
      name: 'Related Data',
      weight: correlationWeight,
      contribution: (correlationScore * correlationWeight) / 100,
      description: `${availableRelated.length}/${relatedMetrics.length} related metrics available`,
    });
    totalWeight += correlationWeight;
    weightedScore += (correlationScore * correlationWeight) / 100;
  }

  // Normalize to 0-100
  const finalScore = totalWeight > 0 ? Math.round((weightedScore / totalWeight) * 100) : 0;

  return {
    value: finalScore,
    factors,
  };
}

/**
 * Determine severity based on metric value and thresholds
 */
function determineSeverity(
  metricType: keyof typeof THRESHOLDS,
  value: number,
  isHigherBetter: boolean = false
): Severity {
  const threshold = THRESHOLDS[metricType];

  if (isHigherBetter) {
    // For metrics like download speed where higher is better
    if (value <= threshold.critical) return 'critical';
    if (value <= threshold.poor) return 'high';
    if (value <= threshold.fair) return 'medium';
    return 'low';
  } else {
    // For metrics like latency where lower is better
    if (value >= threshold.critical) return 'critical';
    if (value >= threshold.poor) return 'high';
    if (value >= threshold.fair) return 'medium';
    return 'low';
  }
}

/**
 * Classify issues with enhanced metadata
 */
export function classifyIssues(
  metrics: NetworkMetrics,
  connectionType: ConnectionType
): EnhancedDetectedIssue[] {
  const issues: EnhancedDetectedIssue[] = [];

  // No internet connection - critical
  if (
    metrics.latencyInternet === null &&
    metrics.downloadSpeed === null &&
    metrics.uploadSpeed === null
  ) {
    issues.push({
      type: 'no_internet',
      category: 'isp',
      severity: 'critical',
      confidence: calculateConfidenceScore('internet', null),
      title: 'No Internet Connection',
      description: 'Unable to reach the internet. This could be an ISP outage or router issue.',
      technicalDetails: 'All internet-bound requests failed. Gateway may or may not be reachable.',
      affectedMetrics: ['latencyInternet', 'downloadSpeed', 'uploadSpeed'],
      possibleCauses: [
        'ISP service outage',
        'Router/modem power loss',
        'Cable disconnection',
        'Account suspension',
      ],
    });
    return issues; // Return early
  }

  // Gateway unreachable but internet works - local network issue
  if (metrics.latencyGateway === null && metrics.latencyInternet !== null) {
    issues.push({
      type: 'local_network_issue',
      category: 'router',
      severity: 'medium',
      confidence: calculateConfidenceScore('gateway', metrics.latencyGateway, undefined, [
        { name: 'latencyInternet', value: metrics.latencyInternet },
      ]),
      title: 'Local Network Problem',
      description: 'Your router may have configuration issues affecting local communication.',
      technicalDetails: 'Gateway ping failed while internet ping succeeded.',
      affectedMetrics: ['latencyGateway'],
      possibleCauses: [
        'Router firewall blocking ICMP',
        'DHCP configuration issue',
        'Router overload',
      ],
    });
  }

  // High latency
  if (metrics.latencyInternet !== null && metrics.latencyInternet > THRESHOLDS.latency.fair) {
    const severity = determineSeverity('latency', metrics.latencyInternet);
    const category: IssueCategory =
      metrics.latencyGateway !== null && metrics.latencyGateway > THRESHOLDS.latency.fair
        ? 'router'
        : metrics.latencyDns !== null && metrics.latencyDns > THRESHOLDS.latency.fair
        ? 'dns'
        : 'isp';

    issues.push({
      type: 'high_latency',
      category,
      severity,
      confidence: calculateConfidenceScore('latency', metrics.latencyInternet, undefined, [
        { name: 'latencyGateway', value: metrics.latencyGateway },
        { name: 'latencyDns', value: metrics.latencyDns },
      ]),
      title: 'High Latency',
      description: `Your connection has ${metrics.latencyInternet}ms delay, causing slow loading and lag.`,
      technicalDetails: `Internet RTT: ${metrics.latencyInternet}ms, Gateway RTT: ${metrics.latencyGateway ?? 'N/A'}ms`,
      affectedMetrics: ['latencyInternet', 'latencyGateway', 'latencyDns'],
      possibleCauses: [
        category === 'router' ? 'Router processing delay' : '',
        category === 'isp' ? 'ISP network congestion' : '',
        category === 'dns' ? 'Slow DNS servers' : '',
        'Geographic distance to servers',
        'Network congestion',
      ].filter(Boolean),
    });
  }

  // Packet loss
  if (metrics.packetLoss !== null && metrics.packetLoss > THRESHOLDS.packetLoss.good) {
    const severity = determineSeverity('packetLoss', metrics.packetLoss);
    issues.push({
      type: 'packet_loss',
      category: connectionType === 'wifi' ? 'wifi' : 'router',
      severity,
      confidence: calculateConfidenceScore('packetLoss', metrics.packetLoss, undefined, [
        { name: 'jitter', value: metrics.jitter },
      ]),
      title: 'Packet Loss Detected',
      description: `${metrics.packetLoss.toFixed(1)}% of data packets are being lost.`,
      technicalDetails: `Packet loss rate: ${metrics.packetLoss.toFixed(2)}%`,
      affectedMetrics: ['packetLoss'],
      possibleCauses: [
        connectionType === 'wifi' ? 'WiFi interference' : '',
        'Network congestion',
        'Faulty hardware (router, modem, cables)',
        'ISP issues',
      ].filter(Boolean),
    });
  }

  // High jitter
  if (metrics.jitter !== null && metrics.jitter > THRESHOLDS.jitter.fair) {
    const severity = determineSeverity('jitter', metrics.jitter);
    issues.push({
      type: 'high_jitter',
      category: 'router',
      severity,
      confidence: calculateConfidenceScore('jitter', metrics.jitter, undefined, [
        { name: 'packetLoss', value: metrics.packetLoss },
        { name: 'latencyInternet', value: metrics.latencyInternet },
      ]),
      title: 'Unstable Connection',
      description: 'Your connection quality varies significantly, affecting real-time applications.',
      technicalDetails: `Jitter: ${metrics.jitter}ms (variation in latency)`,
      affectedMetrics: ['jitter'],
      possibleCauses: [
        'Network congestion',
        'Router buffer bloat',
        'Competing traffic on network',
        'WiFi interference',
      ],
    });
  }

  // Slow download
  if (metrics.downloadSpeed !== null && metrics.downloadSpeed < THRESHOLDS.downloadSpeed.fair) {
    const severity = determineSeverity('downloadSpeed', metrics.downloadSpeed, true);
    issues.push({
      type: 'download_slow',
      category: 'isp',
      severity,
      confidence: calculateConfidenceScore('downloadSpeed', metrics.downloadSpeed, undefined, [
        { name: 'uploadSpeed', value: metrics.uploadSpeed },
      ]),
      title: 'Slow Download Speed',
      description: `Your download speed is ${metrics.downloadSpeed.toFixed(1)} Mbps.`,
      technicalDetails: `Download: ${metrics.downloadSpeed.toFixed(2)} Mbps`,
      affectedMetrics: ['downloadSpeed'],
      possibleCauses: [
        'ISP throttling',
        'Network congestion',
        'Plan limitations',
        'Competing devices on network',
      ],
    });
  }

  // Slow upload
  if (metrics.uploadSpeed !== null && metrics.uploadSpeed < THRESHOLDS.uploadSpeed.fair) {
    const severity = determineSeverity('uploadSpeed', metrics.uploadSpeed, true);
    issues.push({
      type: 'upload_slow',
      category: 'isp',
      severity,
      confidence: calculateConfidenceScore('uploadSpeed', metrics.uploadSpeed, undefined, [
        { name: 'downloadSpeed', value: metrics.downloadSpeed },
      ]),
      title: 'Slow Upload Speed',
      description: `Your upload speed is ${metrics.uploadSpeed.toFixed(1)} Mbps.`,
      technicalDetails: `Upload: ${metrics.uploadSpeed.toFixed(2)} Mbps`,
      affectedMetrics: ['uploadSpeed'],
      possibleCauses: [
        'Asymmetric connection (normal for most ISPs)',
        'ISP throttling',
        'Network congestion',
        'Large uploads in progress',
      ],
    });
  }

  // Slow DNS
  if (metrics.dnsTime !== null && metrics.dnsTime > THRESHOLDS.dnsTime.fair) {
    const severity = determineSeverity('dnsTime', metrics.dnsTime);
    issues.push({
      type: 'dns_slow',
      category: 'dns',
      severity,
      confidence: calculateConfidenceScore('dnsTime', metrics.dnsTime),
      title: 'Slow DNS Response',
      description: 'Website names are taking longer to resolve.',
      technicalDetails: `DNS resolution time: ${metrics.dnsTime}ms`,
      affectedMetrics: ['dnsTime'],
      possibleCauses: [
        'ISP DNS server slow',
        'DNS server geographic distance',
        'DNS cache miss',
        'Network congestion',
      ],
    });
  }

  // Weak WiFi signal
  if (
    connectionType === 'wifi' &&
    metrics.signalStrength !== null &&
    metrics.signalStrength < THRESHOLDS.signalStrength.fair
  ) {
    const severity = determineSeverity('signalStrength', metrics.signalStrength);
    issues.push({
      type: 'weak_signal',
      category: 'wifi',
      severity,
      confidence: calculateConfidenceScore('signalStrength', metrics.signalStrength),
      title: 'Weak WiFi Signal',
      description: 'Your WiFi signal is weak, which may cause connection issues.',
      technicalDetails: `Signal strength: ${metrics.signalStrength} dBm`,
      affectedMetrics: ['signalStrength'],
      possibleCauses: [
        'Distance from router',
        'Walls or obstacles',
        'WiFi interference from other networks',
        'Router antenna issues',
      ],
    });
  }

  // Sort by severity (critical first)
  const severityOrder: Record<Severity, number> = {
    critical: 0,
    high: 1,
    medium: 2,
    low: 3,
  };
  issues.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);

  return issues;
}

/**
 * Generate enhanced recommendations with difficulty ratings
 */
export function generateEnhancedRecommendations(
  issues: EnhancedDetectedIssue[],
  connectionType: ConnectionType
): EnhancedRecommendation[] {
  const recommendations: EnhancedRecommendation[] = [];
  const issueTypes = new Set(issues.map((i) => i.type));
  const issueCategories = new Set(issues.map((i) => i.category));

  // No internet - immediate actions
  if (issueTypes.has('no_internet')) {
    recommendations.push({
      id: 'restart_router',
      priority: 1,
      title: 'Restart Your Router',
      description: 'A simple restart often resolves connectivity issues.',
      steps: [
        'Unplug your router from power',
        'Wait 30 seconds',
        'Plug it back in',
        'Wait 2-3 minutes for it to fully start',
        'Try connecting again',
      ],
      category: 'router',
      difficulty: 'easy',
      estimatedImpact: 'high',
      requiresEquipment: false,
      relatedIssues: ['no_internet', 'local_network_issue'],
    });

    recommendations.push({
      id: 'check_cables',
      priority: 2,
      title: 'Check Cable Connections',
      description: 'Loose cables are a common cause of connectivity issues.',
      steps: [
        'Check the cable from the wall to your modem',
        'Ensure the cable from modem to router is secure',
        'Look for any damaged or frayed cables',
        'Try a different Ethernet cable if available',
      ],
      category: 'router',
      difficulty: 'easy',
      estimatedImpact: 'high',
      requiresEquipment: false,
      relatedIssues: ['no_internet'],
    });

    recommendations.push({
      id: 'check_isp_status',
      priority: 3,
      title: 'Check ISP Status',
      description: 'There may be an outage in your area.',
      steps: [
        'Visit your ISP\'s status page (use mobile data)',
        'Check social media for outage reports',
        'Call your ISP support line',
        'Ask neighbors if they\'re having issues',
      ],
      category: 'isp',
      difficulty: 'easy',
      estimatedImpact: 'medium',
      requiresEquipment: false,
      relatedIssues: ['no_internet', 'isp_issue'],
    });
  }

  // Weak WiFi signal
  if (issueTypes.has('weak_signal')) {
    recommendations.push({
      id: 'move_closer',
      priority: 1,
      title: 'Move Closer to Router',
      description: 'Distance is the most common cause of weak signal.',
      steps: [
        'Locate your WiFi router',
        'Move to a location with fewer walls between you and the router',
        'Avoid basements and far corners of your home',
      ],
      category: 'wifi',
      difficulty: 'easy',
      estimatedImpact: 'high',
      requiresEquipment: false,
      relatedIssues: ['weak_signal'],
    });

    recommendations.push({
      id: 'reposition_router',
      priority: 2,
      title: 'Reposition Your Router',
      description: 'Router placement significantly affects coverage.',
      steps: [
        'Place router in a central location',
        'Elevate the router off the floor',
        'Keep away from metal objects and microwaves',
        'Point antennas perpendicular to each other',
      ],
      category: 'wifi',
      difficulty: 'easy',
      estimatedImpact: 'medium',
      requiresEquipment: false,
      relatedIssues: ['weak_signal'],
    });

    recommendations.push({
      id: 'wifi_extender',
      priority: 3,
      title: 'Consider a WiFi Extender',
      description: 'Extend your WiFi coverage to reach problem areas.',
      steps: [
        'Identify where signal is strongest but starts to drop',
        'Place extender at that midpoint',
        'Connect extender to your main network',
        'Test coverage in previously weak areas',
      ],
      category: 'extender',
      difficulty: 'medium',
      estimatedImpact: 'high',
      requiresEquipment: true,
      relatedIssues: ['weak_signal'],
    });
  }

  // High latency or packet loss
  if (issueTypes.has('high_latency') || issueTypes.has('packet_loss')) {
    recommendations.push({
      id: 'reduce_usage',
      priority: 1,
      title: 'Reduce Network Activity',
      description: 'Other devices may be consuming bandwidth.',
      steps: [
        'Pause large downloads or uploads',
        'Close streaming apps on other devices',
        'Disconnect unused devices',
        'Check for software updates running in background',
      ],
      category: 'device',
      difficulty: 'easy',
      estimatedImpact: 'medium',
      requiresEquipment: false,
      relatedIssues: ['high_latency', 'packet_loss', 'congestion'],
    });

    if (connectionType === 'wifi') {
      recommendations.push({
        id: 'switch_wifi_channel',
        priority: 2,
        title: 'Change WiFi Channel',
        description: 'Neighboring networks may be causing interference.',
        steps: [
          'Log into your router admin page (usually 192.168.1.1)',
          'Find WiFi or Wireless settings',
          'Look for channel selection',
          'Try channels 1, 6, or 11 for 2.4GHz',
          'For 5GHz, use auto or try different channels',
        ],
        category: 'wifi',
        difficulty: 'medium',
        estimatedImpact: 'medium',
        requiresEquipment: false,
        relatedIssues: ['high_latency', 'packet_loss', 'weak_signal'],
      });

      recommendations.push({
        id: 'try_wired',
        priority: 3,
        title: 'Use Wired Connection',
        description: 'Ethernet is more stable than WiFi.',
        steps: [
          'Get an Ethernet cable',
          'Connect your device directly to the router',
          'Disable WiFi on your device',
          'Test connection quality',
        ],
        category: 'device',
        difficulty: 'easy',
        estimatedImpact: 'high',
        requiresEquipment: true,
        relatedIssues: ['high_latency', 'packet_loss', 'high_jitter'],
      });
    }
  }

  // Slow speeds
  if (issueTypes.has('download_slow') || issueTypes.has('upload_slow')) {
    recommendations.push({
      id: 'restart_device',
      priority: 1,
      title: 'Restart Your Device',
      description: 'Clear any software issues affecting connectivity.',
      steps: [
        'Save any open work',
        'Restart your phone or computer',
        'Wait for it to fully start',
        'Run the test again',
      ],
      category: 'device',
      difficulty: 'easy',
      estimatedImpact: 'medium',
      requiresEquipment: false,
      relatedIssues: ['download_slow', 'upload_slow'],
    });

    recommendations.push({
      id: 'check_plan',
      priority: 2,
      title: 'Verify Your Internet Plan',
      description: 'Your current speeds may match your plan.',
      steps: [
        'Log into your ISP account',
        'Check your subscribed speed tier',
        'Compare with your test results',
        'Consider upgrading if speeds match your plan but are insufficient',
      ],
      category: 'isp',
      difficulty: 'easy',
      estimatedImpact: 'low',
      requiresEquipment: false,
      relatedIssues: ['download_slow', 'upload_slow'],
    });

    recommendations.push({
      id: 'contact_isp',
      priority: 3,
      title: 'Contact Your ISP',
      description: 'If speeds are below your plan, ISP can investigate.',
      steps: [
        'Document your speed test results',
        'Note the time and date of tests',
        'Call your ISP support line',
        'Request a line quality check',
        'Ask about service issues in your area',
      ],
      category: 'isp',
      difficulty: 'easy',
      estimatedImpact: 'high',
      requiresEquipment: false,
      relatedIssues: ['download_slow', 'upload_slow', 'isp_issue'],
    });
  }

  // Slow DNS
  if (issueTypes.has('dns_slow')) {
    recommendations.push({
      id: 'change_dns',
      priority: 1,
      title: 'Use Faster DNS Servers',
      description: 'Public DNS servers are often faster than ISP defaults.',
      steps: [
        'Go to your device\'s network settings',
        'Find DNS configuration',
        'Set primary DNS to 1.1.1.1 (Cloudflare)',
        'Set secondary DNS to 8.8.8.8 (Google)',
        'Save and test browsing speed',
      ],
      category: 'dns',
      difficulty: 'medium',
      estimatedImpact: 'medium',
      requiresEquipment: false,
      relatedIssues: ['dns_slow'],
    });
  }

  // High jitter - QoS
  if (issueTypes.has('high_jitter') || issueCategories.has('congestion')) {
    recommendations.push({
      id: 'enable_qos',
      priority: 2,
      title: 'Enable QoS on Router',
      description: 'Prioritize important traffic for better quality.',
      steps: [
        'Log into your router admin page',
        'Find QoS or Quality of Service settings',
        'Enable QoS',
        'Set your device as high priority',
        'Save and restart router if needed',
      ],
      category: 'router',
      difficulty: 'advanced',
      estimatedImpact: 'medium',
      requiresEquipment: false,
      relatedIssues: ['high_jitter', 'high_latency', 'congestion'],
    });
  }

  // Sort by priority
  recommendations.sort((a, b) => a.priority - b.priority);

  // Limit to top 5
  return recommendations.slice(0, 5);
}

/**
 * Calculate overall test confidence scores
 */
export function calculateTestConfidenceScores(metrics: NetworkMetrics): TestConfidenceScores {
  const latencyConfidence = calculateAverageConfidence([
    metrics.latencyGateway,
    metrics.latencyDns,
    metrics.latencyInternet,
  ]);

  const speedConfidence = calculateAverageConfidence([
    metrics.downloadSpeed,
    metrics.uploadSpeed,
  ]);

  const stabilityConfidence = calculateAverageConfidence([
    metrics.packetLoss,
    metrics.jitter,
  ]);

  const dnsConfidence = metrics.dnsTime !== null ? 100 : 0;

  const overall = Math.round(
    (latencyConfidence * 0.3 +
      speedConfidence * 0.35 +
      stabilityConfidence * 0.25 +
      dnsConfidence * 0.1)
  );

  return {
    overall,
    latency: latencyConfidence,
    speed: speedConfidence,
    stability: stabilityConfidence,
    dns: dnsConfidence,
  };
}

function calculateAverageConfidence(values: (number | null)[]): number {
  const available = values.filter((v) => v !== null).length;
  return Math.round((available / values.length) * 100);
}

/**
 * Get issue category description
 */
export function getCategoryDescription(category: IssueCategory): string {
  const descriptions: Record<IssueCategory, string> = {
    isp: 'Internet Service Provider related',
    router: 'Router or modem related',
    wifi: 'WiFi signal or interference',
    extender: 'WiFi extender or mesh node',
    dns: 'Domain name resolution',
    device: 'Your device\'s network stack',
    congestion: 'Network traffic congestion',
    external: 'External services or websites',
  };
  return descriptions[category];
}

/**
 * Get severity color for UI
 */
export function getSeverityColor(severity: Severity): string {
  const colors: Record<Severity, string> = {
    critical: '#B71C1C',
    high: '#D32F2F',
    medium: '#FFA000',
    low: '#1976D2',
  };
  return colors[severity];
}

/**
 * Get difficulty description
 */
export function getDifficultyDescription(difficulty: DifficultyRating): string {
  const descriptions: Record<DifficultyRating, string> = {
    easy: 'Anyone can do this',
    medium: 'Requires basic tech knowledge',
    advanced: 'May require router access or technical skills',
  };
  return descriptions[difficulty];
}
