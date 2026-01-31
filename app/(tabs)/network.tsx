import React, { useState, useEffect, useCallback } from 'react';
import { View, StyleSheet, ScrollView, RefreshControl, Alert, TextInput as RNTextInput } from 'react-native';
import {
  Text,
  Surface,
  useTheme,
  Button,
  FAB,
  Portal,
  Dialog,
  TextInput,
  Chip,
  ActivityIndicator,
} from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppStore } from '@/lib/store';
import { NetworkDiagram } from '@/components/NetworkDiagram';
import { DeviceDetailsModal } from '@/components/DeviceDetailsModal';
import {
  loadTopologyWithDevices,
  addManualDevice,
  removeDevice,
  updateConnectionQuality,
} from '@/services/networkTopology';
import { probeLocalNetwork, getSubnetFromGateway } from '@/services/networkProbe';
import type { NetworkTopology, NetworkNode, NetworkConnection } from '@/types';

export default function NetworkScreen() {
  const theme = useTheme();
  const { currentTest } = useAppStore();

  const [topology, setTopology] = useState<NetworkTopology | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isScanning, setIsScanning] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Modal states
  const [selectedNode, setSelectedNode] = useState<NetworkNode | null>(null);
  const [selectedConnection, setSelectedConnection] = useState<NetworkConnection | null>(null);
  const [showAddDevice, setShowAddDevice] = useState(false);
  const [newDeviceName, setNewDeviceName] = useState('');
  const [newDeviceIp, setNewDeviceIp] = useState('');

  // Load topology on mount and when test results change
  const loadTopology = useCallback(async () => {
    try {
      const metrics = currentTest?.metrics;
      const topo = await loadTopologyWithDevices(
        metrics?.latencyGateway,
        metrics?.latencyInternet,
        metrics?.packetLoss
      );
      setTopology(topo);
    } catch (error) {
      console.error('Error loading topology:', error);
    } finally {
      setIsLoading(false);
    }
  }, [currentTest]);

  useEffect(() => {
    loadTopology();
  }, [loadTopology]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadTopology();
    setRefreshing(false);
  }, [loadTopology]);

  // Handle node press
  const handleNodePress = useCallback(
    (node: NetworkNode) => {
      setSelectedNode(node);
      // Find connection to this node
      const conn = topology?.connections.find((c) => c.to === node.id);
      setSelectedConnection(conn || null);
    },
    [topology]
  );

  // Handle remove device
  const handleRemoveDevice = useCallback(
    (nodeId: string) => {
      if (!topology) return;
      const newTopology = removeDevice(topology, nodeId);
      setTopology(newTopology);
    },
    [topology]
  );

  // Handle add device
  const handleAddDevice = useCallback(() => {
    if (!topology || !newDeviceName.trim()) return;

    const newTopology = addManualDevice(
      topology,
      newDeviceName.trim(),
      newDeviceIp.trim() || undefined
    );
    setTopology(newTopology);
    setNewDeviceName('');
    setNewDeviceIp('');
    setShowAddDevice(false);
  }, [topology, newDeviceName, newDeviceIp]);

  // Handle network scan
  const handleScanNetwork = useCallback(async () => {
    if (!topology) return;

    setIsScanning(true);
    try {
      const devices = await probeLocalNetwork();

      if (devices.length === 0) {
        Alert.alert(
          'Scan Complete',
          'No new devices found. Some devices may not respond to HTTP probes.'
        );
      } else {
        // Reload topology with new devices
        await loadTopology();
        Alert.alert('Scan Complete', `Found ${devices.length} device(s) on your network.`);
      }
    } catch (error) {
      Alert.alert(
        'Scan Failed',
        error instanceof Error ? error.message : 'Failed to scan network'
      );
    } finally {
      setIsScanning(false);
    }
  }, [topology, loadTopology]);

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            colors={[theme.colors.primary]}
          />
        }
      >
        {/* Header Info */}
        <Surface style={styles.headerCard} elevation={1}>
          <View style={styles.headerCardInner}>
            <Text variant="titleMedium" style={styles.headerTitle}>
              Network Map
            </Text>
            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
              Visualize your network topology and connection quality.
              Tap on any device for details.
            </Text>
            {currentTest && (
              <View style={styles.connectionInfo}>
                <Chip icon="wifi" style={styles.infoChip}>
                  {currentTest.connectionType}
                </Chip>
                {currentTest.metrics.latencyInternet !== null && (
                  <Chip icon="timer-outline" style={styles.infoChip}>
                    {currentTest.metrics.latencyInternet}ms
                  </Chip>
                )}
              </View>
            )}
          </View>
        </Surface>

        {/* Network Diagram */}
        <Surface style={styles.diagramCard} elevation={1}>
          <View style={styles.diagramCardInner}>
            {topology && (
              <NetworkDiagram
                topology={topology}
                onNodePress={handleNodePress}
                isLoading={isLoading}
              />
            )}
            {isLoading && !topology && (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={theme.colors.primary} />
                <Text variant="bodyMedium" style={{ marginTop: 12 }}>
                  Loading network map...
                </Text>
              </View>
            )}
          </View>
        </Surface>

        {/* Actions */}
        <Surface style={styles.actionsCard} elevation={1}>
          <View style={styles.actionsCardInner}>
            <Text variant="titleSmall" style={styles.actionsTitle}>
              Actions
            </Text>
            <View style={styles.actionsRow}>
              <Button
                mode="outlined"
                icon="magnify"
                onPress={handleScanNetwork}
                loading={isScanning}
                disabled={isScanning}
                style={styles.actionButton}
              >
                Scan Network
              </Button>
              <Button
                mode="outlined"
                icon="plus"
                onPress={() => setShowAddDevice(true)}
                style={styles.actionButton}
              >
                Add Device
              </Button>
            </View>
            <Text
              variant="bodySmall"
              style={{ color: theme.colors.onSurfaceVariant, marginTop: 8, textAlign: 'center' }}
            >
              Network scanning uses HTTP probes and may not find all devices.
            </Text>
          </View>
        </Surface>

        {/* Stats */}
        {topology && (
          <Surface style={styles.statsCard} elevation={1}>
            <View style={styles.statsCardInner}>
              <Text variant="titleSmall" style={styles.statsTitle}>
                Network Stats
              </Text>
              <View style={styles.statsRow}>
                <View style={styles.statItem}>
                  <Text variant="headlineMedium" style={{ color: theme.colors.primary }}>
                    {topology.nodes.length}
                  </Text>
                  <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                    Devices
                  </Text>
                </View>
                <View style={styles.statItem}>
                  <Text variant="headlineMedium" style={{ color: theme.colors.primary }}>
                    {topology.connections.length}
                  </Text>
                  <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                    Connections
                  </Text>
                </View>
                <View style={styles.statItem}>
                  <Text variant="headlineMedium" style={{ color: theme.colors.primary }}>
                    {topology.nodes.filter((n) => n.isOnline).length}
                  </Text>
                  <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                    Online
                  </Text>
                </View>
              </View>
            </View>
          </Surface>
        )}
      </ScrollView>

      {/* Device Details Modal */}
      <DeviceDetailsModal
        visible={selectedNode !== null}
        node={selectedNode}
        connection={selectedConnection}
        onDismiss={() => {
          setSelectedNode(null);
          setSelectedConnection(null);
        }}
        onRemove={handleRemoveDevice}
      />

      {/* Add Device Dialog */}
      <Portal>
        <Dialog visible={showAddDevice} onDismiss={() => setShowAddDevice(false)}>
          <Dialog.Title>Add Device</Dialog.Title>
          <Dialog.Content>
            <TextInput
              label="Device Name"
              value={newDeviceName}
              onChangeText={setNewDeviceName}
              mode="outlined"
              style={styles.dialogInput}
            />
            <TextInput
              label="IP Address (optional)"
              value={newDeviceIp}
              onChangeText={setNewDeviceIp}
              mode="outlined"
              placeholder="e.g., 192.168.1.100"
              keyboardType="decimal-pad"
              style={styles.dialogInput}
            />
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setShowAddDevice(false)}>Cancel</Button>
            <Button
              mode="contained"
              onPress={handleAddDevice}
              disabled={!newDeviceName.trim()}
            >
              Add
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
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  headerCard: {
    marginBottom: 16,
  },
  headerCardInner: {
    borderRadius: 16,
    padding: 16,
    overflow: 'hidden',
  },
  headerTitle: {
    fontWeight: '600',
    marginBottom: 4,
  },
  connectionInfo: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  infoChip: {
    backgroundColor: '#E3F2FD',
  },
  diagramCard: {
    marginBottom: 16,
  },
  diagramCardInner: {
    borderRadius: 16,
    padding: 8,
    minHeight: 450,
    overflow: 'hidden',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    minHeight: 400,
  },
  actionsCard: {
    marginBottom: 16,
  },
  actionsCardInner: {
    borderRadius: 16,
    padding: 16,
    overflow: 'hidden',
  },
  actionsTitle: {
    fontWeight: '600',
    marginBottom: 12,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  actionButton: {
    flex: 1,
  },
  statsCard: {
  },
  statsCardInner: {
    borderRadius: 16,
    padding: 16,
    overflow: 'hidden',
  },
  statsTitle: {
    fontWeight: '600',
    marginBottom: 12,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  statItem: {
    alignItems: 'center',
  },
  dialogInput: {
    marginBottom: 12,
  },
});
