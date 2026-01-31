import React, { useEffect, useState, useCallback } from 'react';
import { View, StyleSheet, FlatList, RefreshControl, ScrollView, Alert } from 'react-native';
import { Text, Surface, useTheme, Button, ActivityIndicator, Chip, SegmentedButtons, IconButton, Menu } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppStore } from '@/lib/store';
import { getTestHistory } from '@/services/supabase';
import { getLocalTestResults } from '@/services/localStorage';
import { getQualityLevel } from '@/services/diagnostics';
import { HealthScore } from '@/components';
import { TrendChart } from '@/components/TrendChart';
import { TimeOfDayChart } from '@/components/TimeOfDayChart';
import { useTrends } from '@/hooks/useTrends';
import { exportAndShare, generateReport } from '@/services/exportService';
import type { TestResult } from '@/types';

type ViewMode = 'list' | 'trends';

export default function HistoryScreen() {
  const theme = useTheme();
  const { testHistory, setTestHistory, historyLoading, setHistoryLoading } = useAppStore();
  const [selectedTest, setSelectedTest] = useState<TestResult | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [menuVisible, setMenuVisible] = useState(false);
  const [exporting, setExporting] = useState(false);

  const { trend, timeOfDayPatterns, scoreHistory, isLoading: trendsLoading, refresh: refreshTrends, changePeriod, period } = useTrends('30d');

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      // Try local storage first, then fall back to Supabase
      const localHistory = await getLocalTestResults(50);
      if (localHistory.length > 0) {
        setTestHistory(localHistory);
      } else {
        const history = await getTestHistory(50);
        setTestHistory(history);
      }
    } catch (error) {
      console.error('Error loading history:', error);
      // Try local storage as fallback
      try {
        const localHistory = await getLocalTestResults(50);
        setTestHistory(localHistory);
      } catch (localError) {
        console.error('Error loading local history:', localError);
      }
    } finally {
      setHistoryLoading(false);
    }
  }, [setTestHistory, setHistoryLoading]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const handleExport = async (format: 'csv' | 'json') => {
    setMenuVisible(false);
    setExporting(true);
    try {
      const days = period === '7d' ? 7 : period === '30d' ? 30 : 90;
      await exportAndShare(format, days);
    } catch (error) {
      Alert.alert(
        'Export Failed',
        error instanceof Error ? error.message : 'Failed to export data'
      );
    } finally {
      setExporting(false);
    }
  };

  const handleShareReport = async () => {
    setMenuVisible(false);
    setExporting(true);
    try {
      const days = period === '7d' ? 7 : period === '30d' ? 30 : 90;
      const report = await generateReport(days);
      Alert.alert('Network Report', report, [{ text: 'OK' }]);
    } catch (error) {
      Alert.alert(
        'Report Failed',
        error instanceof Error ? error.message : 'Failed to generate report'
      );
    } finally {
      setExporting(false);
    }
  };

  const renderItem = ({ item }: { item: TestResult }) => (
    <HistoryItem
      test={item}
      onPress={() => setSelectedTest(selectedTest?.id === item.id ? null : item)}
      isExpanded={selectedTest?.id === item.id}
    />
  );

  const renderEmpty = () => (
    <View style={styles.emptyContainer}>
      <Text style={styles.emptyIcon}>📊</Text>
      <Text variant="titleMedium" style={styles.emptyTitle}>
        No Test History
      </Text>
      <Text
        variant="bodyMedium"
        style={[styles.emptySubtitle, { color: theme.colors.onSurfaceVariant }]}
      >
        Run your first diagnostic test to start building your history
      </Text>
    </View>
  );

  const renderTrendsView = () => (
    <ScrollView
      style={styles.trendsContainer}
      refreshControl={
        <RefreshControl
          refreshing={trendsLoading}
          onRefresh={refreshTrends}
          colors={[theme.colors.primary]}
        />
      }
    >
      {/* Period Selector */}
      <View style={styles.periodSelector}>
        <SegmentedButtons
          value={period}
          onValueChange={(value) => changePeriod(value as '7d' | '30d' | '90d')}
          buttons={[
            { value: '7d', label: '7 Days' },
            { value: '30d', label: '30 Days' },
            { value: '90d', label: '90 Days' },
          ]}
          style={styles.segmentedButtons}
        />
      </View>

      {/* Trend Summary */}
      {trend && (
        <Surface style={styles.trendSummary} elevation={1}>
          <View style={styles.trendSummaryInner}>
            <View style={styles.trendRow}>
              <View style={styles.trendItem}>
                <Text variant="headlineMedium" style={{ color: theme.colors.primary }}>
                  {trend.averageScore}
                </Text>
                <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                  Avg Score
                </Text>
              </View>
              <View style={styles.trendItem}>
                <Text
                  variant="headlineMedium"
                  style={{
                    color:
                      trend.direction === 'improving'
                        ? '#4CAF50'
                        : trend.direction === 'degrading'
                        ? '#F44336'
                        : theme.colors.primary,
                  }}
                >
                  {trend.direction === 'improving' ? '+' : trend.direction === 'degrading' ? '' : ''}
                  {trend.scoreChange}
                </Text>
                <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                  Change
                </Text>
              </View>
              <View style={styles.trendItem}>
                <Text variant="headlineMedium" style={{ color: theme.colors.primary }}>
                  {trend.testCount}
                </Text>
                <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                  Tests
                </Text>
              </View>
            </View>
            <View style={styles.trendDirection}>
              <Chip
                icon={
                  trend.direction === 'improving'
                    ? 'trending-up'
                    : trend.direction === 'degrading'
                    ? 'trending-down'
                    : 'minus'
                }
                style={{
                  backgroundColor:
                    trend.direction === 'improving'
                      ? '#E8F5E9'
                      : trend.direction === 'degrading'
                      ? '#FFEBEE'
                      : '#E3F2FD',
                }}
              >
                {trend.direction === 'improving'
                  ? 'Improving'
                  : trend.direction === 'degrading'
                  ? 'Degrading'
                  : 'Stable'}
              </Chip>
            </View>
          </View>
        </Surface>
      )}

      {/* Score History Chart */}
      <Surface style={styles.chartCard} elevation={1}>
        <View style={styles.chartCardInner}>
          <TrendChart
            data={scoreHistory}
            isLoading={trendsLoading}
            title="Quality Score Over Time"
          />
        </View>
      </Surface>

      {/* Time of Day Chart */}
      <Surface style={styles.chartCard} elevation={1}>
        <View style={styles.chartCardInner}>
          <TimeOfDayChart
            data={timeOfDayPatterns}
            title="Performance by Time of Day"
          />
        </View>
      </Surface>

      {/* Common Issues */}
      {trend && trend.commonIssues.length > 0 && (
        <Surface style={styles.issuesCard} elevation={1}>
          <View style={styles.issuesCardInner}>
            <Text variant="titleSmall" style={styles.cardTitle}>
              Most Common Issues
            </Text>
            <View style={styles.issuesList}>
              {trend.commonIssues.slice(0, 5).map((issue, index) => (
                <View key={issue.type} style={styles.issueRow}>
                  <Text variant="bodyMedium">{index + 1}. {issue.type.replace(/_/g, ' ')}</Text>
                  <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                    {issue.percentage}%
                  </Text>
                </View>
              ))}
            </View>
          </View>
        </Surface>
      )}

      <View style={styles.bottomPadding} />
    </ScrollView>
  );

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      {/* View Mode Toggle and Export */}
      <View style={styles.headerRow}>
        <SegmentedButtons
          value={viewMode}
          onValueChange={(value) => setViewMode(value as ViewMode)}
          buttons={[
            { value: 'list', label: 'History', icon: 'format-list-bulleted' },
            { value: 'trends', label: 'Trends', icon: 'chart-line' },
          ]}
          style={styles.viewToggle}
        />
        <Menu
          visible={menuVisible}
          onDismiss={() => setMenuVisible(false)}
          anchor={
            <IconButton
              icon="export-variant"
              onPress={() => setMenuVisible(true)}
              disabled={exporting}
            />
          }
        >
          <Menu.Item onPress={() => handleExport('csv')} title="Export CSV" leadingIcon="file-delimited" />
          <Menu.Item onPress={() => handleExport('json')} title="Export JSON" leadingIcon="code-json" />
          <Menu.Item onPress={handleShareReport} title="View Report" leadingIcon="file-document" />
        </Menu>
      </View>

      {viewMode === 'trends' ? (
        renderTrendsView()
      ) : (
        <>
          {/* Stats Summary */}
          {testHistory.length > 0 && <HistoryStats tests={testHistory} />}

          {/* List */}
          <FlatList
            data={testHistory}
            renderItem={renderItem}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={renderEmpty}
            refreshControl={
              <RefreshControl
                refreshing={historyLoading}
                onRefresh={loadHistory}
                colors={[theme.colors.primary]}
              />
            }
            ItemSeparatorComponent={() => <View style={styles.separator} />}
          />
        </>
      )}
    </SafeAreaView>
  );
}

