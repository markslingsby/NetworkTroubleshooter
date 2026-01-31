import type {
  NetworkMetrics,
  DetectedIssue,
  Recommendation,
  QualityLevel,
  IssueType,
  ConnectionType,
  EnhancedDetectedIssue,
  EnhancedRecommendation,
  TestConfidenceScores,
} from '@/types';

import {
  classifyIssues,
  generateEnhancedRecommendations,
  calculateTestConfidenceScores,
} from './issueClassifier';

// Thresholds for issue detection
const THRESHOLDS = {
  latency: {
    excellent: 20,
    good: 50,
    fair: 100,
    poor: 200,
  },
  packetLoss: {
    excellent: 0,
    good: 1,
    fair: 3,
    poor: 5,
  },
  jitter: {
    excellent: 5,
    good: 15,
    fair: 30,
    poor: 50,
  },
  downloadSpeed: {
    excellent: 100,
    good: 50,
    fair: 25,
    poor: 10,
  },
  uploadSpeed: {
    excellent: 50,
    good: 25,
    fair: 10,
    poor: 5,
  },
  dnsTime: {
    excellent: 50,
    good: 100,
    fair: 200,
    poor: 500,
  },
  signalStrength: {
    excellent: -50,
    good: -60,
    fair: -70,
    poor: -80,
  },
};

// Calculate quality score (0-100)
export function calculateQualityScore(metrics: NetworkMetrics): number {
  let score = 100;
  let factors = 0;

  // Latency impact (30% weight)
  if (metrics.latencyInternet !== null) {
    factors++;
    if (metrics.latencyInternet > THRESHOLDS.latency.poor) {
      score -= 30;
    } else if (metrics.latencyInternet > THRESHOLDS.latency.fair) {
      score -= 20;
    } else if (metrics.latencyInternet > THRESHOLDS.latency.good) {
      score -= 10;
    } else if (metrics.latencyInternet > THRESHOLDS.latency.excellent) {
      score -= 5;
    }
  }

  // Packet loss impact (25% weight)
  if (metrics.packetLoss !== null) {
    factors++;
    if (metrics.packetLoss > THRESHOLDS.packetLoss.poor) {
      score -= 25;
    } else if (metrics.packetLoss > THRESHOLDS.packetLoss.fair) {
      score -= 15;
    } else if (metrics.packetLoss > THRESHOLDS.packetLoss.good) {
      score -= 8;
    }
  }

  // Download speed impact (20% weight)
  if (metrics.downloadSpeed !== null) {
    factors++;
    if (metrics.downloadSpeed < THRESHOLDS.downloadSpeed.poor) {
      score -= 20;
    } else if (metrics.downloadSpeed < THRESHOLDS.downloadSpeed.fair) {
      score -= 12;
    } else if (metrics.downloadSpeed < THRESHOLDS.downloadSpeed.good) {
      score -= 6;
    }
  }

  // Upload speed impact (10% weight)
  if (metrics.uploadSpeed !== null) {
    factors++;
    if (metrics.uploadSpeed < THRESHOLDS.uploadSpeed.poor) {
      score -= 10;
    } else if (metrics.uploadSpeed < THRESHOLDS.uploadSpeed.fair) {
      score -= 6;
    } else if (metrics.uploadSpeed < THRESHOLDS.uploadSpeed.good) {
      score -= 3;
    }
  }

  // Jitter impact (10% weight)
  if (metrics.jitter !== null) {
    factors++;
    if (metrics.jitter > THRESHOLDS.jitter.poor) {
      score -= 10;
    } else if (metrics.jitter > THRESHOLDS.jitter.fair) {
      score -= 6;
    } else if (metrics.jitter > THRESHOLDS.jitter.good) {
      score -= 3;
    }
  }

  // DNS time impact (5% weight)
  if (metrics.dnsTime !== null) {
    factors++;
    if (metrics.dnsTime > THRESHOLDS.dnsTime.poor) {
      score -= 5;
    } else if (metrics.dnsTime > THRESHOLDS.dnsTime.fair) {
      score -= 3;
    } else if (metrics.dnsTime > THRESHOLDS.dnsTime.good) {
      score -= 1;
    }
  }

  // If no metrics available, return 0
  if (factors === 0) {
    return 0;
  }

  return Math.max(0, Math.min(100, Math.round(score)));
}

