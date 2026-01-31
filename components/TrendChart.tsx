import React from 'react';
import { View, StyleSheet, Dimensions } from 'react-native';
import { Text, useTheme, ActivityIndicator } from 'react-native-paper';
import { LineChart } from 'react-native-chart-kit';

interface TrendChartProps {
  data: { date: string; score: number; testCount: number }[];
  isLoading?: boolean;
  title?: string;
  height?: number;
}

const screenWidth = Dimensions.get('window').width;

export function TrendChart({
  data,
  isLoading = false,
  title = 'Quality Score Over Time',
  height = 220,
}: TrendChartProps) {
  const theme = useTheme();

  if (isLoading) {
    return (
      <View style={[styles.container, styles.loadingContainer, { height }]}>
        <ActivityIndicator size="small" color={theme.colors.primary} />
        <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant, marginTop: 8 }}>
          Loading chart data...
        </Text>
      </View>
    );
  }

  if (data.length < 2) {
    return (
      <View style={[styles.container, styles.emptyContainer, { height }]}>
        <Text variant="titleMedium" style={{ color: theme.colors.onSurfaceVariant }}>
          Not enough data
        </Text>
        <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant, marginTop: 4 }}>
          Run more tests to see trends
        </Text>
      </View>
    );
  }

  // Prepare chart data
  const chartWidth = screenWidth - 48; // Account for padding

  // Limit labels to avoid overcrowding
  const maxLabels = 6;
  const labelInterval = Math.ceil(data.length / maxLabels);

  const labels = data.map((d, i) => {
    if (i % labelInterval === 0 || i === data.length - 1) {
      // Format date as MM/DD
      const date = new Date(d.date);
      return `${date.getMonth() + 1}/${date.getDate()}`;
    }
    return '';
  });

  const chartData = {
    labels,
    datasets: [
      {
        data: data.map((d) => d.score),
        color: (opacity = 1) => `rgba(33, 150, 243, ${opacity})`, // Blue
        strokeWidth: 2,
      },
    ],
  };

  // Calculate average for reference line
  const avgScore = Math.round(
    data.reduce((sum, d) => sum + d.score, 0) / data.length
  );

  return (
    <View style={styles.container}>
      {title && (
        <Text variant="titleSmall" style={styles.title}>
          {title}
        </Text>
      )}

      <LineChart
        data={chartData}
        width={chartWidth}
        height={height}
        yAxisSuffix=""
        yAxisInterval={1}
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
          propsForDots: {
            r: '4',
            strokeWidth: '2',
            stroke: theme.colors.primary,
          },
          propsForBackgroundLines: {
            strokeDasharray: '',
            stroke: '#E0E0E0',
            strokeWidth: 1,
          },
        }}
        bezier
        style={styles.chart}
        fromZero
        segments={4}
      />

      <View style={styles.statsRow}>
        <View style={styles.statItem}>
          <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant }}>
            Average
          </Text>
          <Text variant="titleMedium" style={{ color: theme.colors.primary }}>
            {avgScore}
          </Text>
        </View>
        <View style={styles.statItem}>
          <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant }}>
            Tests
          </Text>
          <Text variant="titleMedium" style={{ color: theme.colors.primary }}>
            {data.reduce((sum, d) => sum + d.testCount, 0)}
          </Text>
        </View>
        <View style={styles.statItem}>
          <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant }}>
            Latest
          </Text>
          <Text variant="titleMedium" style={{ color: theme.colors.primary }}>
            {data[data.length - 1]?.score ?? '-'}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingVertical: 8,
  },
  loadingContainer: {
    justifyContent: 'center',
    alignItems: 'center',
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
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#E0E0E0',
    marginTop: 8,
  },
  statItem: {
    alignItems: 'center',
  },
});

export default TrendChart;