interface HistoryStatsProps {
  tests: TestResult[];
}

function HistoryStats({ tests }: HistoryStatsProps) {
  const theme = useTheme();

  const avgScore =
    tests.length > 0
      ? Math.round(tests.reduce((sum, t) => sum + t.qualityScore, 0) / tests.length)
      : 0;

  const wifiTests = tests.filter((t) => t.connectionType === 'wifi').length;
  const cellularTests = tests.filter((t) => t.connectionType === 'cellular').length;

  // Calculate trend (last 5 vs previous 5)
  let trend: 'up' | 'down' | 'stable' = 'stable';
  if (tests.length >= 10) {
    const recent = tests.slice(0, 5);
    const previous = tests.slice(5, 10);
    const recentAvg = recent.reduce((sum, t) => sum + t.qualityScore, 0) / 5;
    const previousAvg = previous.reduce((sum, t) => sum + t.qualityScore, 0) / 5;
    if (recentAvg > previousAvg + 5) trend = 'up';
    else if (recentAvg < previousAvg - 5) trend = 'down';
  }

  return (
    <Surface style={styles.statsCard} elevation={1}>
      <View style={styles.statsCardInner}>
        <View style={styles.statsRow}>
          <View style={styles.statItem}>
            <Text variant="headlineMedium" style={{ color: theme.colors.primary }}>
              {avgScore}
            </Text>
            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
              Avg Score
            </Text>
          </View>
          <View style={styles.statItem}>
            <Text variant="headlineMedium" style={{ color: theme.colors.primary }}>
              {tests.length}
            </Text>
            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
              Total Tests
            </Text>
          </View>
          <View style={styles.statItem}>
            <Text variant="headlineMedium" style={{ color: theme.colors.primary }}>
              {trend === 'up' ? '📈' : trend === 'down' ? '📉' : '➡️'}
            </Text>
            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
              Trend
            </Text>
          </View>
        </View>
        <View style={styles.chipRow}>
          <Chip icon="wifi" style={styles.chip}>
            {wifiTests} WiFi
          </Chip>
          <Chip icon="cellphone" style={styles.chip}>
            {cellularTests} Cellular
          </Chip>
        </View>
      </View>
    </Surface>
  );
}