// Get quality level from score
export function getQualityLevel(score: number): QualityLevel {
  if (score >= 80) {
    return {
      level: 'great',
      label: 'Your connection is great!',
      color: '#4CAF50',
      emoji: '🟢',
    };
  } else if (score >= 50) {
    return {
      level: 'fair',
      label: 'Your connection has some issues',
      color: '#FFC107',
      emoji: '🟡',
    };
  } else {
    return {
      level: 'poor',
      label: 'Your connection needs attention',
      color: '#F44336',
      emoji: '🔴',
    };
  }
}

// Detect issues from metrics
export function detectIssues(
  metrics: NetworkMetrics,
  connectionType: ConnectionType
): DetectedIssue[] {
  const issues: DetectedIssue[] = [];

  // No internet connection
  if (
    metrics.latencyInternet === null &&
    metrics.downloadSpeed === null &&
    metrics.uploadSpeed === null
  ) {
    issues.push({
      type: 'no_internet',
      severity: 'high',
      title: 'No Internet Connection',
      description: 'Unable to reach the internet. Check your network connection.',
    });
    return issues; // Return early as other tests won't be meaningful
  }

  // Gateway unreachable (local network issue)
  if (metrics.latencyGateway === null && metrics.latencyInternet !== null) {
    issues.push({
      type: 'local_network_issue',
      severity: 'medium',
      title: 'Local Network Problem',
      description: 'Your router or local network may have configuration issues.',
    });
  }

  // High latency
  if (metrics.latencyInternet !== null && metrics.latencyInternet > THRESHOLDS.latency.fair) {
    const severity = metrics.latencyInternet > THRESHOLDS.latency.poor ? 'high' : 'medium';
    issues.push({
      type: 'high_latency',
      severity,
      title: 'High Latency',
      description: `Your connection has ${metrics.latencyInternet}ms delay, which may cause slow loading and lag in video calls.`,
    });
  }

  // Packet loss
  if (metrics.packetLoss !== null && metrics.packetLoss > THRESHOLDS.packetLoss.good) {
    const severity = metrics.packetLoss > THRESHOLDS.packetLoss.poor ? 'high' : 'medium';
    issues.push({
      type: 'packet_loss',
      severity,
      title: 'Packet Loss Detected',
      description: `${metrics.packetLoss.toFixed(1)}% of data packets are being lost, causing connection drops and buffering.`,
    });
  }

  // High jitter
  if (metrics.jitter !== null && metrics.jitter > THRESHOLDS.jitter.fair) {
    const severity = metrics.jitter > THRESHOLDS.jitter.poor ? 'high' : 'medium';
    issues.push({
      type: 'high_jitter',
      severity,
      title: 'Unstable Connection',
      description: 'Your connection quality varies significantly, which affects video calls and gaming.',
    });
  }

  // Slow download
  if (metrics.downloadSpeed !== null && metrics.downloadSpeed < THRESHOLDS.downloadSpeed.fair) {
    const severity = metrics.downloadSpeed < THRESHOLDS.downloadSpeed.poor ? 'high' : 'medium';
    issues.push({
      type: 'download_slow',
      severity,
      title: 'Slow Download Speed',
      description: `Your download speed is ${metrics.downloadSpeed.toFixed(1)} Mbps, which may cause slow loading and buffering.`,
    });
  }

  // Slow upload
  if (metrics.uploadSpeed !== null && metrics.uploadSpeed < THRESHOLDS.uploadSpeed.fair) {
    const severity = metrics.uploadSpeed < THRESHOLDS.uploadSpeed.poor ? 'high' : 'medium';
    issues.push({
      type: 'upload_slow',
      severity,
      title: 'Slow Upload Speed',
      description: `Your upload speed is ${metrics.uploadSpeed.toFixed(1)} Mbps, which may affect video calls and file sharing.`,
    });
  }

  // Slow DNS
  if (metrics.dnsTime !== null && metrics.dnsTime > THRESHOLDS.dnsTime.fair) {
    issues.push({
      type: 'dns_slow',
      severity: 'low',
      title: 'Slow DNS Response',
      description: 'Website names are taking longer to resolve, causing initial delays when loading pages.',
    });
  }

  // Weak WiFi signal (if applicable)
  if (
    connectionType === 'wifi' &&
    metrics.signalStrength !== null &&
    metrics.signalStrength < THRESHOLDS.signalStrength.fair
  ) {
    const severity = metrics.signalStrength < THRESHOLDS.signalStrength.poor ? 'high' : 'medium';
    issues.push({
      type: 'weak_signal',
      severity,
      title: 'Weak WiFi Signal',
      description: 'Your WiFi signal is weak, which may be causing connection issues.',
    });
  }

  return issues;
}

