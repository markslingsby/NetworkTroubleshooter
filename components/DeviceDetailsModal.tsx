import React from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { Modal, Portal, Text, Button, Surface, useTheme, Divider, Chip } from 'react-native-paper';
import type { NetworkNode, NetworkConnection } from '@/types';
import { getQualityColor, getNodeIcon } from '@/services/networkTopology';
import { getManufacturerIcon } from '@/services/ouiLookup';

interface DeviceDetailsModalProps {
  visible: boolean;
  node: NetworkNode | null;
  connection?: NetworkConnection | null;
  onDismiss: () => void;
  onRemove?: (nodeId: string) => void;
}

// Icon character mapping
const ICON_CHARS: Record<string, string> = {
  cloud: '☁️',
  'router-wireless': '📶',
  'access-point': '📡',
  cellphone: '📱',
  devices: '💻',
};

export function DeviceDetailsModal({
  visible,
  node,
  connection,
  onDismiss,
  onRemove,
}: DeviceDetailsModalProps) {
  const theme = useTheme();

  if (!node) return null;

  const iconName = getNodeIcon(node.type);
  const iconChar = ICON_CHARS[iconName] || '🔗';
  const isCoreNode = ['internet', 'router', 'this_device'].includes(node.id);

  const formatLastSeen = (lastSeen?: string) => {
    if (!lastSeen) return 'Unknown';
    const date = new Date(lastSeen);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins} min ago`;

    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;

    return date.toLocaleDateString();
  };

  return (
    <Portal>
      <Modal
        visible={visible}
        onDismiss={onDismiss}
        contentContainerStyle={styles.modalContainer}
      >
        <Surface style={styles.modalContent} elevation={2}>
          <View style={styles.modalContentInner}>
            <ScrollView showsVerticalScrollIndicator={false}>
              {/* Header */}
              <View style={styles.header}>
                <Text style={styles.icon}>{iconChar}</Text>
                <Text variant="titleLarge" style={styles.name}>
                  {node.name}
                </Text>
                <Chip
                  style={{
                    backgroundColor: node.isOnline ? '#E8F5E9' : '#FFEBEE',
                  }}
                  textStyle={{
                    color: node.isOnline ? '#2E7D32' : '#C62828',
                  }}
                >
                  {node.isOnline ? 'Online' : 'Offline'}
                </Chip>
              </View>

              <Divider style={styles.divider} />

              {/* Manufacturer Badge (if available) */}
              {node.manufacturer && (
                <View style={styles.manufacturerBadge}>
                  <Text style={styles.manufacturerIcon}>
                    {getManufacturerIcon(node.manufacturer)}
                  </Text>
                  <Text variant="titleMedium" style={styles.manufacturerName}>
                    {node.manufacturer}
                  </Text>
                </View>
              )}

              {/* Device Info */}
              <View style={styles.section}>
                <Text variant="titleSmall" style={styles.sectionTitle}>
                  Device Information
                </Text>

                <DetailRow label="Type" value={formatNodeType(node.type)} />
                {node.ipAddress && <DetailRow label="IP Address" value={node.ipAddress} />}
                {node.macAddress && (
                  <DetailRow
                    label="MAC Address"
                    value={node.macAddress}
                    monospace
                  />
                )}
                {node.manufacturer && !isCoreNode && (
                  <DetailRow label="Manufacturer" value={node.manufacturer} />
                )}
                <DetailRow label="Last Seen" value={formatLastSeen(node.lastSeen)} />
              </View>

              {/* Connection Info */}
              {connection && (
                <>
                  <Divider style={styles.divider} />
                  <View style={styles.section}>
                    <Text variant="titleSmall" style={styles.sectionTitle}>
                      Connection Quality
                    </Text>

                    <View style={styles.qualityRow}>
                      <View
                        style={[
                          styles.qualityIndicator,
                          { backgroundColor: getQualityColor(connection.quality) },
                        ]}
                      />
                      <Text variant="bodyLarge" style={{ fontWeight: '600' }}>
                        {formatQuality(connection.quality)}
                      </Text>
                    </View>

                    {connection.latency !== undefined && (
                      <DetailRow label="Latency" value={`${connection.latency} ms`} />
                    )}
                    {connection.signalStrength !== undefined && (
                      <DetailRow label="Signal" value={`${connection.signalStrength} dBm`} />
                    )}
                  </View>
                </>
              )}

              {/* Core node info */}
              {isCoreNode && (
                <>
                  <Divider style={styles.divider} />
                  <View style={styles.section}>
                    <Text
                      variant="bodySmall"
                      style={{ color: theme.colors.onSurfaceVariant, textAlign: 'center' }}
                    >
                      {node.type === 'internet' &&
                        'This represents your connection to the internet through your ISP.'}
                      {node.type === 'router' &&
                        'This is your WiFi router or gateway device that connects your network to the internet.'}
                      {node.type === 'this_device' &&
                        'This is the device you are currently using to run network tests.'}
                    </Text>
                  </View>
                </>
              )}

              {/* Actions */}
              <View style={styles.actions}>
                {!isCoreNode && onRemove && (
                  <Button
                    mode="outlined"
                    onPress={() => {
                      onRemove(node.id);
                      onDismiss();
                    }}
                    style={styles.removeButton}
                    textColor="#D32F2F"
                  >
                    Remove Device
                  </Button>
                )}
                <Button mode="contained" onPress={onDismiss} style={styles.closeButton}>
                  Close
                </Button>
              </View>
            </ScrollView>
          </View>
        </Surface>
      </Modal>
    </Portal>
  );
}

interface DetailRowProps {
  label: string;
  value: string;
  monospace?: boolean;
}

function DetailRow({ label, value, monospace }: DetailRowProps) {
  const theme = useTheme();

  return (
    <View style={styles.detailRow}>
      <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
        {label}
      </Text>
      <Text
        variant="bodyMedium"
        style={[
          { fontWeight: '500' },
          monospace && styles.monospace,
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

function formatNodeType(type: NetworkNode['type']): string {
  switch (type) {
    case 'internet':
      return 'Internet Gateway';
    case 'router':
      return 'Router / Access Point';
    case 'extender':
      return 'WiFi Extender';
    case 'this_device':
      return 'This Device';
    case 'device':
    default:
      return 'Network Device';
  }
}

function formatQuality(quality: NetworkConnection['quality']): string {
  switch (quality) {
    case 'excellent':
      return 'Excellent';
    case 'good':
      return 'Good';
    case 'fair':
      return 'Fair';
    case 'poor':
      return 'Poor';
    default:
      return 'Unknown';
  }
}

const styles = StyleSheet.create({
  modalContainer: {
    margin: 20,
  },
  modalContent: {
    backgroundColor: 'white',
    maxHeight: '80%',
  },
  modalContentInner: {
    borderRadius: 16,
    padding: 20,
    overflow: 'hidden',
  },
  header: {
    alignItems: 'center',
    paddingBottom: 16,
  },
  icon: {
    fontSize: 48,
    marginBottom: 8,
  },
  name: {
    fontWeight: '600',
    marginBottom: 8,
    textAlign: 'center',
  },
  manufacturerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E3F2FD',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    marginBottom: 12,
    gap: 8,
  },
  manufacturerIcon: {
    fontSize: 20,
  },
  manufacturerName: {
    color: '#1565C0',
    fontWeight: '600',
  },
  divider: {
    marginVertical: 12,
  },
  section: {
    paddingVertical: 4,
  },
  sectionTitle: {
    fontWeight: '600',
    marginBottom: 12,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  monospace: {
    fontFamily: 'monospace',
    fontSize: 13,
    letterSpacing: 0.5,
  },
  qualityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  qualityIndicator: {
    width: 16,
    height: 16,
    borderRadius: 8,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: 20,
  },
  removeButton: {
    borderColor: '#D32F2F',
  },
  closeButton: {
    minWidth: 100,
  },
});

export default DeviceDetailsModal;
