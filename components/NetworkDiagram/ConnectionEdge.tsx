import React from 'react';
import { Line, G, Text as SvgText } from 'react-native-svg';
import type { NetworkConnection } from '@/types';
import { getQualityColor } from '@/services/networkTopology';

interface ConnectionEdgeProps {
  connection: NetworkConnection;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  nodeSize?: number;
  showLatency?: boolean;
}

export function ConnectionEdge({
  connection,
  fromX,
  fromY,
  toX,
  toY,
  nodeSize = 40,
  showLatency = true,
}: ConnectionEdgeProps) {
  const color = getQualityColor(connection.quality);
  const strokeWidth = connection.quality === 'poor' ? 2 : 3;

  // Adjust start and end points to not overlap with nodes
  const angle = Math.atan2(toY - fromY, toX - fromX);
  const offsetRadius = nodeSize / 2 + 4;

  const startX = fromX + Math.cos(angle) * offsetRadius;
  const startY = fromY + Math.sin(angle) * offsetRadius;
  const endX = toX - Math.cos(angle) * offsetRadius;
  const endY = toY - Math.sin(angle) * offsetRadius;

  // Calculate midpoint for label
  const midX = (startX + endX) / 2;
  const midY = (startY + endY) / 2;

  // Dash pattern for poor/unknown connections
  const strokeDasharray =
    connection.quality === 'unknown' ? '4,4' : connection.quality === 'poor' ? '8,4' : undefined;

  return (
    <G>
      {/* Connection line */}
      <Line
        x1={startX}
        y1={startY}
        x2={endX}
        y2={endY}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeDasharray={strokeDasharray}
        strokeLinecap="round"
      />

      {/* Latency label */}
      {showLatency && connection.latency !== undefined && (
        <G>
          {/* Background for text */}
          <SvgText
            x={midX}
            y={midY - 5}
            fontSize={10}
            textAnchor="middle"
            fill="white"
            stroke="white"
            strokeWidth={3}
          >
            {connection.latency}ms
          </SvgText>
          {/* Text */}
          <SvgText
            x={midX}
            y={midY - 5}
            fontSize={10}
            textAnchor="middle"
            fill={color}
            fontWeight="600"
          >
            {connection.latency}ms
          </SvgText>
        </G>
      )}
    </G>
  );
}

export default ConnectionEdge;