// Generate recommendations based on issues
export function generateRecommendations(
  issues: DetectedIssue[],
  connectionType: ConnectionType
): Recommendation[] {
  const recommendations: Recommendation[] = [];
  const issueTypes = new Set(issues.map((i) => i.type));

  // No internet
  if (issueTypes.has('no_internet')) {
    recommendations.push({
      id: 'restart_router',
      priority: 1,
      title: 'Restart Your Router',
      description: 'Turn off your router, wait 30 seconds, and turn it back on.',
      steps: [
        'Unplug your router from power',
        'Wait 30 seconds',
        'Plug it back in',
        'Wait 2-3 minutes for it to fully start',
        'Try connecting again',
      ],
      category: 'router',
    });
    recommendations.push({
      id: 'check_cables',
      priority: 2,
      title: 'Check Cable Connections',
      description: 'Make sure all cables are securely connected to your router and modem.',
      steps: [
        'Check the cable from the wall to your modem',
        'Check the cable from your modem to router (if separate)',
        'Make sure all connections are firm',
      ],
      category: 'router',
    });
  }

  // Weak signal
  if (issueTypes.has('weak_signal')) {
    recommendations.push({
      id: 'move_closer',
      priority: 1,
      title: 'Move Closer to Your Router',
      description: 'Your WiFi signal is weak. Try moving closer to your router.',
      steps: [
        'Find your WiFi router',
        'Move to a location closer to it',
        'Avoid walls and large objects between you and the router',
      ],
      category: 'wifi',
    });
    recommendations.push({
      id: 'remove_interference',
      priority: 2,
      title: 'Reduce WiFi Interference',
      description: 'Other devices may be interfering with your WiFi signal.',
      steps: [
        'Move away from microwaves, cordless phones, and Bluetooth devices',
        'Keep your router away from metal objects',
        'Consider changing your WiFi channel',
      ],
      category: 'wifi',
    });
  }

  // High latency or packet loss
  if (issueTypes.has('high_latency') || issueTypes.has('packet_loss')) {
    recommendations.push({
      id: 'reduce_usage',
      priority: 1,
      title: 'Reduce Network Activity',
      description: 'Other devices or apps may be using your bandwidth.',
      steps: [
        'Close apps that use internet (streaming, downloads)',
        'Check if other devices are streaming or downloading',
        'Pause large downloads temporarily',
      ],
      category: 'device',
    });

    if (connectionType === 'wifi') {
      recommendations.push({
        id: 'try_wired',
        priority: 2,
        title: 'Try a Wired Connection',
        description: 'A wired Ethernet connection is more stable than WiFi.',
        steps: [
          'Connect an Ethernet cable to your computer',
          'Plug the other end into your router',
          'Disable WiFi to use the wired connection',
        ],
        category: 'general',
      });
    }
  }

  // Slow speeds
  if (issueTypes.has('download_slow') || issueTypes.has('upload_slow')) {
    recommendations.push({
      id: 'restart_device',
      priority: 1,
      title: 'Restart Your Device',
      description: 'Sometimes a simple restart can improve connection speeds.',
      steps: [
        'Save any open work',
        'Restart your phone/computer',
        'Wait for it to fully start up',
        'Test your connection again',
      ],
      category: 'device',
    });
    recommendations.push({
      id: 'contact_isp',
      priority: 3,
      title: 'Contact Your Internet Provider',
      description: 'Your internet service may be experiencing issues or your plan may need an upgrade.',
      steps: [
        'Check your ISP\'s status page for outages',
        'Call your ISP support line',
        'Describe the slow speeds you\'re experiencing',
        'Ask about your current plan and if an upgrade would help',
      ],
      category: 'isp',
    });
  }

  // Slow DNS
  if (issueTypes.has('dns_slow')) {
    recommendations.push({
      id: 'change_dns',
      priority: 2,
      title: 'Use Faster DNS Servers',
      description: 'Switching to faster DNS servers can speed up web browsing.',
      steps: [
        'Go to your device\'s network settings',
        'Find DNS settings',
        'Change to Cloudflare DNS (1.1.1.1) or Google DNS (8.8.8.8)',
        'Save and test your connection',
      ],
      category: 'device',
    });
  }

  // Local network issue
  if (issueTypes.has('local_network_issue')) {
    recommendations.push({
      id: 'check_router_settings',
      priority: 1,
      title: 'Check Router Settings',
      description: 'Your router may have misconfigured settings.',
      steps: [
        'Log into your router\'s admin page (usually 192.168.1.1)',
        'Check for any error messages',
        'Consider resetting to factory defaults',
        'Reconfigure your WiFi network',
      ],
      category: 'router',
    });
  }

  // High jitter
  if (issueTypes.has('high_jitter')) {
    recommendations.push({
      id: 'qos_settings',
      priority: 2,
      title: 'Enable QoS on Your Router',
      description: 'Quality of Service settings can prioritize important traffic.',
      steps: [
        'Log into your router\'s admin page',
        'Look for QoS or Quality of Service settings',
        'Enable QoS and set your device as high priority',
        'Save settings and restart your router',
      ],
      category: 'router',
    });
  }

  // Sort by priority
  recommendations.sort((a, b) => a.priority - b.priority);

  return recommendations;
}