interface HistoryItemProps {
  test: TestResult;
  onPress: () => void;
  isExpanded: boolean;
}

function HistoryItem({ test, onPress, isExpanded }: HistoryItemProps) {
  const theme = useTheme();
  const date = new Date(test.timestamp);
  const qualityLevel = getQualityLevel(test.qualityScore);

  const formattedDate = date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

  const formattedTime = date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });

  return (
    <Surface style={styles.historyItem} elevation={1}>
      <View style={styles.historyItemWrapper}>
        <Button
          mode="text"
          onPress={onPress}
          contentStyle={styles.historyItemContent}
          style={styles.historyItemButton}
        >
          <View style={styles.historyItemInner}>
          {/* Main Row */}
          <View style={styles.historyItemRow}>
            <View style={styles.historyItemLeft}>
              <Text variant="titleSmall">{formattedDate}</Text>
              <Text
                variant="bodySmall"
                style={{ color: theme.colors.onSurfaceVariant }}
              >
                {formattedTime} • {test.connectionType}
              </Text>
            </View>
            <View style={styles.historyItemRight}>
              <View
                style={[
                  styles.scoreBadge,
                  { backgroundColor: `${qualityLevel.color}20` },
                ]}
              >
                <Text
                  style={[styles.scoreBadgeText, { color: qualityLevel.color }]}
                >
                  {test.qualityScore}
                </Text>
              </View>
              <Text style={styles.expandIcon}>{isExpanded ? '▲' : '▼'}</Text>
            </View>
          </View>

          {/* Expanded Content */}
          {isExpanded && (
            <View style={styles.expandedContent}>
              <View style={styles.metricGrid}>
                <MetricCell
                  label="Download"
                  value={test.metrics.downloadSpeed?.toFixed(1) ?? '--'}
                  unit="Mbps"
                />
                <MetricCell
                  label="Upload"
                  value={test.metrics.uploadSpeed?.toFixed(1) ?? '--'}
                  unit="Mbps"
                />
                <MetricCell
                  label="Latency"
                  value={test.metrics.latencyInternet?.toString() ?? '--'}
                  unit="ms"
                />
                <MetricCell
                  label="Packet Loss"
                  value={test.metrics.packetLoss?.toFixed(1) ?? '--'}
                  unit="%"
                />
              </View>

              {test.issuesDetected.length > 0 && (
                <View style={styles.issuesSection}>
                  <Text
                    variant="labelSmall"
                    style={{ color: theme.colors.onSurfaceVariant }}
                  >
                    Issues detected:
                  </Text>
                  <View style={styles.issueChips}>
                    {test.issuesDetected.map((issue, i) => (
                      <Chip
                        key={i}
                        style={[
                          styles.issueChip,
                          {
                            backgroundColor:
                              issue.severity === 'high'
                                ? '#FFEBEE'
                                : issue.severity === 'medium'
                                ? '#FFF8E1'
                                : '#E3F2FD',
                          },
                        ]}
                        textStyle={{ fontSize: 11 }}
                      >
                        {issue.title}
                      </Chip>
                    ))}
                  </View>
                </View>
              )}
            </View>
          )}
          </View>
        </Button>
      </View>
    </Surface>
  );
}

