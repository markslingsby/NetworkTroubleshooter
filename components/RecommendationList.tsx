import React, { useState } from 'react';
import { View, StyleSheet, Pressable } from 'react-native';
import { Text, Surface, useTheme, Button, Divider } from 'react-native-paper';
import type { Recommendation } from '@/types';

interface RecommendationCardProps {
  recommendation: Recommendation;
  index: number;
}

function RecommendationCard({ recommendation, index }: RecommendationCardProps) {
  const theme = useTheme();
  const [expanded, setExpanded] = useState(false);

  const categoryColors = {
    router: '#2196F3',
    wifi: '#9C27B0',
    isp: '#FF9800',
    device: '#4CAF50',
    general: '#607D8B',
  };

  const categoryLabels = {
    router: 'Router',
    wifi: 'WiFi',
    isp: 'ISP',
    device: 'Device',
    general: 'General',
  };

  return (
    <Surface style={styles.card} elevation={1}>
      <View style={styles.cardInner}>
        <Pressable onPress={() => setExpanded(!expanded)}>
          <View style={styles.header}>
            <View style={styles.numberContainer}>
              <Text style={styles.number}>{index + 1}</Text>
            </View>
            <View style={styles.titleContainer}>
              <Text variant="titleSmall">{recommendation.title}</Text>
              <View style={styles.categoryBadgeContainer}>
                <View
                  style={[
                    styles.categoryBadge,
                    { backgroundColor: `${categoryColors[recommendation.category]}20` },
                  ]}
                >
                  <Text
                    variant="labelSmall"
                    style={{ color: categoryColors[recommendation.category] }}
                  >
                    {categoryLabels[recommendation.category]}
                  </Text>
                </View>
              </View>
            </View>
            <Text style={styles.expandIcon}>{expanded ? '-' : '+'}</Text>
          </View>
        </Pressable>

        {expanded && (
          <View style={styles.expandedContent}>
            <Divider style={styles.divider} />
            <Text
              variant="bodyMedium"
              style={[styles.description, { color: theme.colors.onSurfaceVariant }]}
            >
              {recommendation.description}
            </Text>

            {recommendation.steps && recommendation.steps.length > 0 && (
              <View style={styles.stepsContainer}>
                <Text variant="labelLarge" style={styles.stepsTitle}>
                  Steps:
                </Text>
                {recommendation.steps.map((step, stepIndex) => (
                  <View key={stepIndex} style={styles.stepRow}>
                    <Text style={styles.stepNumber}>{stepIndex + 1}.</Text>
                    <Text
                      variant="bodyMedium"
                      style={[styles.stepText, { color: theme.colors.onSurfaceVariant }]}
                    >
                      {step}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}
      </View>
    </Surface>
  );
}

interface RecommendationListProps {
  recommendations: Recommendation[];
  title?: string;
}

export function RecommendationList({
  recommendations,
  title = 'Recommended Actions',
}: RecommendationListProps) {
  const theme = useTheme();

  if (recommendations.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
          No recommendations needed - your connection looks good!
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text variant="titleMedium" style={styles.listTitle}>
        {title}
      </Text>
      <Text
        variant="bodySmall"
        style={[styles.subtitle, { color: theme.colors.onSurfaceVariant }]}
      >
        Tap each item to see detailed steps
      </Text>
      {recommendations.map((rec, index) => (
        <RecommendationCard key={rec.id} recommendation={rec} index={index} />
      ))}
    </View>
  );
}

interface IspContactCardProps {
  summary: string;
}

export function IspContactCard({ summary }: IspContactCardProps) {
  const theme = useTheme();
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    // In a real app, you'd use Clipboard API
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Surface style={styles.ispCard} elevation={1}>
      <View style={styles.ispCardInner}>
        <Text variant="titleSmall" style={styles.ispTitle}>
          ISP Contact Summary
        </Text>
        <Text
          variant="bodySmall"
          style={[styles.ispDescription, { color: theme.colors.onSurfaceVariant }]}
        >
          Share this with your internet provider when you call them:
        </Text>

        <View style={styles.summaryBox}>
          <Text variant="bodySmall" style={styles.summaryText}>
            {summary}
          </Text>
        </View>

        <Button
          mode="outlined"
          onPress={handleCopy}
          style={styles.copyButton}
          icon={copied ? 'check' : 'content-copy'}
        >
          {copied ? 'Copied!' : 'Copy to Clipboard'}
        </Button>
      </View>
    </Surface>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 16,
  },
  listTitle: {
    fontWeight: '600',
    marginBottom: 4,
  },
  subtitle: {
    marginBottom: 12,
  },
  card: {
    marginBottom: 8,
  },
  cardInner: {
    borderRadius: 12,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    gap: 12,
  },
  numberContainer: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#E3F2FD',
    justifyContent: 'center',
    alignItems: 'center',
  },
  number: {
    color: '#1976D2',
    fontWeight: 'bold',
  },
  titleContainer: {
    flex: 1,
    gap: 4,
  },
  categoryBadgeContainer: {
    flexDirection: 'row',
  },
  categoryBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  expandIcon: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#666',
  },
  expandedContent: {
    paddingHorizontal: 12,
    paddingBottom: 12,
  },
  divider: {
    marginBottom: 12,
  },
  description: {
    lineHeight: 22,
  },
  stepsContainer: {
    marginTop: 12,
    gap: 8,
  },
  stepsTitle: {
    marginBottom: 4,
  },
  stepRow: {
    flexDirection: 'row',
    gap: 8,
  },
  stepNumber: {
    fontWeight: 'bold',
    minWidth: 20,
  },
  stepText: {
    flex: 1,
    lineHeight: 22,
  },
  emptyContainer: {
    padding: 16,
    alignItems: 'center',
  },
  ispCard: {
    marginTop: 16,
  },
  ispCardInner: {
    borderRadius: 12,
    padding: 16,
    overflow: 'hidden',
  },
  ispTitle: {
    fontWeight: '600',
    marginBottom: 4,
  },
  ispDescription: {
    marginBottom: 12,
  },
  summaryBox: {
    backgroundColor: '#F5F5F5',
    borderRadius: 8,
    padding: 12,
  },
  summaryText: {
    fontFamily: 'monospace',
    lineHeight: 20,
  },
  copyButton: {
    marginTop: 12,
  },
});
