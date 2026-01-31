import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Animated } from 'react-native';
import { Text, Surface, useTheme, ActivityIndicator } from 'react-native-paper';
import type { TestProgress as TestProgressType } from '@/types';

interface TestProgressProps {
  progress: TestProgressType;
}

export function TestProgress({ progress }: TestProgressProps) {
  const theme = useTheme();
  const animatedWidth = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(animatedWidth, {
      toValue: progress.progress,
      duration: 300,
      useNativeDriver: false,
    }).start();
  }, [progress.progress, animatedWidth]);

  const stageLabels: Record<string, string> = {
    idle: 'Ready to test',
    checking_connection: 'Checking connection...',
    testing_latency: 'Testing latency...',
    testing_dns: 'Testing DNS...',
    testing_speed: 'Testing speed...',
    analyzing: 'Analyzing results...',
    complete: 'Test complete!',
    error: 'An error occurred',
  };

  const isRunning = !['idle', 'complete', 'error'].includes(progress.stage);

  return (
    <Surface style={styles.container} elevation={1}>
      <View style={styles.containerInner}>
        <View style={styles.header}>
          {isRunning && (
            <ActivityIndicator
              size="small"
              color={theme.colors.primary}
              style={styles.spinner}
            />
          )}
          <Text variant="titleMedium" style={styles.title}>
            {progress.currentTest || stageLabels[progress.stage]}
          </Text>
        </View>

        <View style={styles.progressBarContainer}>
          <View style={[styles.progressBarBackground, { backgroundColor: theme.colors.surfaceVariant }]}>
            <Animated.View
              style={[
                styles.progressBarFill,
                {
                  backgroundColor: progress.stage === 'error' ? theme.colors.error : theme.colors.primary,
                  width: animatedWidth.interpolate({
                    inputRange: [0, 100],
                    outputRange: ['0%', '100%'],
                  }),
                },
              ]}
            />
          </View>
          <Text
            variant="labelSmall"
            style={[styles.progressText, { color: theme.colors.onSurfaceVariant }]}
          >
            {progress.progress}%
          </Text>
        </View>

        {progress.completed.length > 0 && (
          <View style={styles.completedContainer}>
            {progress.completed.map((item) => (
              <View key={item} style={styles.completedItem}>
                <Text style={styles.checkmark}>✓</Text>
                <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                  {formatCompletedItem(item)}
                </Text>
              </View>
            ))}
          </View>
        )}
      </View>
    </Surface>
  );
}

function formatCompletedItem(item: string): string {
  const labels: Record<string, string> = {
    latency: 'Latency tests',
    dns: 'DNS resolution',
    speed: 'Speed test',
    analysis: 'Analysis',
  };
  return labels[item] || item;
}

interface TestButtonProps {
  onStart: () => void;
  isRunning: boolean;
  disabled?: boolean;
}

export function TestButton({ onStart, isRunning, disabled }: TestButtonProps) {
  const theme = useTheme();
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    Animated.spring(scaleAnim, {
      toValue: 0.95,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scaleAnim, {
      toValue: 1,
      useNativeDriver: true,
    }).start();
  };

  return (
    <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
      <Surface
        style={[
          styles.testButton,
          {
            backgroundColor: disabled || isRunning
              ? theme.colors.surfaceDisabled
              : theme.colors.primary,
          },
        ]}
        elevation={2}
      >
        <View style={styles.testButtonInner}>
          <View
            style={styles.testButtonContent}
            onTouchStart={disabled || isRunning ? undefined : handlePressIn}
            onTouchEnd={disabled || isRunning ? undefined : handlePressOut}
            onTouchCancel={disabled || isRunning ? undefined : handlePressOut}
            onResponderRelease={disabled || isRunning ? undefined : onStart}
          >
            {isRunning ? (
              <ActivityIndicator color="white" size="large" />
            ) : (
              <>
                <Text style={styles.testButtonIcon}>📡</Text>
                <Text variant="headlineSmall" style={styles.testButtonText}>
                  Run Full Test
                </Text>
                <Text variant="bodySmall" style={styles.testButtonSubtext}>
                  Test speed, latency, and stability
                </Text>
              </>
            )}
          </View>
        </View>
      </Surface>
    </Animated.View>
  );
}

interface ConnectionStatusProps {
  type: 'wifi' | 'cellular' | 'none' | 'unknown';
  isConnected: boolean;
}

export function ConnectionStatus({ type, isConnected }: ConnectionStatusProps) {
  const theme = useTheme();

  const typeIcons = {
    wifi: '📶',
    cellular: '📱',
    none: '❌',
    unknown: '❓',
  };

  const typeLabels = {
    wifi: 'WiFi',
    cellular: 'Cellular',
    none: 'No Connection',
    unknown: 'Unknown',
  };

  const statusColor = isConnected ? '#4CAF50' : '#F44336';

  return (
    <Surface style={styles.statusContainer} elevation={1}>
      <View style={styles.statusContainerInner}>
        <Text style={styles.statusIcon}>{typeIcons[type]}</Text>
        <View style={styles.statusTextContainer}>
          <Text variant="titleSmall">{typeLabels[type]}</Text>
          <View style={styles.statusRow}>
            <View
              style={[styles.statusDot, { backgroundColor: statusColor }]}
            />
            <Text
              variant="bodySmall"
              style={{ color: theme.colors.onSurfaceVariant }}
            >
              {isConnected ? 'Connected' : 'Not Connected'}
            </Text>
          </View>
        </View>
      </View>
    </Surface>
  );
}

const styles = StyleSheet.create({
  container: {
    marginVertical: 8,
  },
  containerInner: {
    borderRadius: 16,
    padding: 16,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  spinner: {
    marginRight: 12,
  },
  title: {
    flex: 1,
  },
  progressBarContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  progressBarBackground: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 4,
  },
  progressText: {
    minWidth: 40,
    textAlign: 'right',
  },
  completedContainer: {
    marginTop: 12,
    gap: 4,
  },
  completedItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  checkmark: {
    color: '#4CAF50',
    fontWeight: 'bold',
  },
  testButton: {
    marginVertical: 16,
  },
  testButtonInner: {
    borderRadius: 20,
    overflow: 'hidden',
  },
  testButtonContent: {
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 140,
  },
  testButtonIcon: {
    fontSize: 40,
    marginBottom: 8,
  },
  testButtonText: {
    color: 'white',
    fontWeight: 'bold',
  },
  testButtonSubtext: {
    color: 'rgba(255,255,255,0.8)',
    marginTop: 4,
  },
  statusContainer: {
  },
  statusContainerInner: {
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    overflow: 'hidden',
  },
  statusIcon: {
    fontSize: 28,
  },
  statusTextContainer: {
    flex: 1,
    gap: 2,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
});