interface MetricCellProps {
  label: string;
  value: string;
  unit: string;
}

function MetricCell({ label, value, unit }: MetricCellProps) {
  const theme = useTheme();

  return (
    <View style={styles.metricCell}>
      <Text variant="titleSmall">
        {value} <Text variant="bodySmall">{unit}</Text>
      </Text>
      <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F5F5',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 4,
    gap: 8,
  },
  viewToggle: {
    flex: 1,
  },
  listContent: {
    padding: 16,
    flexGrow: 1,
  },
  separator: {
    height: 8,
  },
  trendsContainer: {
    flex: 1,
  },
  periodSelector: {
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  segmentedButtons: {
    marginBottom: 8,
  },
  trendSummary: {
    margin: 16,
    marginTop: 8,
  },
  trendSummaryInner: {
    borderRadius: 16,
    padding: 16,
    overflow: 'hidden',
  },
  trendRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  trendItem: {
    alignItems: 'center',
  },
  trendDirection: {
    alignItems: 'center',
    marginTop: 12,
  },
  chartCard: {
    margin: 16,
    marginTop: 0,
  },
  chartCardInner: {
    borderRadius: 16,
    padding: 16,
    overflow: 'hidden',
  },
  issuesCard: {
    margin: 16,
    marginTop: 0,
  },
  issuesCardInner: {
    borderRadius: 16,
    padding: 16,
    overflow: 'hidden',
  },
  cardTitle: {
    fontWeight: '600',
    marginBottom: 12,
  },
  issuesList: {
    gap: 8,
  },
  issueRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  bottomPadding: {
    height: 32,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 64,
  },
  emptyIcon: {
    fontSize: 64,
    marginBottom: 16,
  },
  emptyTitle: {
    fontWeight: '600',
    marginBottom: 8,
  },
  emptySubtitle: {
    textAlign: 'center',
    paddingHorizontal: 32,
  },
  statsCard: {
    margin: 16,
    marginBottom: 0,
  },
  statsCardInner: {
    borderRadius: 16,
    padding: 16,
    overflow: 'hidden',
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  statItem: {
    alignItems: 'center',
  },
  chipRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    marginTop: 12,
  },
  chip: {
    backgroundColor: '#E3F2FD',
  },
  historyItem: {
  },
  historyItemWrapper: {
    borderRadius: 12,
    overflow: 'hidden',
  },
  historyItemButton: {
    borderRadius: 12,
  },
  historyItemContent: {
    padding: 0,
  },
  historyItemInner: {
    padding: 12,
    width: '100%',
  },
  historyItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  historyItemLeft: {
    gap: 2,
  },
  historyItemRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  scoreBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  scoreBadgeText: {
    fontWeight: 'bold',
    fontSize: 16,
  },
  expandIcon: {
    fontSize: 12,
    color: '#666',
  },
  expandedContent: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E0E0E0',
  },
  metricGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  metricCell: {
    width: '50%',
    paddingVertical: 8,
  },
  issuesSection: {
    marginTop: 12,
    gap: 8,
  },
  issueChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  issueChip: {
    height: 28,
  },
});
