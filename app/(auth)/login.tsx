import React, { useState } from 'react';
import { View, StyleSheet, Image } from 'react-native';
import {
  Text,
  Button,
  Surface,
  ActivityIndicator,
  useTheme,
} from 'react-native-paper';
import { useAuth } from '@/hooks/useAuth';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function LoginScreen() {
  const theme = useTheme();
  const { signInWithGoogle, isLoading, isAuthenticated } = useAuth();
  const [error, setError] = useState<string | null>(null);

  // Redirect if already authenticated
  React.useEffect(() => {
    if (isAuthenticated) {
      router.replace('/(tabs)');
    }
  }, [isAuthenticated]);

  const handleGoogleSignIn = async () => {
    try {
      setError(null);
      await signInWithGoogle();
    } catch (err) {
      setError('Failed to sign in. Please try again.');
      console.error(err);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        {/* Logo and Title */}
        <View style={styles.header}>
          <View
            style={[
              styles.logoContainer,
              { backgroundColor: theme.colors.primaryContainer },
            ]}
          >
            <Text style={styles.logoText}>NT</Text>
          </View>
          <Text variant="headlineLarge" style={styles.title}>
            Network Troubleshooter
          </Text>
          <Text
            variant="bodyLarge"
            style={[styles.subtitle, { color: theme.colors.onSurfaceVariant }]}
          >
            Diagnose and fix your internet connection issues with ease
          </Text>
        </View>

        {/* Features List */}
        <Surface style={styles.featuresCard} elevation={1}>
          <View style={styles.featuresCardInner}>
            <FeatureItem
              icon="wifi"
              title="Smart Diagnostics"
              description="Automatically detect WiFi and network issues"
            />
            <FeatureItem
              icon="chart-line"
              title="Performance Tracking"
              description="Monitor your connection quality over time"
            />
            <FeatureItem
              icon="map-marker"
              title="Area Insights"
              description="See network issues reported in your area"
            />
            <FeatureItem
              icon="lightbulb-outline"
              title="Easy Solutions"
              description="Get step-by-step guidance to fix problems"
            />
          </View>
        </Surface>

        {/* Sign In Button */}
        <View style={styles.signInContainer}>
          {error && (
            <Text
              variant="bodySmall"
              style={[styles.errorText, { color: theme.colors.error }]}
            >
              {error}
            </Text>
          )}

          <Button
            mode="contained"
            onPress={handleGoogleSignIn}
            disabled={isLoading}
            contentStyle={styles.buttonContent}
            style={styles.googleButton}
            icon="google"
          >
            {isLoading ? 'Signing in...' : 'Continue with Google'}
          </Button>

          {isLoading && (
            <ActivityIndicator style={styles.loader} animating size="small" />
          )}

          <Text
            variant="bodySmall"
            style={[styles.termsText, { color: theme.colors.onSurfaceVariant }]}
          >
            By signing in, you agree to our Terms of Service and Privacy Policy
          </Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

interface FeatureItemProps {
  icon: string;
  title: string;
  description: string;
}

function FeatureItem({ icon, title, description }: FeatureItemProps) {
  const theme = useTheme();

  return (
    <View style={styles.featureItem}>
      <View
        style={[
          styles.featureIcon,
          { backgroundColor: theme.colors.primaryContainer },
        ]}
      >
        <Text style={{ color: theme.colors.primary }}>{icon === 'wifi' ? '📶' : icon === 'chart-line' ? '📊' : icon === 'map-marker' ? '📍' : '💡'}</Text>
      </View>
      <View style={styles.featureText}>
        <Text variant="titleSmall">{title}</Text>
        <Text
          variant="bodySmall"
          style={{ color: theme.colors.onSurfaceVariant }}
        >
          {description}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  content: {
    flex: 1,
    padding: 24,
    justifyContent: 'space-between',
  },
  header: {
    alignItems: 'center',
    marginTop: 40,
  },
  logoContainer: {
    width: 80,
    height: 80,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  logoText: {
    fontSize: 32,
    fontWeight: 'bold',
  },
  title: {
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitle: {
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  featuresCard: {
    marginVertical: 24,
  },
  featuresCardInner: {
    borderRadius: 16,
    padding: 20,
    overflow: 'hidden',
  },
  featureItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  featureIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  featureText: {
    flex: 1,
  },
  signInContainer: {
    alignItems: 'center',
    paddingBottom: 20,
  },
  googleButton: {
    width: '100%',
    borderRadius: 12,
  },
  buttonContent: {
    paddingVertical: 8,
  },
  loader: {
    marginTop: 16,
  },
  errorText: {
    marginBottom: 12,
    textAlign: 'center',
  },
  termsText: {
    marginTop: 16,
    textAlign: 'center',
    paddingHorizontal: 20,
  },
});
