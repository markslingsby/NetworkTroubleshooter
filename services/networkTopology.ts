import type { NetworkNode, NetworkConnection, NetworkTopology, DiscoveredDevice } from '@/types';
import { getRecentDevices, saveNetworkSnapshot } from './localStorage';

// Generate a unique ID
function generateId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

// Default nodes for the topology
const INTERNET_NODE: NetworkNode = {
  id: 'internet',
  type: 'internet',
  name: 'Internet',
  isOnline: true,
  position: { x: 0.5, y: 0.1 },
};

const ROUTER_NODE: NetworkNode = {
  id: 'router',
  type: 'router',
  name: 'Router',
  isOnline: true,
  position: { x: 0.5, y: 0.35 },
};

const THIS_DEVICE_NODE: NetworkNode = {
  id: 'this_device',
  type: 'this_device',
  name: 'This Device',
  isOnline: true,
  position: { x: 0.5, y: 0.7 },
};

/**
 * Create the base topology with internet, router, and this device
 */
export function createBaseTopology(): NetworkTopology {
  return {
    nodes: [INTERNET_NODE, ROUTER_NODE, THIS_DEVICE_NODE],
    connections: [
      {
        from: 'internet',
        to: 'router',
        quality: 'unknown',
      },
      {
        from: 'router',
        to: 'this_device',
        quality: 'unknown',
      },
    ],
    lastUpdated: new Date().toISOString(),
  };
}

/**
 * Update connection quality based on test results
 */
export function updateConnectionQuality(
  topology: NetworkTopology,
  latencyGateway: number | null,
  latencyInternet: number | null,
  packetLoss: number | null
): NetworkTopology {
  const newConnections = topology.connections.map((conn) => {
    if (conn.to === 'router' && conn.from === 'internet') {
      // Internet to router connection quality
      return {
        ...conn,
        quality: getQualityFromLatency(latencyInternet),
        latency: latencyInternet ?? undefined,
      };
    }
    if (conn.to === 'this_device' && conn.from === 'router') {
      // Router to this device
      const quality = getQualityFromMetrics(latencyGateway, packetLoss);
      return {
        ...conn,
        quality,
        latency: latencyGateway ?? undefined,
      };
    }
    return conn;
  });

  return {
    ...topology,
    connections: newConnections,
    lastUpdated: new Date().toISOString(),
  };
}

/**
 * Get quality rating from latency
 */
function getQualityFromLatency(latency: number | null): NetworkConnection['quality'] {
  if (latency === null) return 'unknown';
  if (latency <= 20) return 'excellent';
  if (latency <= 50) return 'good';
  if (latency <= 100) return 'fair';
  return 'poor';
}

/**
 * Get quality rating from multiple metrics
 */
function getQualityFromMetrics(
  latency: number | null,
  packetLoss: number | null
): NetworkConnection['quality'] {
  if (latency === null && packetLoss === null) return 'unknown';

  let score = 100;

  // Latency impact
  if (latency !== null) {
    if (latency > 200) score -= 40;
    else if (latency > 100) score -= 25;
    else if (latency > 50) score -= 10;
  }

  // Packet loss impact
  if (packetLoss !== null) {
    if (packetLoss > 5) score -= 40;
    else if (packetLoss > 3) score -= 25;
    else if (packetLoss > 1) score -= 10;
  }

  if (score >= 90) return 'excellent';
  if (score >= 70) return 'good';
  if (score >= 50) return 'fair';
  return 'poor';
}

/**
 * Add discovered devices to the topology
 */
export function addDiscoveredDevices(
  topology: NetworkTopology,
  devices: DiscoveredDevice[]
): NetworkTopology {
  const newNodes: NetworkNode[] = [...topology.nodes];
  const newConnections: NetworkConnection[] = [...topology.connections];

  // Calculate positions for new devices in a grid below the router
  const deviceCount = devices.length;
  const rows = Math.ceil(deviceCount / 3); // 3 devices per row

  devices.forEach((device, index) => {
    const row = Math.floor(index / 3);
    const col = index % 3;

    // Calculate position (spread horizontally, stack vertically)
    const xOffset = (col - 1) * 0.25; // -0.25, 0, 0.25
    const yBase = 0.55; // Start below router
    const yOffset = row * 0.15;

    const node: NetworkNode = {
      id: device.ipAddress,
      type: device.deviceType === 'router' ? 'router' : 'device',
      name: device.hostname || device.manufacturer || `Device ${device.ipAddress}`,
      ipAddress: device.ipAddress,
      macAddress: device.macAddress,
      manufacturer: device.manufacturer,
      lastSeen: device.lastSeen,
      isOnline: isRecentlyOnline(device.lastSeen),
      position: { x: 0.5 + xOffset, y: yBase + yOffset },
    };

    // Don't add duplicates
    if (!newNodes.find((n) => n.id === node.id)) {
      newNodes.push(node);

      // Add connection from router to device
      newConnections.push({
        from: 'router',
        to: device.ipAddress,
        quality: getQualityFromLatency(device.responseTime),
        latency: device.responseTime,
      });
    }
  });

  return {
    nodes: newNodes,
    connections: newConnections,
    lastUpdated: new Date().toISOString(),
  };
}

