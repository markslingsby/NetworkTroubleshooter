import React, { useState } from 'react';
import { View, StyleSheet, ScrollView, Alert } from 'react-native';
import {
  Text,
  Surface,
  List,
  Switch,
  Divider,
  Button,
  useTheme,
  Dialog,
  Portal,
  TextInput,
} from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useAuth } from '@/hooks/useAuth';
import { useAppStore } from '@/lib/store';
import { isSupabaseConfigured } from '@/lib/supabase';

export default function SettingsScreen() {
  const theme = useTheme();
  const { user, signOut, isLoading } = useAuth();
  const { reset: resetStore } = useAppStore();

  // Settings state
  const [autoTest, setAutoTest] = useState(true);
  const [saveLocation, setSaveLocation] = useState(true);
  const [notifications, setNotifications] = useState(false);

  // Dialog state
  const [showSignOutDialog, setShowSignOutDialog] = useState(false);

  const handleSignOut = async () => {
    try {
      await signOut();
      resetStore();
      router.replace('/(auth)/login');
    } catch (error) {
      Alert.alert('Error', 'Failed to sign out. Please try again.');
    }
    setShowSignOutDialog(false);
  };

  const supabaseConfigured = isSupabaseConfigured();

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView style={styles.scrollView} contentContainerStyle={styles.content}>
        {/* Profile Section */}
        <Surface style={styles.section} elevation={1}>
          <View style={styles.sectionInner}>
            <Text variant="titleSmall" style={styles.sectionTitle}>
              Account
            </Text>
            <View style={styles.profileRow}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>
                  {user?.displayName?.charAt(0).toUpperCase() || '?'}
                </Text>
              </View>
              <View style={styles.profileInfo}>
                <Text variant="titleMedium">{user?.displayName || 'User'}</Text>
                <Text
                  variant="bodySmall"
                  style={{ color: theme.colors.onSurfaceVariant }}
                >
                  {user?.email || 'Not signed in'}
                </Text>
              </View>
            </View>
            <Divider style={styles.divider} />
            <Button
              mode="outlined"
              onPress={() => setShowSignOutDialog(true)}
              loading={isLoading}
              style={styles.signOutButton}
            >
              Sign Out
            </Button>
          </View>
        </Surface>

        {/* Testing Preferences */}
        <Surface style={styles.section} elevation={1}>
          <View style={styles.sectionInner}>
            <Text variant="titleSmall" style={styles.sectionTitle}>
              Testing Preferences
            </Text>
            <List.Item
              title="Auto-test on app open"
              description="Run a quick check when you open the app"
              left={() => <List.Icon icon="flash" />}
              right={() => (
                <Switch value={autoTest} onValueChange={setAutoTest} />
              )}
            />
            <Divider />
            <List.Item
              title="Save location with tests"
              description="Include GPS location to help map issues"
              left={() => <List.Icon icon="map-marker" />}
              right={() => (
                <Switch value={saveLocation} onValueChange={setSaveLocation} />
              )}
            />
            <Divider />
            <List.Item
              title="Notifications"
              description="Get alerts about network issues"
              left={() => <List.Icon icon="bell" />}
              right={() => (
                <Switch value={notifications} onValueChange={setNotifications} />
              )}
            />
          </View>
        </Surface>

        {/* Data & Privacy */}
        <Surface style={styles.section} elevation={1}>
          <View style={styles.sectionInner}>
            <Text variant="titleSmall" style={styles.sectionTitle}>
              Data & Privacy
            </Text>
            <List.Item
              title="Export my data"
              description="Download all your test results"
              left={() => <List.Icon icon="download" />}
              onPress={() => Alert.alert('Export', 'This feature is coming soon!')}
            />
            <Divider />
            <List.Item
              title="Delete all data"
              description="Remove all your test history"
              left={() => <List.Icon icon="delete" color={theme.colors.error} />}
              onPress={() =>
                Alert.alert(
                  'Delete Data',
                  'Are you sure you want to delete all your test history? This cannot be undone.',
                  [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Delete',
                      style: 'destructive',
                      onPress: () => {
                        resetStore();
                        Alert.alert('Done', 'Your local data has been deleted.');
                      },
                    },
                  ]
                )
              }
            />
          </View>
        </Surface>

        {/* About */}
        <Surface style={styles.section} elevation={1}>
          <View style={styles.sectionInner}>
            <Text variant="titleSmall" style={styles.sectionTitle}>
              About
            </Text>
            <List.Item
              title="Version"
              description="1.0.0"
              left={() => <List.Icon icon="information" />}
            />
            <Divider />
            <List.Item
              title="Privacy Policy"
              left={() => <List.Icon icon="shield-account" />}
              onPress={() => Alert.alert('Privacy Policy', 'Opening privacy policy...')}
            />
            <Divider />
            <List.Item
              title="Terms of Service"
              left={() => <List.Icon icon="file-document" />}
              onPress={() => Alert.alert('Terms', 'Opening terms of service...')}
            />
            <Divider />
            <List.Item
              title="Send Feedback"
              left={() => <List.Icon icon="message" />}
              onPress={() => Alert.alert('Feedback', 'Opening feedback form...')}
            />
          </View>
        </Surface>

        {/* Debug Info */}
        {__DEV__ && (
          <Surface style={styles.section} elevation={1}>
            <View style={styles.sectionInner}>
              <Text variant="titleSmall" style={styles.sectionTitle}>
                Debug Info
              </Text>
              <View style={styles.debugRow}>
                <Text variant="bodySmall">Supabase configured:</Text>
                <Text
                  variant="bodySmall"
                  style={{
                    color: supabaseConfigured
                      ? theme.colors.primary
                      : theme.colors.error,
                  }}
                >
                  {supabaseConfigured ? 'Yes' : 'No'}
                </Text>
              </View>
              <View style={styles.debugRow}>
                <Text variant="bodySmall">User ID:</Text>
                <Text variant="bodySmall" style={styles.debugValue}>
                  {user?.id?.slice(0, 8) || 'N/A'}...
                </Text>
              </View>
            </View>
          </Surface>
        )}
      </ScrollView>

      {/* Sign Out Dialog */}
      <Portal>
        <Dialog visible={showSignOutDialog} onDismiss={() => setShowSignOutDialog(false)}>
          <Dialog.Title>Sign Out</Dialog.Title>
          <Dialog.Content>
            <Text variant="bodyMedium">
              Are you sure you want to sign out? Your test history will be saved
              to your account.
            </Text>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setShowSignOutDialog(false)}>Cancel</Button>
            <Button onPress={handleSignOut} loading={isLoading}>
              Sign Out
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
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
  section: {
  },
  sectionInner: {
    borderRadius: 16,
    overflow: 'hidden',
  },
  sectionTitle: {
    padding: 16,
    paddingBottom: 8,
    fontWeight: '600',
    opacity: 0.7,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    paddingTop: 8,
    gap: 16,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#1976D2',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    color: 'white',
    fontSize: 24,
    fontWeight: 'bold',
  },
  profileInfo: {
    flex: 1,
    gap: 2,
  },
  divider: {
    marginHorizontal: 16,
  },
  signOutButton: {
    margin: 16,
    marginTop: 8,
  },
  debugRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 16,
    paddingVertical: 8,
  },
  debugValue: {
    fontFamily: 'monospace',
  },
});
