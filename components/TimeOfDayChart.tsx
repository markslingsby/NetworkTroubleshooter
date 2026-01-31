import React from 'react';
import { View, StyleSheet, Dimensions, ScrollView } from 'react-native';
import { Text, useTheme, Surface } from 'react-native-paper';
import { BarChart } from 'react-native-chart-kit';
import type { TimeOfDayPattern } from '@/types';

interface TimeOfDayChartProps {
  data: TimeOfDayPattern[];
  title?: string;
  height?: number;
}

const screenWidth = Dimensions.get('window').width;

export function TimeOfDayChart({
  data,
  title = 'Performance by Time of Day',
  height = 220,
}: TimeOfDayChartProps) {
  const theme = useTheme();

  // Filter to hours with data and group into time blocks
  const timeBlocks = [
    { label: '12am-4am', start: 0, end: 4 },
    { label: '4am-8am', start: 4, end: 8 },
    { label: '8am-12pm', start: 8, end: 12 },
    { label: '12pm-4pm', start: 12, end: 16 },
    { label: '4pm-8pm', start: 16, end: 20 },
    { label: '8pm-12am', start: 20, end: 24 },
  ];

  const blockData = timeBlocks.map((block) => {
    const hoursInBlock = data.filter((d) => d.hour >= block.start && d.hour < block.end);
    const totalTests = hoursInBlock.reduce((sum, h) => sum + h.testCount, 0);

    if (totalTests === 0) {
      return { ...block, avgScore: 0, testCount: 0 };
    }

    const weightedSum = hoursInBlock.reduce(
      (sum, h) => sum + h.averageScore * h.testCount,
      0
    );

    return {
      ...block,
      avgScore: Math.round(weightedSum / totalTests),
      testCount: totalTests,
    };
  });

  const hasData = blockData.some((b) => b.testCount > 0);

  if (!hasData) {
    return (
      <View style={[styles.container, styles.emptyContainer, { height }]}>
        <Text variant="titleMedium" style={{ color: theme.colors.onSurfaceVariant }}>
          No time-of-day data yet
        </Text>
        <Text
          variant="bodySmall"
          style={{ color: theme.colors.onSurfaceVariant, marginTop: 4 }}
        >
          Run tests at different times to see patterns
        </Text>
      </View>
    );
  }

  // Find best and worst time blocks
  const blocksWithData = blockData.filter((b) => b.testCount > 0);
  const bestBlock = blocksWithData.reduce((best, b) =>
    b.avgScore > best.avgScore ? b : best
  );
  const worstBlock = blocksWithData.reduce((worst, b) =>
    b.avgScore < worst.avgScore ? b : worst
  );

  const chartWidth = screenWidth - 48;

  const chartData = {
    labels: blockData.map((b) => b.label.split('-')[0].replace('am', 'a').replace('pm', 'p')),
    datasets: [
      {
        data: blockData.map((b) => b.avgScore || 0),
      },
    ],
  };

  // Color function based on score
  const getBarColor = (score: number) => {
    if (score >= 80) return '#4CAF50'; // Green
    if (score >= 50) return '#FFC107'; // Yellow
    return '#F44336'; // Red
  };

  return (
    <View style={styles.container}>
      {title && (
        <Text variant="titleSmall" style={styles.title}>
          {title}
        </Text>
      )}

      <BarChart
        data={chartData}
        width={chartWidth}
        height={height}
        yAxisLabel=""
        yAxisSuffix=""
        chartConfig={{
          backgroundColor: theme.colors.surface,
          backgroundGradientFrom: theme.colors.surface,
          backgroundGradientTo: theme.colors.surface,
          decimalPlaces: 0,
          color: (opacity = 1) => `rgba(33, 150, 243, ${opacity})`,
          labelColor: (opacity = 1) => `rgba(0, 0, 0, ${opacity * 0.6})`,
          style: {
            borderRadius: 16,
          },
          propsForBackgroundLines: {
            strokeDasharray: '',
            stroke: '#E0E0E0',
            strokeWidth: 1,
          },
          barPercentage: 0.6,
        }}
        style={styles.chart}
        fromZero
        showValuesOnTopOfBars
      />

      {/* Best/Worst Time Summary */}
      <View style={styles.summaryRow}>
        <Surface style={[styles.summaryCard, { backgroundColor: '#E8F5E9' }]} elevation={1}>
          <View style={styles.summaryCardInner}>
            <Text variant="labelSmall" style={{ color: '#2E7D32' }}>
              Best Time
            </Text>
            <Text variant="titleSmall" style={{ color: '#2E7D32', fontWeight: '600' }}>
              {bestBlock.label}
            </Text>
            <Text variant="bodySmall" style={{ color: '#2E7D32' }}>
              Score: {bestBlock.avgScore}
            </Text>
          </View>
        </Surface>

        <Surface style={[styles.summaryCard, { backgroundColor: '#FFEBEE' }]} elevation={1}>
          <View style={styles.summaryCardInner}>
            <Text variant="labelSmall" style={{ color: '#C62828' }}>
              Avoid
            </Text>
            <Text variant="titleSmall" style={{ color: '#C62828', fontWeight: '600' }}>
              {worstBlock.label}
            </Text>
            <Text variant="bodySmall" style={{ color: '#C62828' }}>
              Score: {worstBlock.avgScore}
            </Text>
          </View>
        </Surface>
      </View>

      {/* Hour Details */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.hoursScroll}>
        {data
          .filter((h) => h.testCount > 0)
          .sort((a, b) => b.averageScore - a.averageScore)
          .slice(0, 8)
          .map((hour) => (
            <Surface key={hour.hour} style={styles.hourCard} elevation={1}>
              <View style={styles.hourCardInner}>
                <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant }}>
                  {formatHour(hour.hour)}
                </Text>
                <Text
                  variant="titleMedium"
                  style={{ color: getBarColor(hour.averageScore), fontWeight: '600' }}
                >
                  {hour.averageScore}
                </Text>
                <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                  {hour.testCount} test{hour.testCount !== 1 ? 's' : ''}
                </Text>
              </View>
            </Surface>
          ))}
      </ScrollView>
    </View>
  );
}

function formatHour(hour: number): string {
  if (hour === 0) return '12am';
  if (hour === 12) return '12pm';
  if (hour < 12) return `${hour}am`;
  return `${hour - 12}pm`;
}

const styles = StyleSheet.create({
  container: {
    paddingVertical: 8,
  },
  emptyContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F5F5F5',
    borderRadius: 12,
    marginHorizontal: 8,
  },
  title: {
    marginBottom: 8,
    paddingHorizontal: 8,
    fontWeight: '600',
  },
  chart: {
    marginVertical: 8,
    borderRadius: 16,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 8,
    paddingHorizontal: 8,
  },
  summaryCard: {
    flex: 1,
  },
  summaryCardInner: {
    padding: 12,
    borderRadius: 12,
    alignItems: 'center',
    overflow: 'hidden',
  },
  hoursScroll: {
    marginTop: 12,
    paddingLeft: 8,
  },
  hourCard: {
    marginRight: 8,
    minWidth: 70,
  },
  hourCardInner: {
    padding: 12,
    borderRadius: 12,
    alignItems: 'center',
    overflow: 'hidden',
  },
});

export default TimeOfDayChart;