// Get plain language diagnosis
export function getPlainLanguageDiagnosis(
  issues: DetectedIssue[],
  metrics: NetworkMetrics,
  connectionType: ConnectionType
): string {
  if (issues.length === 0) {
    return 'Your internet connection is working well! No issues detected.';
  }

  const primaryIssue = issues[0];
  const issueTypes = new Set(issues.map((i) => i.type));

  // No internet
  if (issueTypes.has('no_internet')) {
    return 'Your device cannot connect to the internet. This could be due to a router problem, an outage in your area, or a cable connection issue.';
  }

  // Weak signal is the main cause
  if (issueTypes.has('weak_signal')) {
    if (issueTypes.has('download_slow') || issueTypes.has('high_latency')) {
      return 'Your internet is slow because your WiFi signal is weak. Try moving closer to your router or reducing obstacles between you and the router.';
    }
    return 'Your WiFi signal is weak, which may cause occasional disconnections. Try moving closer to your router.';
  }

  // Multiple speed issues
  if (issueTypes.has('download_slow') && issueTypes.has('upload_slow')) {
    if (issueTypes.has('packet_loss')) {
      return 'Your internet connection is experiencing significant problems. This could be due to network congestion or issues with your internet provider.';
    }
    return 'Your internet speeds are slower than expected. This could be due to network congestion, or your current plan may not provide enough bandwidth for your needs.';
  }

  // Download only slow
  if (issueTypes.has('download_slow')) {
    return 'Your download speed is slower than expected, which will cause slow page loading and buffering when streaming. Try closing other apps or devices using the internet.';
  }

  // High latency with other issues
  if (issueTypes.has('high_latency')) {
    if (issueTypes.has('packet_loss')) {
      return 'Your connection is unstable with high delays and data loss. This will affect video calls, gaming, and general browsing. Try restarting your router.';
    }
    return 'Your internet has high latency (delay), which can cause lag in video calls and slow-feeling browsing. This is often due to network congestion.';
  }

  // Packet loss
  if (issueTypes.has('packet_loss')) {
    return 'Your connection is dropping data packets, which causes buffering and connection interruptions. This could be a WiFi issue or a problem with your internet provider.';
  }

  // DNS issues
  if (issueTypes.has('dns_slow')) {
    return 'Websites are taking longer to start loading due to slow DNS resolution. Consider switching to faster DNS servers like Cloudflare (1.1.1.1) or Google (8.8.8.8).';
  }

  // Default
  return `Your connection has some issues that may affect performance. The main problem is: ${primaryIssue.description}`;
}

