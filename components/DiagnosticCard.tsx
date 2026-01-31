import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Text, Surface, useTheme, Divider } from 'react-native-paper';
import type { NetworkMetrics, DetectedIssue } from '@/types';

interface MetricRowProps {
  label: string;
  value: string | number | null;
  unit?: string;
  status?: 'good' | 'warning' | 'bad' | 'neutral';
}

function MetricRow({ label, value, unit, status = 'neutral' }: MetricRowProps) {
  const theme = useTheme();

  const statusColors = {
    good: '#4CAF50',
    warning: '#FFC107',
    bad: '#F44336',
    neutral: theme.colors.onSurface,
  };

  const displayValue = value === null ? '--' : `${value}${unit || ''}`;

  return (
    <View style={styles.metricRow}>
      <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
        {label}
      </Text>
      <Text
        variant="bodyMedium"
        style={[styles.metricValue, { color: statusColors[status] }]}
      >
        {displayValue}
      </Text>
    </View>
  );
}

interface DiagnosticCardProps {
  metrics: NetworkMetrics;
  title?: string;
}

export function DiagnosticCard({ metrics, title = 'Test Results' }: DiagnosticCardProps) {
  const theme = useTheme();

  const getLatencyStatus = (value: number | null): 'good' | 'warning' | 'bad' | 'neutral' => {
    if (value === null) return 'neutral';
    if (value < 50) return 'good';
    if (value < 100) return 'warning';
    return 'bad';
  };

  const getSpeedStatus = (value: number | null, threshold: number): 'good' | 'warning' | 'bad' | 'neutral' => {
    if (value === null) return 'neutral';
    if (value >= threshold) return 'good';
    if (value >= threshold / 2) return 'warning';
    return 'bad';
  };

  const getPacketLossStatus = (value: number | null): 'good' | 'warning' | 'bad' | 'neutral' => {
    if (value === null) return 'neutral';
    if (value === 0) return 'good';
    if (value < 3) return 'warning';
    return 'bad';
  };

  return (
    <Surface style={styles.card} elevation={1}>
      <View style={styles.cardContent}>
        <Text variant="titleMedium" style={styles.title}>
          {title}
        </Text>
        <Divider style={styles.divider} />

        <View style={styles.section}>
          <Text variant="labelLarge" style={styles.sectionTitle}>
            Speed
          </Text>
          <MetricRow
            label="Download"
            value={metrics.downloadSpeed?.toFixed(1) ?? null}
            unit=" Mbps"
            status={getSpeedStatus(metrics.downloadSpeed, 50)}
          />
          <MetricRow
            label="Upload"
            value={metrics.uploadSpeed?.toFixed(1) ?? null}
            unit=" Mbps"
            status={getSpeedStatus(metrics.uploadSpeed, 25)}
          />
        </View>

        <Divider style={styles.divider} />

        <View style={styles.section}>
          <Text variant="labelLarge" style={styles.sectionTitle}>
            Latency
          </Text>
          <MetricRow
            label="Internet"
            value={metrics.latencyInternet}
            unit=" ms"
            status={getLatencyStatus(metrics.latencyInternet)}
          />
          <MetricRow
            label="Gateway"
            value={metrics.latencyGateway}
            unit=" ms"
            status={getLatencyStatus(metrics.latencyGateway)}
          />
          <MetricRow
            label="DNS"
            value={metrics.latencyDns}
            unit=" ms"
            status={getLatencyStatus(metrics.latencyDns)}
          />
        </View>

        <Divider style={styles.divider} />

        <View style={styles.section}>
          <Text variant="labelLarge" style={styles.sectionTitle}>
            Stability
          </Text>
          <MetricRow
            label="Packet Loss"
            value={metrics.packetLoss?.toFixed(1) ?? null}
            unit="%"
            status={getPacketLossStatus(metrics.packetLoss)}
          />
          <MetricRow
            label="Jitter"
            value={metrics.jitter}
            unit=" ms"
            status={getLatencyStatus(metrics.jitter)}
          />
        </View>
      </View>
    </Surface>
  );
}

interface IssueCardProps {
  issue: DetectedIssue;
}

export function IssueCard({ issue }: IssueCardProps) {
  const theme = useTheme();

  const severityColors = {
    high: '#F44336',
    medium: '#FFC107',
    low: '#2196F3',
  };

  const severityIcons = {
    high: '!',
    medium: '!',
    low: 'i',
  };

  return (
    <Surface style={styles.issueCard} elevation={1}>
      <View style={styles.issueCardContent}>
        <View style={styles.issueHeader}>
          <View
            style={[
              styles.severityBadge,
              { backgroundColor: severityColors[issue.severity] },
            ]}
          >
            <Text style={styles.severityIcon}>{severityIcons[issue.severity]}</Text>
          </View>
          <View style={styles.issueTextContainer}>
            <Text variant="titleSmall">{issue.title}</Text>
            <Text
              variant="bodySmall"
              style={{ color: theme.colors.onSurfaceVariant }}
            >
              {issue.description}
            </Text>
          </View>
        </View>
      </View>
    </Surface>
  );
}

interface IssuesListProps {
  issues: DetectedIssue[];
}

export function IssuesList({ issues }: IssuesListProps) {
  if (issues.length === 0) {
    return null;
  }

  return (
    <View style={styles.issuesList}>
      <Text variant="titleMedium" style={styles.issuesTitle}>
        Issues Detected
      </Text>
      {issues.map((issue, index) => (
        <IssueCard key={`${issue.type}-${index}`} issue={issue} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginVertical: 8,
  },
  cardContent: {
    borderRadius: 16,
    padding: 16,
    overflow: 'hidden',
  },
  title: {
    fontWeight: '600',
    marginBottom: 8,
  },
  divider: {
    marginVertical: 12,
  },
  section: {
    gap: 8,
  },
  sectionTitle: {
    marginBottom: 4,
    opacity: 0.7,
  },
  metricRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  metricValue: {
    fontWeight: '600',
  },
  issueCard: {
    marginBottom: 8,
  },
  issueCardContent: {
    borderRadius: 12,
    padding: 12,
    overflow: 'hidden',
  },
  issueHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  severityBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  severityIcon: {
    color: 'white',
    fontWeight: 'bold',
    fontSize: 14,
  },
  issueTextContainer: {
    flex: 1,
    gap: 4,
  },
  issuesList: {
    marginTop: 16,
  },
  issuesTitle: {
    marginBottom: 12,
    fontWeight: '600',
  },
});
