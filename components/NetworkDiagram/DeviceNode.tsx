import React from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import { Circle, G, Text as SvgText } from 'react-native-svg';
import type { NetworkNode } from '@/types';
import { getNodeIcon } from '@/services/networkTopology';

interface DeviceNodeProps {
  node: NetworkNode;
  x: number;
  y: number;
  size?: number;
  onPress?: (node: NetworkNode) => void;
}

// Icon character mapping (using unicode/emoji as fallback)
const ICON_CHARS: Record<string, string> = {
  cloud: '☁️',
  'router-wireless': '📶',
  'access-point': '📡',
  cellphone: '📱',
  devices: '💻',
};

export function DeviceNode({ node, x, y, size = 40, onPress }: DeviceNodeProps) {
  const theme = useTheme();

  const iconName = getNodeIcon(node.type);
  const iconChar = ICON_CHARS[iconName] || '🔗';

  const fillColor = node.isOnline ? theme.colors.primaryContainer : '#E0E0E0';
  const strokeColor = node.isOnline ? theme.colors.primary : '#9E9E9E';

  return (
    <G onPress={() => onPress?.(node)}>
      {/* Background circle */}
      <Circle
        cx={x}
        cy={y}
        r={size / 2}
        fill={fillColor}
        stroke={strokeColor}
        strokeWidth={2}
      />

      {/* Icon */}
      <SvgText
        x={x}
        y={y + 5}
        fontSize={size * 0.5}
        textAnchor="middle"
        fill={strokeColor}
      >
        {iconChar}
      </SvgText>

      {/* Label */}
      <SvgText
        x={x}
        y={y + size / 2 + 14}
        fontSize={11}
        textAnchor="middle"
        fill={theme.colors.onSurface}
        fontWeight="500"
      >
        {truncateName(node.name, 12)}
      </SvgText>

      {/* IP address for non-core nodes */}
      {node.ipAddress && (
        <SvgText
          x={x}
          y={y + size / 2 + 26}
          fontSize={9}
          textAnchor="middle"
          fill={theme.colors.onSurfaceVariant}
        >
          {node.ipAddress}
        </SvgText>
      )}

      {/* Offline indicator */}
      {!node.isOnline && (
        <Circle
          cx={x + size / 2 - 6}
          cy={y - size / 2 + 6}
          r={6}
          fill="#F44336"
        />
      )}
    </G>
  );
}

function truncateName(name: string, maxLength: number): string {
  if (name.length <= maxLength) return name;
  return name.substring(0, maxLength - 2) + '..';
}

export default DeviceNode;