// Generate ISP contact summary
export function generateIspSummary(
  metrics: NetworkMetrics,
  issues: DetectedIssue[],
  connectionType: ConnectionType
): string {
  const lines: string[] = [
    'Network Troubleshooter Report',
    '============================',
    '',
    `Connection Type: ${connectionType}`,
    `Test Date: ${new Date().toLocaleString()}`,
    '',
    'Test Results:',
  ];

  if (metrics.downloadSpeed !== null) {
    lines.push(`- Download Speed: ${metrics.downloadSpeed.toFixed(1)} Mbps`);
  }
  if (metrics.uploadSpeed !== null) {
    lines.push(`- Upload Speed: ${metrics.uploadSpeed.toFixed(1)} Mbps`);
  }
  if (metrics.latencyInternet !== null) {
    lines.push(`- Latency: ${metrics.latencyInternet}ms`);
  }
  if (metrics.packetLoss !== null) {
    lines.push(`- Packet Loss: ${metrics.packetLoss.toFixed(1)}%`);
  }
  if (metrics.jitter !== null) {
    lines.push(`- Jitter: ${metrics.jitter}ms`);
  }

  if (issues.length > 0) {
    lines.push('');
    lines.push('Issues Detected:');
    issues.forEach((issue) => {
      lines.push(`- ${issue.title}: ${issue.description}`);
    });
  }

  return lines.join('\n');
}

// ============================================================================
// Enhanced Analysis Functions (with confidence scores and categories)
// ============================================================================

/**
 * Detect issues with enhanced classification including confidence scores and categories
 */
export function detectEnhancedIssues(
  metrics: NetworkMetrics,
  connectionType: ConnectionType
): EnhancedDetectedIssue[] {
  return classifyIssues(metrics, connectionType);
}

/**
 * Generate enhanced recommendations with difficulty ratings and impact assessment
 */
export function generateEnhancedRecommendationList(
  issues: EnhancedDetectedIssue[],
  connectionType: ConnectionType
): EnhancedRecommendation[] {
  return generateEnhancedRecommendations(issues, connectionType);
}

/**
 * Calculate confidence scores for test results
 */
export function getTestConfidenceScores(metrics: NetworkMetrics): TestConfidenceScores {
  return calculateTestConfidenceScores(metrics);
}

/**
 * Convert enhanced issues to basic issues for backward compatibility
 */
export function enhancedToBasicIssues(enhanced: EnhancedDetectedIssue[]): DetectedIssue[] {
  return enhanced.map((issue) => ({
    type: issue.type as IssueType,
    severity: issue.severity === 'critical' ? 'high' : issue.severity,
    title: issue.title,
    description: issue.description,
  }));
}

/**
 * Convert enhanced recommendations to basic recommendations for backward compatibility
 */
export function enhancedToBasicRecommendations(enhanced: EnhancedRecommendation[]): Recommendation[] {
  return enhanced.map((rec) => ({
    id: rec.id,
    priority: rec.priority,
    title: rec.title,
    description: rec.description,
    steps: rec.steps,
    category: rec.category === 'extender' || rec.category === 'congestion' || rec.category === 'external'
      ? 'general'
      : rec.category as 'router' | 'wifi' | 'isp' | 'device' | 'general',
  }));
}

/**
 * Get overall analysis with both basic and enhanced data
 */
export function performFullAnalysis(
  metrics: NetworkMetrics,
  connectionType: ConnectionType
): {
  qualityScore: number;
  qualityLevel: QualityLevel;
  confidenceScores: TestConfidenceScores;
  enhancedIssues: EnhancedDetectedIssue[];
  enhancedRecommendations: EnhancedRecommendation[];
  issues: DetectedIssue[];
  recommendations: Recommendation[];
  diagnosis: string;
} {
  const qualityScore = calculateQualityScore(metrics);
  const qualityLevel = getQualityLevel(qualityScore);
  const confidenceScores = getTestConfidenceScores(metrics);
  const enhancedIssues = detectEnhancedIssues(metrics, connectionType);
  const enhancedRecommendations = generateEnhancedRecommendationList(enhancedIssues, connectionType);

  // Convert for backward compatibility
  const issues = enhancedToBasicIssues(enhancedIssues);
  const recommendations = enhancedToBasicRecommendations(enhancedRecommendations);

  const diagnosis = getPlainLanguageDiagnosis(issues, metrics, connectionType);

  return {
    qualityScore,
    qualityLevel,
    confidenceScores,
    enhancedIssues,
    enhancedRecommendations,
    issues,
    recommendations,
    diagnosis,
  };
}