/**
 * Check if a device was seen recently (within last hour)
 */
function isRecentlyOnline(lastSeen: string): boolean {
  const lastSeenTime = new Date(lastSeen).getTime();
  const oneHourAgo = Date.now() - 60 * 60 * 1000;
  return lastSeenTime > oneHourAgo;
}

/**
 * Manually add a device to the topology
 */
export function addManualDevice(
  topology: NetworkTopology,
  name: string,
  ipAddress?: string,
  deviceType: NetworkNode['type'] = 'device'
): NetworkTopology {
  const id = ipAddress || generateId();

  // Find available position
  const existingDevices = topology.nodes.filter(
    (n) => n.type === 'device' || n.type === 'extender'
  );
  const index = existingDevices.length;
  const row = Math.floor(index / 3);
  const col = index % 3;

  const xOffset = (col - 1) * 0.25;
  const yBase = 0.55;
  const yOffset = row * 0.15;

  const newNode: NetworkNode = {
    id,
    type: deviceType,
    name,
    ipAddress,
    isOnline: true,
    position: { x: 0.5 + xOffset, y: yBase + yOffset },
  };

  const newConnection: NetworkConnection = {
    from: 'router',
    to: id,
    quality: 'unknown',
  };

  return {
    nodes: [...topology.nodes, newNode],
    connections: [...topology.connections, newConnection],
    lastUpdated: new Date().toISOString(),
  };
}

/**
 * Remove a device from the topology
 */
export function removeDevice(topology: NetworkTopology, deviceId: string): NetworkTopology {
  // Don't remove core nodes
  if (['internet', 'router', 'this_device'].includes(deviceId)) {
    return topology;
  }

  return {
    nodes: topology.nodes.filter((n) => n.id !== deviceId),
    connections: topology.connections.filter(
      (c) => c.from !== deviceId && c.to !== deviceId
    ),
    lastUpdated: new Date().toISOString(),
  };
}

/**
 * Get connection quality color
 */
export function getQualityColor(quality: NetworkConnection['quality']): string {
  switch (quality) {
    case 'excellent':
      return '#4CAF50';
    case 'good':
      return '#8BC34A';
    case 'fair':
      return '#FFC107';
    case 'poor':
      return '#F44336';
    default:
      return '#9E9E9E';
  }
}

/**
 * Get node icon name
 */
export function getNodeIcon(type: NetworkNode['type']): string {
  switch (type) {
    case 'internet':
      return 'cloud';
    case 'router':
      return 'router-wireless';
    case 'extender':
      return 'access-point';
    case 'this_device':
      return 'cellphone';
    case 'device':
    default:
      return 'devices';
  }
}

/**
 * Load topology with discovered devices
 */
export async function loadTopologyWithDevices(
  latencyGateway?: number | null,
  latencyInternet?: number | null,
  packetLoss?: number | null
): Promise<NetworkTopology> {
  // Start with base topology
  let topology = createBaseTopology();

  // Update connection quality if we have metrics
  if (latencyGateway !== undefined || latencyInternet !== undefined) {
    topology = updateConnectionQuality(
      topology,
      latencyGateway ?? null,
      latencyInternet ?? null,
      packetLoss ?? null
    );
  }

  // Add recently discovered devices
  try {
    const devices = await getRecentDevices(24);
    if (devices.length > 0) {
      topology = addDiscoveredDevices(topology, devices);
    }
  } catch (err) {
    console.error('Error loading discovered devices:', err);
  }

  return topology;
}

/**
 * Calculate layout positions using a simple force simulation
 */
export function layoutTopology(topology: NetworkTopology): NetworkTopology {
  // Simple layout algorithm - position nodes in a tree-like structure
  const nodePositions: Map<string, { x: number; y: number }> = new Map();

  // Fixed positions for core nodes
  nodePositions.set('internet', { x: 0.5, y: 0.08 });
  nodePositions.set('router', { x: 0.5, y: 0.3 });
  nodePositions.set('this_device', { x: 0.3, y: 0.55 });

  // Position other devices
  const otherNodes = topology.nodes.filter(
    (n) => !['internet', 'router', 'this_device'].includes(n.id)
  );

  const devicesPerRow = 3;
  otherNodes.forEach((node, index) => {
    const row = Math.floor(index / devicesPerRow);
    const col = index % devicesPerRow;

    // Calculate horizontal position based on column
    const totalInRow = Math.min(devicesPerRow, otherNodes.length - row * devicesPerRow);
    const startX = 0.5 - ((totalInRow - 1) * 0.2) / 2;
    const x = startX + col * 0.2;

    // Vertical position
    const y = 0.55 + row * 0.18;

    nodePositions.set(node.id, { x, y });
  });

  // Update node positions
  const updatedNodes = topology.nodes.map((node) => ({
    ...node,
    position: nodePositions.get(node.id) || node.position || { x: 0.5, y: 0.5 },
  }));

  return {
    ...topology,
    nodes: updatedNodes,
  };
}
