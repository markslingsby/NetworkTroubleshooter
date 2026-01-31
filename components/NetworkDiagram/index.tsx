import React, { useMemo } from 'react';
import { View, StyleSheet, Dimensions } from 'react-native';
import { useTheme, Text, ActivityIndicator } from 'react-native-paper';
import Svg from 'react-native-svg';
import { DeviceNode } from './DeviceNode';
import { ConnectionEdge } from './ConnectionEdge';
import type { NetworkTopology, NetworkNode } from '@/types';
import { layoutTopology } from '@/services/networkTopology';

interface NetworkDiagramProps {
  topology: NetworkTopology;
  width?: number;
  height?: number;
  onNodePress?: (node: NetworkNode) => void;
  isLoading?: boolean;
}

const DEFAULT_HEIGHT = 450;
const NODE_SIZE = 44;

export function NetworkDiagram({
  topology,
  width: propWidth,
  height = DEFAULT_HEIGHT,
  onNodePress,
  isLoading = false,
}: NetworkDiagramProps) {
  const theme = useTheme();
  const screenWidth = Dimensions.get('window').width;
  const width = propWidth ?? screenWidth - 32;

  // Apply layout algorithm
  const layoutedTopology = useMemo(() => layoutTopology(topology), [topology]);

  // Convert relative positions to absolute coordinates
  const getAbsolutePosition = (position: { x: number; y: number }) => ({
    x: position.x * width,
    y: position.y * height,
  });

  if (isLoading) {
    return (
      <View style={[styles.container, styles.loadingContainer, { width, height }]}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
        <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant, marginTop: 12 }}>
          Loading network map...
        </Text>
      </View>
    );
  }

  if (layoutedTopology.nodes.length === 0) {
    return (
      <View style={[styles.container, styles.emptyContainer, { width, height }]}>
        <Text variant="titleMedium" style={{ color: theme.colors.onSurfaceVariant }}>
          No network data
        </Text>
        <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant, marginTop: 4 }}>
          Run a diagnostic test to see your network
        </Text>
      </View>
    );
  }

  // Create node position lookup
  const nodePositions = new Map<string, { x: number; y: number }>();
  layoutedTopology.nodes.forEach((node) => {
    if (node.position) {
      nodePositions.set(node.id, getAbsolutePosition(node.position));
    }
  });

  return (
    <View style={[styles.container, { width, height }]}>
      <Svg width={width} height={height}>
        {/* Render connections first (underneath nodes) */}
        {layoutedTopology.connections.map((connection) => {
          const fromPos = nodePositions.get(connection.from);
          const toPos = nodePositions.get(connection.to);

          if (!fromPos || !toPos) return null;

          return (
            <ConnectionEdge
              key={`${connection.from}-${connection.to}`}
              connection={connection}
              fromX={fromPos.x}
              fromY={fromPos.y}
              toX={toPos.x}
              toY={toPos.y}
              nodeSize={NODE_SIZE}
            />
          );
        })}

        {/* Render nodes */}
        {layoutedTopology.nodes.map((node) => {
          const pos = nodePositions.get(node.id);
          if (!pos) return null;

          return (
            <DeviceNode
              key={node.id}
              node={node}
              x={pos.x}
              y={pos.y}
              size={NODE_SIZE}
              onPress={onNodePress}
            />
          );
        })}
      </Svg>

      {/* Legend */}
      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: '#4CAF50' }]} />
          <Text variant="labelSmall">Excellent</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: '#8BC34A' }]} />
          <Text variant="labelSmall">Good</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: '#FFC107' }]} />
          <Text variant="labelSmall">Fair</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: '#F44336' }]} />
          <Text variant="labelSmall">Poor</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FAFAFA',
    borderRadius: 12,
    overflow: 'hidden',
  },
  loadingContainer: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyContainer: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  legend: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    flexDirection: 'row',
    gap: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
});

export default NetworkDiagram;
