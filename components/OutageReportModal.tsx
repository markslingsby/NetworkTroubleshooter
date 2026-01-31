import React, { useState } from 'react';
import { View, StyleSheet } from 'react-native';
import {
  Portal,
  Modal,
  Text,
  Button,
  RadioButton,
  TextInput,
  useTheme,
  Surface,
  ActivityIndicator,
} from 'react-native-paper';
import { useOutageReport } from '@/hooks/useOutageReport';

interface OutageReportModalProps {
  visible: boolean;
  onDismiss: () => void;
  defaultSsid?: string;
}

export function OutageReportModal({
  visible,
  onDismiss,
  defaultSsid,
}: OutageReportModalProps) {
  const theme = useTheme();
  const { reportOutage, isSubmitting, error, success, reset } = useOutageReport();

  const [issueType, setIssueType] = useState<'complete_outage' | 'intermittent' | 'slow'>('complete_outage');
  const [ispName, setIspName] = useState('');
  const [ssid, setSsid] = useState(defaultSsid || '');

  const handleSubmit = async () => {
    const submitted = await reportOutage(issueType, ispName || undefined, ssid || undefined);
    if (submitted) {
      // Wait a moment to show success, then close
      setTimeout(() => {
        handleClose();
      }, 1500);
    }
  };

  const handleClose = () => {
    reset();
    setIssueType('complete_outage');
    setIspName('');
    setSsid(defaultSsid || '');
    onDismiss();
  };

  return (
    <Portal>
      <Modal
        visible={visible}
        onDismiss={handleClose}
        contentContainerStyle={styles.modal}
      >
        <Surface style={styles.content} elevation={0}>
          <View style={styles.contentInner}>
            <Text variant="headlineSmall" style={styles.title}>
              Report Outage
            </Text>
          <Text
            variant="bodyMedium"
            style={[styles.subtitle, { color: theme.colors.onSurfaceVariant }]}
          >
            Help others in your area by reporting WiFi/internet issues
          </Text>

          {success ? (
            <View style={styles.successContainer}>
              <Text style={styles.successIcon}>✓</Text>
              <Text variant="titleMedium" style={styles.successText}>
                Report Submitted
              </Text>
              <Text
                variant="bodyMedium"
                style={{ color: theme.colors.onSurfaceVariant }}
              >
                Thank you for helping improve network visibility in your area!
              </Text>
            </View>
          ) : (
            <>
              {/* Issue Type Selection */}
              <Text variant="labelLarge" style={styles.sectionLabel}>
                What type of issue are you experiencing?
              </Text>
              <RadioButton.Group
                onValueChange={(value) =>
                  setIssueType(value as typeof issueType)
                }
                value={issueType}
              >
                <RadioButton.Item
                  label="Complete Outage"
                  value="complete_outage"
                  style={styles.radioItem}
                />
                <RadioButton.Item
                  label="Intermittent Connection"
                  value="intermittent"
                  style={styles.radioItem}
                />
                <RadioButton.Item
                  label="Very Slow Speeds"
                  value="slow"
                  style={styles.radioItem}
                />
              </RadioButton.Group>

              {/* Optional Fields */}
              <TextInput
                label="Internet Provider (optional)"
                value={ispName}
                onChangeText={setIspName}
                mode="outlined"
                style={styles.input}
              />

              <TextInput
                label="WiFi Network Name (optional)"
                value={ssid}
                onChangeText={setSsid}
                mode="outlined"
                style={styles.input}
              />

              {/* Error Message */}
              {error && (
                <Text
                  variant="bodySmall"
                  style={[styles.error, { color: theme.colors.error }]}
                >
                  {error}
                </Text>
              )}

              {/* Buttons */}
              <View style={styles.buttons}>
                <Button mode="outlined" onPress={handleClose} style={styles.button}>
                  Cancel
                </Button>
                <Button
                  mode="contained"
                  onPress={handleSubmit}
                  disabled={isSubmitting}
                  style={styles.button}
                >
                  {isSubmitting ? (
                    <ActivityIndicator color="white" size="small" />
                  ) : (
                    'Submit Report'
                  )}
                </Button>
              </View>

              <Text
                variant="bodySmall"
                style={[styles.disclaimer, { color: theme.colors.onSurfaceVariant }]}
              >
                Your location will be included to help map the outage area.
                This information is anonymized.
              </Text>
            </>
          )}
          </View>
        </Surface>
      </Modal>
    </Portal>
  );
}

const styles = StyleSheet.create({
  modal: {
    margin: 20,
  },
  content: {
    backgroundColor: 'white',
  },
  contentInner: {
    borderRadius: 20,
    padding: 24,
    overflow: 'hidden',
  },
  title: {
    fontWeight: 'bold',
    marginBottom: 4,
  },
  subtitle: {
    marginBottom: 20,
  },
  sectionLabel: {
    marginBottom: 8,
  },
  radioItem: {
    paddingVertical: 4,
  },
  input: {
    marginTop: 12,
  },
  error: {
    marginTop: 12,
    textAlign: 'center',
  },
  buttons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: 24,
  },
  button: {
    minWidth: 100,
  },
  disclaimer: {
    marginTop: 16,
    textAlign: 'center',
    fontSize: 11,
  },
  successContainer: {
    alignItems: 'center',
    paddingVertical: 32,
  },
  successIcon: {
    fontSize: 48,
    color: '#4CAF50',
    marginBottom: 16,
  },
  successText: {
    color: '#4CAF50',
    marginBottom: 8,
  },
});
