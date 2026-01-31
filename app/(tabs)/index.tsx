import React, { useEffect, useCallback } from 'react';
import { View, StyleSheet, ScrollView, RefreshControl } from 'react-native';
import { Text, Surface, Button, useTheme } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useAuth } from '@/hooks/useAuth';
import { useQuickCheck } from '@/hooks/useNetworkInfo';
import { useAppStore } from '@/lib/store';
import { HealthScore, ConnectionStatus } from '@/components';

export default function HomeScreen() {
  const theme = useTheme();
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const { result: quickCheck, isLoading: quickCheckLoading, refresh } = useQuickCheck();
  const { currentTest, testHistory, setCurrentTest, setTestProgress } = useAppStore();

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      router.replace('/(auth)/login');
    }
  }, [authLoading, isAuthenticated]);

  const latestScore = currentTest?.qualityScore ?? testHistory[0]?.qualityScore;

  // Navigate to test screen and reset state to start fresh
  const goToNewTest = useCallback(() => {
    // Reset test state so the test screen shows the start button
    setCurrentTest(null);
    setTestProgress({
      stage: 'idle',
      progress: 0,
      currentTest: '',
      completed: [],
    });
    router.push('/(tabs)/test');
  }, [setCurrentTest, setTestProgress]);

  if (authLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <Text>Loading...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={quickCheckLoading}
            onRefresh={refresh}
            colors={[theme.colors.primary]}
          />
        }
      >
        {/* Welcome Section */}
        <View style={styles.welcomeSection}>
          <Text variant="headlineSmall" style={styles.welcomeText}>
            Welcome{user?.displayName ? `, ${user.displayName.split(' ')[0]}` : ''}!
          </Text>
          <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
            Pull down to refresh your connection status
          </Text>
        </View>

        {/* Connection Status */}
        {quickCheck && (
          <ConnectionStatus
            type={quickCheck.connectionType}
            isConnected={quickCheck.isConnected}
          />
        )}

        {/* Latest Score Card */}
        {latestScore !== undefined ? (
          <Surface style={styles.scoreCard} elevation={1}>
            <View style={styles.scoreCardInner}>
              <Text variant="titleMedium" style={styles.cardTitle}>
                Your Connection Health
              </Text>
              <HealthScore score={latestScore} size="medium" />
              <Button
                mode="contained"
                onPress={goToNewTest}
                style={styles.testButton}
              >
                Run New Test
              </Button>
            </View>
          </Surface>
        ) : (
          <Surface style={styles.noTestCard} elevation={1}>
            <View style={styles.noTestCardInner}>
              <Text style={styles.noTestIcon}>📡</Text>
              <Text variant="titleMedium" style={styles.noTestTitle}>
                No Tests Yet
              </Text>
              <Text
                variant="bodyMedium"
                style={[styles.noTestSubtitle, { color: theme.colors.onSurfaceVariant }]}
              >
                Run your first diagnostic test to see your connection health
              </Text>
              <Button
                mode="contained"
                onPress={goToNewTest}
                style={styles.testButton}
              >
                Start First Test
              </Button>
            </View>
          </Surface>
        )}

        {/* Quick Actions */}
        <View style={styles.quickActions}>
          <Text variant="titleMedium" style={styles.sectionTitle}>
            Quick Actions
          </Text>
          <View style={styles.actionGrid}>
            <ActionCard
              emoji="📡"
              title="Full Test"
              subtitle="Complete diagnostic"
              onPress={goToNewTest}
            />
            <ActionCard
              emoji="📊"
              title="History"
              subtitle="Past results"
              onPress={() => router.push('/(tabs)/history')}
            />
            <ActionCard
              emoji="🔴"
              title="Report Outage"
              subtitle="WiFi down?"
              onPress={() => {
                // Would open outage report modal
              }}
            />
            <ActionCard
              emoji="💡"
              title="Tips"
              subtitle="Improve WiFi"
              onPress={() => {
                // Would open tips screen
              }}
            />
          </View>
        </View>

        {/* Recent Tests */}
        {testHistory.length > 0 && (
          <View style={styles.recentSection}>
            <Text variant="titleMedium" style={styles.sectionTitle}>
              Recent Tests
            </Text>
            {testHistory.slice(0, 3).map((test) => (
              <RecentTestItem key={test.id} test={test} />
            ))}
            {testHistory.length > 3 && (
              <Button
                mode="text"
                onPress={() => router.push('/(tabs)/history')}
              >
                View All History
              </Button>
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

interface ActionCardProps {
  emoji: string;
  title: string;
  subtitle: string;
  onPress: () => void;
}

function ActionCard({ emoji, title, subtitle, onPress }: ActionCardProps) {
  const theme = useTheme();

  return (
    <Surface style={styles.actionCard} elevation={1}>
      <View style={styles.actionCardWrapper}>
        <Button
          mode="text"
          onPress={onPress}
          contentStyle={styles.actionCardContent}
          style={styles.actionCardButton}
        >
          <View style={styles.actionCardInner}>
            <Text style={styles.actionEmoji}>{emoji}</Text>
            <Text variant="labelLarge">{title}</Text>
            <Text
              variant="bodySmall"
              style={{ color: theme.colors.onSurfaceVariant }}
            >
              {subtitle}
            </Text>
          </View>
        </Button>
      </View>
    </Surface>
  );
}

interface RecentTestItemProps {
  test: {
    id: string;
    timestamp: string;
    qualityScore: number;
    connectionType: string;
  };
}

function RecentTestItem({ test }: RecentTestItemProps) {
  const theme = useTheme();
  const date = new Date(test.timestamp);
  const formattedDate = date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

  const scoreColor =
    test.qualityScore >= 80
      ? '#4CAF50'
      : test.qualityScore >= 50
      ? '#FFC107'
      : '#F44336';

  return (
    <Surface style={styles.recentItem} elevation={1}>
      <View style={styles.recentItemInner}>
        <View style={styles.recentItemContent}>
          <View>
            <Text variant="bodyMedium">{formattedDate}</Text>
            <Text
              variant="bodySmall"
              style={{ color: theme.colors.onSurfaceVariant }}
            >
              {test.connectionType.charAt(0).toUpperCase() + test.connectionType.slice(1)}
            </Text>
          </View>
          <View style={[styles.scoreBadge, { backgroundColor: `${scoreColor}20` }]}>
            <Text style={[styles.scoreBadgeText, { color: scoreColor }]}>
              {test.qualityScore}
            </Text>
          </View>
        </View>
      </View>
    </Surface>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F5F5',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollView: {
    flex: 1,
  },
  content: {
    padding: 16,
    gap: 16,
  },
  welcomeSection: {
    marginBottom: 8,
  },
  welcomeText: {
    fontWeight: 'bold',
    marginBottom: 4,
  },
  scoreCard: {
  },
  scoreCardInner: {
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    overflow: 'hidden',
  },
  cardTitle: {
    marginBottom: 16,
    fontWeight: '600',
  },
  testButton: {
    marginTop: 16,
  },
  noTestCard: {
  },
  noTestCardInner: {
    borderRadius: 16,
    padding: 32,
    alignItems: 'center',
    overflow: 'hidden',
  },
  noTestIcon: {
    fontSize: 48,
    marginBottom: 12,
  },
  noTestTitle: {
    fontWeight: '600',
    marginBottom: 8,
  },
  noTestSubtitle: {
    textAlign: 'center',
    marginBottom: 16,
  },
  quickActions: {
    marginTop: 8,
  },
  sectionTitle: {
    fontWeight: '600',
    marginBottom: 12,
  },
  actionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  actionCard: {
    width: '47%',
  },
  actionCardWrapper: {
    borderRadius: 12,
    overflow: 'hidden',
  },
  actionCardButton: {
    borderRadius: 12,
  },
  actionCardContent: {
    padding: 12,
    height: 100,
  },
  actionCardInner: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  actionEmoji: {
    fontSize: 24,
    marginBottom: 4,
  },
  recentSection: {
    marginTop: 8,
  },
  recentItem: {
    marginBottom: 8,
  },
  recentItemInner: {
    borderRadius: 12,
    padding: 12,
    overflow: 'hidden',
  },
  recentItemContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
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
});
