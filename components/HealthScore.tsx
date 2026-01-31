import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Text, Surface, useTheme } from 'react-native-paper';
import { getQualityLevel } from '@/services/diagnostics';

interface HealthScoreProps {
  score: number;
  showLabel?: boolean;
  size?: 'small' | 'medium' | 'large';
}

export function HealthScore({ score, showLabel = true, size = 'large' }: HealthScoreProps) {
  const theme = useTheme();
  const qualityLevel = getQualityLevel(score);

  const dimensions = {
    small: { outer: 80, inner: 60, fontSize: 20, labelSize: 10 },
    medium: { outer: 120, inner: 96, fontSize: 32, labelSize: 12 },
    large: { outer: 160, inner: 128, fontSize: 48, labelSize: 14 },
  }[size];

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.scoreCircle,
          {
            width: dimensions.outer,
            height: dimensions.outer,
            borderRadius: dimensions.outer / 2,
            borderColor: qualityLevel.color,
          },
        ]}
      >
        <View
          style={[
            styles.innerCircle,
            {
              width: dimensions.inner,
              height: dimensions.inner,
              borderRadius: dimensions.inner / 2,
              backgroundColor: `${qualityLevel.color}15`,
            },
          ]}
        >
          <Text
            style={[
              styles.scoreText,
              { fontSize: dimensions.fontSize, color: qualityLevel.color },
            ]}
          >
            {score}
          </Text>
        </View>
      </View>

      {showLabel && (
        <View style={styles.labelContainer}>
          <Text
            variant="titleMedium"
            style={[styles.levelLabel, { color: qualityLevel.color }]}
          >
            {qualityLevel.emoji} {qualityLevel.label}
          </Text>
        </View>
      )}
    </View>
  );
}

interface HealthScoreCardProps {
  score: number;
  diagnosis?: string;
}

export function HealthScoreCard({ score, diagnosis }: HealthScoreCardProps) {
  const theme = useTheme();
  const qualityLevel = getQualityLevel(score);

  return (
    <Surface style={styles.card} elevation={1}>
      <View style={styles.cardInner}>
        <View style={styles.cardContent}>
          <HealthScore score={score} showLabel={true} size="large" />
          {diagnosis && (
            <Text
              variant="bodyMedium"
              style={[styles.diagnosis, { color: theme.colors.onSurfaceVariant }]}
            >
              {diagnosis}
            </Text>
          )}
        </View>
      </View>
    </Surface>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
  },
  scoreCircle: {
    borderWidth: 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  innerCircle: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  scoreText: {
    fontWeight: 'bold',
  },
  labelContainer: {
    marginTop: 16,
    alignItems: 'center',
  },
  levelLabel: {
    fontWeight: '600',
    textAlign: 'center',
  },
  card: {
    marginVertical: 8,
  },
  cardInner: {
    borderRadius: 16,
    padding: 24,
    overflow: 'hidden',
  },
  cardContent: {
    alignItems: 'center',
  },
  diagnosis: {
    marginTop: 16,
    textAlign: 'center',
    lineHeight: 22,
  },
});
