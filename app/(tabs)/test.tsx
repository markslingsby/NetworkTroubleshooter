import React, { useState, useCallback } from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { Text, Button, useTheme, Snackbar } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppStore } from '@/lib/store';
import { useBackgroundTests } from '@/hooks/useBackgroundTests';
import { getPlainLanguageDiagnosis, generateIspSummary } from '@/services/diagnostics';
import {
  TestProgress,
  ConnectionStatus,
  HealthScoreCard,
  DiagnosticCard,
  IssuesList,
  RecommendationList,
  IspContactCard,
} from '@/components';
import { useQuickCheck } from '@/hooks/useNetworkInfo';

export default function TestScreen() {
  const theme = useTheme();
  const { currentTest, testProgress } = useAppStore();
  const { runFullTest, resetTest } = useBackgroundTests();
  const { result: quickCheck } = useQuickCheck();
  const [snackbarVisible, setSnackbarVisible] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState('');

  const isRunning = !['idle', 'complete', 'error'].includes(testProgress.stage);
  const hasResult = currentTest !== null;

  const handleStartTest = useCallback(async () => {
    try {
      await runFullTest();
    } catch (error) {
      setSnackbarMessage('Failed to run test. Please try again.');
      setSnackbarVisible(true);
    }
  }, [runFullTest]);

  const handleNewTest = useCallback(async () => {
    // Reset state first
    resetTest();
    // Small delay to ensure state is cleared, then start new test
    setTimeout(async () => {
      try {
        await runFullTest();
      } catch (error) {
        setSnackbarMessage('Failed to run test. Please try again.');
        setSnackbarVisible(true);
      }
    }, 100);
  }, [resetTest, runFullTest]);

  // Generate diagnosis text
  const diagnosis = currentTest
    ? getPlainLanguageDiagnosis(
        currentTest.issuesDetected,
        currentTest.metrics,
        currentTest.connectionType
      )
    : null;

  // Generate ISP summary if there are issues
  const ispSummary =
    currentTest && currentTest.issuesDetected.length > 0
      ? generateIspSummary(
          currentTest.metrics,
          currentTest.issuesDetected,
          currentTest.connectionType
        )
      : null;

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.content}
      >
        {/* Connection Status */}
        {quickCheck && (
          <ConnectionStatus
            type={quickCheck.connectionType}
            isConnected={quickCheck.isConnected}
          />
        )}

        {/* Test Progress or Start Button */}
        {!hasResult && (
          <View style={styles.testSection}>
            {isRunning ? (
              <TestProgress progress={testProgress} />
            ) : (
              <View style={styles.startContainer}>
                <Text style={styles.startIcon}>📡</Text>
                <Text variant="headlineSmall" style={styles.startTitle}>
                  Ready to Test
                </Text>
                <Text
                  variant="bodyMedium"
                  style={[styles.startSubtitle, { color: theme.colors.onSurfaceVariant }]}
                >
                  Run a full diagnostic to check your connection speed, latency,
                  and stability
                </Text>
                <Button
                  mode="contained"
                  onPress={handleStartTest}
                  style={styles.startButton}
                  contentStyle={styles.startButtonContent}
                  disabled={isRunning}
                >
                  Start Full Test
                </Button>
              </View>
            )}
          </View>
        )}

        {/* Results */}
        {hasResult && currentTest && (
          <View style={styles.resultsSection}>
            {/* Health Score */}
            <HealthScoreCard score={currentTest.qualityScore} diagnosis={diagnosis ?? undefined} />

            {/* Issues List */}
            {currentTest.issuesDetected.length > 0 && (
              <IssuesList issues={currentTest.issuesDetected} />
            )}

            {/* Diagnostic Details */}
            <DiagnosticCard metrics={currentTest.metrics} />

            {/* Recommendations */}
            <RecommendationList recommendations={currentTest.recommendations} />

            {/* ISP Contact Summary */}
            {ispSummary && <IspContactCard summary={ispSummary} />}

            {/* Test Info */}
            <View style={styles.testInfo}>
              <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                Test completed at{' '}
                {new Date(currentTest.timestamp).toLocaleString()}
              </Text>
              <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                Connection: {currentTest.connectionType}
                {currentTest.location && ' • Location recorded'}
              </Text>
            </View>

            {/* New Test Button */}
            <Button
              mode="outlined"
              onPress={handleNewTest}
              style={styles.newTestButton}
            >
              Run New Test
            </Button>
          </View>
        )}
      </ScrollView>

      <Snackbar
        visible={snackbarVisible}
        onDismiss={() => setSnackbarVisible(false)}
        duration={3000}
        action={{
          label: 'Dismiss',
          onPress: () => setSnackbarVisible(false),
        }}
      >
        {snackbarMessage}
      </Snackbar>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F5F5',
  },
  scrollView: {
    flex: 1,
  },
  content: {
    padding: 16,
    gap: 16,
  },
  testSection: {
    marginTop: 8,
  },
  startContainer: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  startIcon: {
    fontSize: 64,
    marginBottom: 16,
  },
  startTitle: {
    fontWeight: 'bold',
    marginBottom: 8,
  },
  startSubtitle: {
    textAlign: 'center',
    paddingHorizontal: 32,
    marginBottom: 24,
  },
  startButton: {
    minWidth: 200,
  },
  startButtonContent: {
    paddingVertical: 8,
  },
  resultsSection: {
    gap: 16,
  },
  testInfo: {
    alignItems: 'center',
    gap: 4,
  },
  newTestButton: {
    marginTop: 8,
  },
});
