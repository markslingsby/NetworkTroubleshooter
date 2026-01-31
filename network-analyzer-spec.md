# Network Analyzer - React Native App Specification

## Project Overview
Building a network debugging tool that helps users identify and diagnose network performance issues. The app provides granular statistics, device discovery, performance testing, issue classification, and visual network mapping.

## Tech Stack
- **Framework**: React Native
- **Target Platforms**: iOS and Android
- **Language**: TypeScript (preferred for type safety)
- **State Management**: React Context or Redux (TBD based on current implementation)
- **Storage**: AsyncStorage or SQLite for history persistence
- **Native Modules**: Required for low-level network operations

## Features to Implement (Priority Order)

---

## 1. Network Scanning & Device Discovery

### Requirements
- Discover all devices on the local network
- Identify device types (router, computer, phone, IoT, range extender)
- Collect MAC addresses, IP addresses, hostnames
- Measure signal strength (WiFi devices)
- Detect network topology including range extenders

### Technical Implementation

#### Libraries Needed
```json
{
  "react-native-network-info": "^5.2.1",
  "react-native-zeroconf": "^2.0.0",
  "react-native-ping": "^1.3.0"
}
```

#### Native Module Requirements
Create a native module for:
- **ARP scanning** (not available in JS)
- **WiFi signal strength** (RSSI)
- **Network interface details**

#### Data Structure
```typescript
interface NetworkDevice {
  id: string; // MAC address as unique identifier
  ipAddress: string;
  macAddress: string;
  hostname?: string;
  manufacturer?: string; // From MAC OUI lookup
  deviceType: 'router' | 'computer' | 'phone' | 'iot' | 'extender' | 'unknown';
  isGateway: boolean;
  signalStrength?: number; // RSSI in dBm
  lastSeen: Date;
  responseTime?: number; // Ping latency in ms
  services: ServiceInfo[]; // mDNS discovered services
}

interface ServiceInfo {
  name: string;
  type: string; // _http._tcp, _airplay._tcp, etc.
  port: number;
  txt?: Record<string, string>;
}

interface NetworkTopology {
  gateway: NetworkDevice;
  devices: NetworkDevice[];
  extenders: NetworkDevice[]; // Identified range extenders
  unreachable: string[]; // IPs that didn't respond
}
```

#### Implementation Steps
1. **Get network info**: Current IP, subnet mask, gateway
2. **Generate IP range**: Calculate all IPs in subnet
3. **Parallel discovery**:
   - ICMP ping sweep (check host availability)
   - ARP requests (get MAC addresses)
   - mDNS query (discover services)
4. **MAC OUI lookup**: Identify manufacturer from MAC prefix (use local database)
5. **Device classification**:
   - Router: Is gateway + manufacturer known
   - Extender: Same SSID as main router, different BSSID, or MAC indicates WiFi repeater
   - IoT: Limited services, specific manufacturers
   - Computer/Phone: HTTP, SMB, AFP services

#### Range Extender Detection Algorithm
```typescript
interface ExtenderDetectionCriteria {
  // Primary indicators
  sameSsidDifferentBssid: boolean; // Same network name, different AP MAC
  signalStrengthAnomaly: boolean; // Good signal but poor performance
  macIndicatesRepeater: boolean; // OUI database indicates repeater/extender
  
  // Secondary indicators
  latencySpike: boolean; // Significantly higher latency than expected
  doubleNat: boolean; // Detected via traceroute
  limitedBackhaul: boolean; // Half-duplex WiFi backhaul detected
}

function detectExtender(device: NetworkDevice, mainRouter: NetworkDevice): boolean {
  // Check if device is advertising same SSID but different BSSID
  // Check if manufacturer is known extender brand (Netgear EX, TP-Link RE, etc.)
  // Check if latency is >2x normal for signal strength
  // Return true if 2+ criteria match
}
```

#### API Interface
```typescript
class NetworkScanner {
  async discoverDevices(): Promise<NetworkTopology>;
  async refreshDevice(macAddress: string): Promise<NetworkDevice>;
  async identifyExtenders(): Promise<NetworkDevice[]>;
  stopScanning(): void;
}
```

---

## 2. Performance Tests

### Requirements
- Test multiple network layers to isolate issues
- Provide specific measurements with thresholds
- Run tests asynchronously with progress updates
- Store results for history tracking

### Test Suite

#### Test Categories
1. **Internet Connectivity**
   - DNS resolution (8.8.8.8, 1.1.1.1, ISP DNS)
   - External ping (ping to 8.8.8.8, 1.1.1.1)
   - HTTP connectivity (fetch from multiple CDNs)

2. **Gateway Performance**
   - Ping to gateway (min/max/avg/jitter)
   - Traceroute to external host
   - Gateway response consistency

3. **WiFi Quality**
   - Signal strength (RSSI)
   - Link speed (PHY rate)
   - Channel congestion (requires native module to scan channels)
   - Interference detection

4. **Local Network**
   - LAN ping tests (to other local devices)
   - mDNS resolution time
   - Local bandwidth test (if server available)

5. **DNS Performance**
   - Query time to multiple resolvers
   - Compare ISP DNS vs public DNS (Google, Cloudflare)
   - Failed query detection

#### Data Structures
```typescript
interface PerformanceTest {
  id: string;
  timestamp: Date;
  duration: number; // milliseconds
  results: TestResults;
}

interface TestResults {
  internet: InternetConnectivityResult;
  gateway: GatewayPerformanceResult;
  wifi: WiFiQualityResult;
  localNetwork: LocalNetworkResult;
  dns: DnsPerformanceResult;
}

interface InternetConnectivityResult {
  status: 'connected' | 'degraded' | 'disconnected';
  dnsResolution: {
    google: number; // ms
    cloudflare: number;
    isp: number;
  };
  ping: {
    host: string;
    min: number;
    max: number;
    avg: number;
    packetLoss: number; // percentage
  }[];
  httpConnectivity: boolean;
}

interface GatewayPerformanceResult {
  status: 'good' | 'degraded' | 'poor';
  ping: {
    min: number;
    max: number;
    avg: number;
    jitter: number;
    packetLoss: number;
  };
  hops: number; // From traceroute
  gatewayReachable: boolean;
}

interface WiFiQualityResult {
  status: 'excellent' | 'good' | 'fair' | 'poor';
  rssi: number; // Signal strength in dBm
  linkSpeed: number; // Mbps
  frequency: number; // 2.4 or 5 GHz
  channel: number;
  channelWidth: number; // 20, 40, 80, 160 MHz
  congestion?: number; // 0-100 if detectable
  interference?: 'low' | 'medium' | 'high';
}

interface LocalNetworkResult {
  status: 'good' | 'degraded' | 'poor';
  devicesReachable: number;
  averageLatency: number;
  mdnsResolutionTime: number;
}

interface DnsPerformanceResult {
  status: 'good' | 'degraded' | 'poor';
  resolvers: {
    name: string;
    ip: string;
    avgQueryTime: number;
    successRate: number; // 0-100
  }[];
  recommendedResolver?: string;
}
```

#### Performance Thresholds
```typescript
const THRESHOLDS = {
  ping: {
    excellent: 10, // ms
    good: 30,
    fair: 100,
    poor: 100, // anything above
  },
  jitter: {
    excellent: 5, // ms
    good: 15,
    fair: 30,
  },
  rssi: {
    excellent: -50, // dBm
    good: -65,
    fair: -75,
    poor: -75, // anything below
  },
  dns: {
    excellent: 20, // ms
    good: 50,
    fair: 100,
  },
  packetLoss: {
    acceptable: 1, // percentage
    poor: 5,
  },
};
```

#### API Interface
```typescript
class PerformanceTestRunner {
  async runFullDiagnostic(): Promise<PerformanceTest>;
  async runQuickTest(): Promise<Partial<PerformanceTest>>; // Subset for faster results
  async testInternet(): Promise<InternetConnectivityResult>;
  async testGateway(): Promise<GatewayPerformanceResult>;
  async testWiFi(): Promise<WiFiQualityResult>;
  async testLocalNetwork(): Promise<LocalNetworkResult>;
  async testDNS(): Promise<DnsPerformanceResult>;
  
  // Event emitter for progress
  onProgress(callback: (progress: TestProgress) => void): void;
}

interface TestProgress {
  stage: string;
  percentage: number;
  currentTest: string;
}
```

---

## 3. Issue Classification Algorithm

### Requirements
- Analyze test results to identify root causes
- Provide specific, actionable recommendations
- Prioritize issues by severity and impact
- Use simple language for end users

### Issue Classification

#### Issue Types
```typescript
type IssueCategory = 
  | 'isp'           // Internet Service Provider
  | 'router'        // Router/Gateway
  | 'wifi'          // WiFi connection
  | 'extender'      // Range extender
  | 'dns'           // DNS resolution
  | 'device'        // Local device
  | 'congestion'    // Network congestion
  | 'external';     // External service

type IssueSeverity = 'critical' | 'high' | 'medium' | 'low';

interface NetworkIssue {
  id: string;
  category: IssueCategory;
  severity: IssueSeverity;
  title: string;
  description: string;
  impact: string;
  recommendations: Recommendation[];
  affectedDevices?: string[]; // MAC addresses
  detectedAt: Date;
  confidence: number; // 0-100, how confident we are in this diagnosis
}

interface Recommendation {
  action: string;
  difficulty: 'easy' | 'medium' | 'advanced';
  estimatedImpact: 'high' | 'medium' | 'low';
  steps?: string[];
}
```

#### Classification Rules

```typescript
class IssueClassifier {
  classify(results: TestResults, topology: NetworkTopology): NetworkIssue[] {
    const issues: NetworkIssue[] = [];
    
    // Rule-based classification
    issues.push(...this.checkInternetIssues(results.internet));
    issues.push(...this.checkRouterIssues(results.gateway));
    issues.push(...this.checkWiFiIssues(results.wifi));
    issues.push(...this.checkExtenderIssues(topology, results));
    issues.push(...this.checkDNSIssues(results.dns));
    issues.push(...this.checkCongestionIssues(results.localNetwork, topology));
    
    // Sort by severity
    return issues.sort((a, b) => 
      this.getSeverityScore(b.severity) - this.getSeverityScore(a.severity)
    );
  }
  
  private checkInternetIssues(internet: InternetConnectivityResult): NetworkIssue[] {
    const issues: NetworkIssue[] = [];
    
    if (internet.status === 'disconnected') {
      issues.push({
        id: 'isp-no-connection',
        category: 'isp',
        severity: 'critical',
        title: 'No Internet Connection',
        description: 'Cannot reach external servers. Your router may be connected but your ISP is not providing internet access.',
        impact: 'You cannot access any internet services.',
        recommendations: [
          {
            action: 'Restart your modem and router',
            difficulty: 'easy',
            estimatedImpact: 'high',
            steps: [
              'Unplug your modem and router',
              'Wait 30 seconds',
              'Plug modem back in, wait for lights to stabilize',
              'Plug router back in',
              'Wait 2 minutes and test again'
            ]
          },
          {
            action: 'Contact your Internet Service Provider',
            difficulty: 'easy',
            estimatedImpact: 'high'
          }
        ],
        detectedAt: new Date(),
        confidence: 95
      });
    }
    
    if (internet.ping.some(p => p.packetLoss > THRESHOLDS.packetLoss.poor)) {
      issues.push({
        id: 'isp-packet-loss',
        category: 'isp',
        severity: 'high',
        title: 'High Packet Loss Detected',
        description: `${internet.ping[0].packetLoss.toFixed(1)}% of data packets are being lost, causing slow and unreliable connections.`,
        impact: 'Video calls will freeze, web pages will load slowly, and online gaming will be laggy.',
        recommendations: [
          {
            action: 'Check physical cable connections',
            difficulty: 'easy',
            estimatedImpact: 'medium',
            steps: [
              'Ensure all cables are firmly connected',
              'Look for damaged cables',
              'Replace any worn ethernet cables'
            ]
          },
          {
            action: 'Contact ISP to check line quality',
            difficulty: 'easy',
            estimatedImpact: 'high'
          }
        ],
        detectedAt: new Date(),
        confidence: 85
      });
    }
    
    return issues;
  }
  
  private checkWiFiIssues(wifi: WiFiQualityResult): NetworkIssue[] {
    const issues: NetworkIssue[] = [];
    
    if (wifi.rssi < THRESHOLDS.rssi.poor) {
      issues.push({
        id: 'wifi-weak-signal',
        category: 'wifi',
        severity: 'high',
        title: 'Weak WiFi Signal',
        description: `Signal strength is ${wifi.rssi} dBm, which is poor. You're too far from the router or there are obstacles blocking the signal.`,
        impact: 'Slow speeds, frequent disconnections, and unreliable connectivity.',
        recommendations: [
          {
            action: 'Move closer to the router',
            difficulty: 'easy',
            estimatedImpact: 'high'
          },
          {
            action: 'Remove obstacles between you and the router',
            difficulty: 'easy',
            estimatedImpact: 'medium',
            steps: [
              'Avoid placing router behind furniture or in closets',
              'Keep router away from metal objects',
              'Elevate router off the floor'
            ]
          },
          {
            action: 'Consider a WiFi range extender or mesh system',
            difficulty: 'medium',
            estimatedImpact: 'high'
          }
        ],
        detectedAt: new Date(),
        confidence: 90
      });
    }
    
    if (wifi.frequency === 2.4 && wifi.congestion && wifi.congestion > 60) {
      issues.push({
        id: 'wifi-congestion-2ghz',
        category: 'congestion',
        severity: 'medium',
        title: '2.4GHz Band Congestion',
        description: 'The 2.4GHz WiFi band is crowded with many nearby networks competing for the same channels.',
        impact: 'Reduced speeds and occasional disconnections.',
        recommendations: [
          {
            action: 'Switch to 5GHz WiFi if available',
            difficulty: 'easy',
            estimatedImpact: 'high',
            steps: [
              'Look for a network name ending in "5G" or "5GHz"',
              'Connect to that network instead'
            ]
          },
          {
            action: 'Change WiFi channel in router settings',
            difficulty: 'advanced',
            estimatedImpact: 'medium'
          }
        ],
        detectedAt: new Date(),
        confidence: 75
      });
    }
    
    return issues;
  }
  
  private checkExtenderIssues(topology: NetworkTopology, results: TestResults): NetworkIssue[] {
    const issues: NetworkIssue[] = [];
    
    topology.extenders.forEach(extender => {
      if (extender.responseTime && extender.responseTime > THRESHOLDS.ping.fair) {
        issues.push({
          id: `extender-poor-performance-${extender.id}`,
          category: 'extender',
          severity: 'medium',
          title: 'Range Extender Performance Issue',
          description: `Your WiFi extender (${extender.hostname || extender.ipAddress}) is adding significant latency (${extender.responseTime}ms).`,
          impact: 'Devices connected through this extender will experience slower speeds.',
          recommendations: [
            {
              action: 'Reposition the extender',
              difficulty: 'easy',
              estimatedImpact: 'high',
              steps: [
                'Place extender halfway between router and dead zone',
                'Ensure extender has good signal to main router',
                'Avoid placing near metal objects or microwaves'
              ]
            },
            {
              action: 'Use ethernet backhaul if possible',
              difficulty: 'medium',
              estimatedImpact: 'high'
            },
            {
              action: 'Consider upgrading to mesh WiFi system',
              difficulty: 'medium',
              estimatedImpact: 'high'
            }
          ],
          affectedDevices: [extender.id],
          detectedAt: new Date(),
          confidence: 80
        });
      }
    });
    
    return issues;
  }
  
  private checkRouterIssues(gateway: GatewayPerformanceResult): NetworkIssue[] {
    const issues: NetworkIssue[] = [];
    
    if (gateway.ping.jitter > THRESHOLDS.jitter.fair) {
      issues.push({
        id: 'router-high-jitter',
        category: 'router',
        severity: 'medium',
        title: 'Unstable Router Performance',
        description: `High jitter (${gateway.ping.jitter.toFixed(1)}ms) indicates inconsistent router performance.`,
        impact: 'Video calls may stutter, gaming will have lag spikes.',
        recommendations: [
          {
            action: 'Restart your router',
            difficulty: 'easy',
            estimatedImpact: 'medium'
          },
          {
            action: 'Update router firmware',
            difficulty: 'medium',
            estimatedImpact: 'medium'
          },
          {
            action: 'Check for bandwidth-heavy devices',
            difficulty: 'easy',
            estimatedImpact: 'low',
            steps: [
              'Identify devices doing large downloads',
              'Pause non-essential transfers',
              'Enable QoS in router settings if available'
            ]
          }
        ],
        detectedAt: new Date(),
        confidence: 70
      });
    }
    
    return issues;
  }
  
  private checkDNSIssues(dns: DnsPerformanceResult): NetworkIssue[] {
    const issues: NetworkIssue[] = [];
    
    const ispDns = dns.resolvers.find(r => r.name.includes('ISP'));
    const publicDns = dns.resolvers.filter(r => !r.name.includes('ISP'));
    
    if (ispDns && publicDns.length > 0) {
      const avgPublicDnsTime = publicDns.reduce((sum, r) => sum + r.avgQueryTime, 0) / publicDns.length;
      
      if (ispDns.avgQueryTime > avgPublicDnsTime * 2 && ispDns.avgQueryTime > THRESHOLDS.dns.fair) {
        issues.push({
          id: 'dns-slow-isp',
          category: 'dns',
          severity: 'low',
          title: 'Slow DNS Resolution',
          description: `Your ISP's DNS servers are slow (${ispDns.avgQueryTime.toFixed(0)}ms). Public DNS servers are much faster (${avgPublicDnsTime.toFixed(0)}ms).`,
          impact: 'Websites take longer to start loading.',
          recommendations: [
            {
              action: 'Switch to Google DNS (8.8.8.8, 8.8.4.4)',
              difficulty: 'medium',
              estimatedImpact: 'medium'
            },
            {
              action: 'Switch to Cloudflare DNS (1.1.1.1, 1.0.0.1)',
              difficulty: 'medium',
              estimatedImpact: 'medium'
            }
          ],
          detectedAt: new Date(),
          confidence: 85
        });
      }
    }
    
    return issues;
  }
  
  private checkCongestionIssues(localNetwork: LocalNetworkResult, topology: NetworkTopology): NetworkIssue[] {
    const issues: NetworkIssue[] = [];
    
    if (topology.devices.length > 20 && localNetwork.averageLatency > THRESHOLDS.ping.good) {
      issues.push({
        id: 'network-congestion',
        category: 'congestion',
        severity: 'medium',
        title: 'Network Congestion Detected',
        description: `${topology.devices.length} devices are connected. This may be overwhelming your router.`,
        impact: 'All devices will experience slower network performance.',
        recommendations: [
          {
            action: 'Disconnect unused devices',
            difficulty: 'easy',
            estimatedImpact: 'medium'
          },
          {
            action: 'Upgrade to a router designed for more devices',
            difficulty: 'medium',
            estimatedImpact: 'high'
          },
          {
            action: 'Set up a separate guest network for IoT devices',
            difficulty: 'advanced',
            estimatedImpact: 'medium'
          }
        ],
        detectedAt: new Date(),
        confidence: 65
      });
    }
    
    return issues;
  }
  
  private getSeverityScore(severity: IssueSeverity): number {
    const scores = { critical: 4, high: 3, medium: 2, low: 1 };
    return scores[severity];
  }
}
```

---

## 4. Network Diagram Visualization

### Requirements
- Visual representation of network topology
- Highlight problematic areas with color coding
- Interactive (tap to see device details)
- Responsive to different screen sizes
- Smooth animations

### Visualization Approach

#### Libraries
```json
{
  "react-native-svg": "^13.14.0",
  "d3-force": "^3.0.0", // For graph layout
  "d3-hierarchy": "^3.1.2"
}
```

#### Data Structure
```typescript
interface NetworkGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
  layout: 'tree' | 'force' | 'circular';
}

interface GraphNode {
  id: string; // MAC address
  device: NetworkDevice;
  x: number; // Calculated position
  y: number;
  radius: number; // Node size based on device importance
  color: string; // Status color
  label: string;
  issues: NetworkIssue[]; // Issues affecting this device
}

interface GraphEdge {
  source: string; // MAC address
  target: string;
  quality: 'excellent' | 'good' | 'degraded' | 'poor';
  latency?: number;
  bandwidth?: number;
  width: number; // Line thickness based on connection quality
  color: string;
}
```

#### Color Scheme
```typescript
const COLORS = {
  nodes: {
    router: '#4A90E2',      // Blue
    computer: '#7B68EE',    // Purple
    phone: '#50C878',       // Green
    iot: '#F5A623',         // Orange
    extender: '#FF6B6B',    // Red (if issues)
    unknown: '#95A5A6',     // Gray
  },
  status: {
    excellent: '#27AE60',   // Green
    good: '#2ECC71',        // Light green
    degraded: '#F39C12',    // Orange
    poor: '#E74C3C',        // Red
    critical: '#C0392B',    // Dark red
  },
  edges: {
    excellent: '#27AE60',
    good: '#95E1D3',
    degraded: '#F39C12',
    poor: '#E74C3C',
  }
};
```

#### Layout Algorithm
```typescript
class NetworkGraphLayout {
  private width: number;
  private height: number;
  
  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
  }
  
  calculateLayout(topology: NetworkTopology, issues: NetworkIssue[]): NetworkGraph {
    // Use tree layout: router at center, devices around it
    const nodes = this.createNodes(topology, issues);
    const edges = this.createEdges(topology);
    
    // Position router at center
    const router = nodes.find(n => n.device.isGateway)!;
    router.x = this.width / 2;
    router.y = this.height / 2;
    router.radius = 40; // Larger for gateway
    
    // Position devices in concentric circles
    this.positionDevices(nodes, router);
    
    return { nodes, edges, layout: 'tree' };
  }
  
  private createNodes(topology: NetworkTopology, issues: NetworkIssue[]): GraphNode[] {
    return topology.devices.map(device => {
      const deviceIssues = issues.filter(i => 
        i.affectedDevices?.includes(device.id)
      );
      
      const worstSeverity = this.getWorstSeverity(deviceIssues);
      
      return {
        id: device.id,
        device,
        x: 0,
        y: 0,
        radius: device.isGateway ? 40 : 25,
        color: deviceIssues.length > 0 
          ? COLORS.status[worstSeverity] 
          : COLORS.nodes[device.deviceType],
        label: device.hostname || device.ipAddress,
        issues: deviceIssues,
      };
    });
  }
  
  private createEdges(topology: NetworkTopology): GraphEdge[] {
    const edges: GraphEdge[] = [];
    const gateway = topology.devices.find(d => d.isGateway)!;
    
    topology.devices.forEach(device => {
      if (device.id === gateway.id) return;
      
      // Determine connection quality based on latency
      let quality: GraphEdge['quality'] = 'excellent';
      if (device.responseTime) {
        if (device.responseTime > 100) quality = 'poor';
        else if (device.responseTime > 30) quality = 'degraded';
        else if (device.responseTime > 10) quality = 'good';
      }
      
      edges.push({
        source: gateway.id,
        target: device.id,
        quality,
        latency: device.responseTime,
        width: quality === 'excellent' ? 3 : quality === 'good' ? 2.5 : 2,
        color: COLORS.edges[quality],
      });
    });
    
    return edges;
  }
  
  private positionDevices(nodes: GraphNode[], router: GraphNode): void {
    const devices = nodes.filter(n => n.id !== router.id);
    const angleStep = (2 * Math.PI) / devices.length;
    const radius = Math.min(this.width, this.height) * 0.35;
    
    devices.forEach((node, index) => {
      const angle = index * angleStep;
      node.x = router.x + radius * Math.cos(angle);
      node.y = router.y + radius * Math.sin(angle);
    });
  }
  
  private getWorstSeverity(issues: NetworkIssue[]): IssueSeverity {
    if (issues.some(i => i.severity === 'critical')) return 'critical';
    if (issues.some(i => i.severity === 'high')) return 'high';
    if (issues.some(i => i.severity === 'medium')) return 'medium';
    return 'low';
  }
}
```

#### React Component Structure
```typescript
// NetworkDiagram.tsx
interface NetworkDiagramProps {
  topology: NetworkTopology;
  issues: NetworkIssue[];
  onDevicePress: (device: NetworkDevice) => void;
}

export const NetworkDiagram: React.FC<NetworkDiagramProps> = ({
  topology,
  issues,
  onDevicePress
}) => {
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [graph, setGraph] = useState<NetworkGraph | null>(null);
  
  useEffect(() => {
    if (dimensions.width > 0) {
      const layout = new NetworkGraphLayout(dimensions.width, dimensions.height);
      setGraph(layout.calculateLayout(topology, issues));
    }
  }, [topology, issues, dimensions]);
  
  if (!graph) return <View />;
  
  return (
    <View onLayout={(e) => setDimensions(e.nativeEvent.layout)}>
      <Svg width={dimensions.width} height={dimensions.height}>
        {/* Render edges first (so they appear behind nodes) */}
        {graph.edges.map((edge, i) => (
          <NetworkEdge key={i} edge={edge} nodes={graph.nodes} />
        ))}
        
        {/* Render nodes */}
        {graph.nodes.map(node => (
          <NetworkNode 
            key={node.id} 
            node={node} 
            onPress={() => onDevicePress(node.device)}
          />
        ))}
        
        {/* Legend */}
        <NetworkLegend x={20} y={dimensions.height - 100} />
      </Svg>
    </View>
  );
};

// NetworkNode.tsx
interface NetworkNodeProps {
  node: GraphNode;
  onPress: () => void;
}

const NetworkNode: React.FC<NetworkNodeProps> = ({ node, onPress }) => {
  return (
    <G onPress={onPress}>
      {/* Outer ring for issues */}
      {node.issues.length > 0 && (
        <Circle
          cx={node.x}
          cy={node.y}
          r={node.radius + 5}
          fill="none"
          stroke={COLORS.status.poor}
          strokeWidth={2}
          opacity={0.6}
        />
      )}
      
      {/* Main circle */}
      <Circle
        cx={node.x}
        cy={node.y}
        r={node.radius}
        fill={node.color}
        opacity={0.9}
      />
      
      {/* Icon (simplified) */}
      <Text
        x={node.x}
        y={node.y}
        textAnchor="middle"
        fontSize={node.device.isGateway ? 24 : 16}
        fill="white"
        alignmentBaseline="central"
      >
        {this.getDeviceIcon(node.device.deviceType)}
      </Text>
      
      {/* Label */}
      <Text
        x={node.x}
        y={node.y + node.radius + 15}
        textAnchor="middle"
        fontSize={10}
        fill="#333"
      >
        {node.label}
      </Text>
    </G>
  );
  
  private getDeviceIcon(type: string): string {
    const icons = {
      router: '📡',
      computer: '💻',
      phone: '📱',
      iot: '🔌',
      extender: '📶',
      unknown: '❓',
    };
    return icons[type] || icons.unknown;
  }
};

// NetworkEdge.tsx
interface NetworkEdgeProps {
  edge: GraphEdge;
  nodes: GraphNode[];
}

const NetworkEdge: React.FC<NetworkEdgeProps> = ({ edge, nodes }) => {
  const source = nodes.find(n => n.id === edge.source)!;
  const target = nodes.find(n => n.id === edge.target)!;
  
  return (
    <Line
      x1={source.x}
      y1={source.y}
      x2={target.x}
      y2={target.y}
      stroke={edge.color}
      strokeWidth={edge.width}
      opacity={0.6}
    />
  );
};
```

#### Interactive Features
```typescript
// DeviceDetailsModal.tsx
interface DeviceDetailsModalProps {
  device: NetworkDevice | null;
  issues: NetworkIssue[];
  onClose: () => void;
}

export const DeviceDetailsModal: React.FC<DeviceDetailsModalProps> = ({
  device,
  issues,
  onClose
}) => {
  if (!device) return null;
  
  const deviceIssues = issues.filter(i => 
    i.affectedDevices?.includes(device.id)
  );
  
  return (
    <Modal visible={!!device} animationType="slide">
      <View>
        <Text>{device.hostname || 'Unknown Device'}</Text>
        <Text>IP: {device.ipAddress}</Text>
        <Text>MAC: {device.macAddress}</Text>
        <Text>Type: {device.deviceType}</Text>
        {device.manufacturer && <Text>Manufacturer: {device.manufacturer}</Text>}
        {device.signalStrength && <Text>Signal: {device.signalStrength} dBm</Text>}
        {device.responseTime && <Text>Latency: {device.responseTime} ms</Text>}
        
        {deviceIssues.length > 0 && (
          <View>
            <Text>Issues Detected:</Text>
            {deviceIssues.map(issue => (
              <IssueCard key={issue.id} issue={issue} />
            ))}
          </View>
        )}
        
        <Button title="Close" onPress={onClose} />
      </View>
    </Modal>
  );
};
```

---

## 5. History Tracking & Trends

### Requirements
- Store test results over time
- Show performance trends (improving/degrading)
- Compare current state to historical baseline
- Detect patterns (e.g., "slow every evening")
- Export history data

### Data Storage

#### Database Schema (SQLite)
```sql
CREATE TABLE performance_tests (
  id TEXT PRIMARY KEY,
  timestamp INTEGER NOT NULL,
  duration INTEGER,
  results TEXT NOT NULL, -- JSON serialized TestResults
  device_count INTEGER,
  issues_detected INTEGER,
  overall_score REAL -- 0-100 calculated score
);

CREATE TABLE network_devices_history (
  id TEXT PRIMARY KEY,
  test_id TEXT NOT NULL,
  device_id TEXT NOT NULL, -- MAC address
  ip_address TEXT,
  hostname TEXT,
  device_type TEXT,
  signal_strength REAL,
  response_time REAL,
  is_gateway INTEGER,
  FOREIGN KEY (test_id) REFERENCES performance_tests(id)
);

CREATE TABLE issues_history (
  id TEXT PRIMARY KEY,
  test_id TEXT NOT NULL,
  category TEXT NOT NULL,
  severity TEXT NOT NULL,
  title TEXT NOT NULL,
  confidence REAL,
  FOREIGN KEY (test_id) REFERENCES performance_tests(id)
);

CREATE INDEX idx_tests_timestamp ON performance_tests(timestamp);
CREATE INDEX idx_devices_test_id ON network_devices_history(test_id);
CREATE INDEX idx_devices_device_id ON network_devices_history(device_id);
CREATE INDEX idx_issues_test_id ON issues_history(test_id);
```

#### Data Models
```typescript
interface PerformanceHistory {
  tests: PerformanceTest[];
  timeRange: {
    start: Date;
    end: Date;
  };
  statistics: HistoryStatistics;
}

interface HistoryStatistics {
  totalTests: number;
  averageScore: number;
  trendDirection: 'improving' | 'stable' | 'degrading';
  commonIssues: {
    category: IssueCategory;
    occurrences: number;
    percentage: number;
  }[];
  peakPerformanceTime?: {
    hour: number; // 0-23
    averageScore: number;
  };
  worstPerformanceTime?: {
    hour: number;
    averageScore: number;
  };
}

interface TrendData {
  metric: 'ping' | 'jitter' | 'rssi' | 'dns' | 'score';
  dataPoints: {
    timestamp: Date;
    value: number;
  }[];
  trend: 'improving' | 'stable' | 'degrading';
  changePercentage: number; // % change over period
}
```

#### Storage Service
```typescript
class HistoryService {
  private db: SQLiteDatabase;
  
  async saveTest(test: PerformanceTest, topology: NetworkTopology): Promise<void> {
    const score = this.calculateOverallScore(test.results);
    
    await this.db.runAsync(
      `INSERT INTO performance_tests (id, timestamp, duration, results, device_count, issues_detected, overall_score)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        test.id,
        test.timestamp.getTime(),
        test.duration,
        JSON.stringify(test.results),
        topology.devices.length,
        // Issues would be counted separately
        0,
        score
      ]
    );
    
    // Save device snapshots
    for (const device of topology.devices) {
      await this.db.runAsync(
        `INSERT INTO network_devices_history 
         (id, test_id, device_id, ip_address, hostname, device_type, signal_strength, response_time, is_gateway)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          `${test.id}-${device.id}`,
          test.id,
          device.id,
          device.ipAddress,
          device.hostname,
          device.deviceType,
          device.signalStrength,
          device.responseTime,
          device.isGateway ? 1 : 0
        ]
      );
    }
  }
  
  async getHistory(
    startDate: Date,
    endDate: Date = new Date()
  ): Promise<PerformanceHistory> {
    const tests = await this.db.getAllAsync<any>(
      `SELECT * FROM performance_tests 
       WHERE timestamp >= ? AND timestamp <= ?
       ORDER BY timestamp ASC`,
      [startDate.getTime(), endDate.getTime()]
    );
    
    const parsedTests: PerformanceTest[] = tests.map(t => ({
      id: t.id,
      timestamp: new Date(t.timestamp),
      duration: t.duration,
      results: JSON.parse(t.results)
    }));
    
    const statistics = await this.calculateStatistics(parsedTests);
    
    return {
      tests: parsedTests,
      timeRange: { start: startDate, end: endDate },
      statistics
    };
  }
  
  async getTrendData(
    metric: TrendData['metric'],
    days: number = 7
  ): Promise<TrendData> {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);
    
    const tests = await this.db.getAllAsync<any>(
      `SELECT timestamp, results FROM performance_tests 
       WHERE timestamp >= ?
       ORDER BY timestamp ASC`,
      [startDate.getTime()]
    );
    
    const dataPoints = tests.map(t => ({
      timestamp: new Date(t.timestamp),
      value: this.extractMetricValue(JSON.parse(t.results), metric)
    }));
    
    const trend = this.calculateTrend(dataPoints);
    
    return {
      metric,
      dataPoints,
      trend: trend.direction,
      changePercentage: trend.change
    };
  }
  
  private calculateOverallScore(results: TestResults): number {
    // Weighted scoring algorithm
    let score = 100;
    
    // Internet connectivity (30%)
    if (results.internet.status === 'disconnected') score -= 30;
    else if (results.internet.status === 'degraded') score -= 15;
    
    // Gateway performance (25%)
    if (results.gateway.status === 'poor') score -= 25;
    else if (results.gateway.status === 'degraded') score -= 12;
    
    // WiFi quality (25%)
    if (results.wifi.status === 'poor') score -= 25;
    else if (results.wifi.status === 'fair') score -= 12;
    else if (results.wifi.status === 'good') score -= 6;
    
    // DNS performance (10%)
    if (results.dns.status === 'poor') score -= 10;
    else if (results.dns.status === 'degraded') score -= 5;
    
    // Local network (10%)
    if (results.localNetwork.status === 'poor') score -= 10;
    else if (results.localNetwork.status === 'degraded') score -= 5;
    
    return Math.max(0, Math.min(100, score));
  }
  
  private async calculateStatistics(tests: PerformanceTest[]): Promise<HistoryStatistics> {
    const scores = tests.map(t => this.calculateOverallScore(t.results));
    const averageScore = scores.reduce((a, b) => a + b, 0) / scores.length;
    
    // Calculate trend
    const recentScores = scores.slice(-5);
    const olderScores = scores.slice(0, 5);
    const recentAvg = recentScores.reduce((a, b) => a + b, 0) / recentScores.length;
    const olderAvg = olderScores.reduce((a, b) => a + b, 0) / olderScores.length;
    
    let trendDirection: HistoryStatistics['trendDirection'] = 'stable';
    if (recentAvg > olderAvg + 5) trendDirection = 'improving';
    else if (recentAvg < olderAvg - 5) trendDirection = 'degrading';
    
    // Analyze time-of-day patterns
    const hourlyScores: Record<number, number[]> = {};
    tests.forEach(test => {
      const hour = test.timestamp.getHours();
      if (!hourlyScores[hour]) hourlyScores[hour] = [];
      hourlyScores[hour].push(this.calculateOverallScore(test.results));
    });
    
    const hourlyAverages = Object.entries(hourlyScores).map(([hour, scores]) => ({
      hour: parseInt(hour),
      averageScore: scores.reduce((a, b) => a + b, 0) / scores.length
    }));
    
    const peakPerformanceTime = hourlyAverages.reduce((best, current) => 
      current.averageScore > best.averageScore ? current : best
    );
    
    const worstPerformanceTime = hourlyAverages.reduce((worst, current) => 
      current.averageScore < worst.averageScore ? current : worst
    );
    
    return {
      totalTests: tests.length,
      averageScore,
      trendDirection,
      commonIssues: [], // Would need to query issues_history table
      peakPerformanceTime,
      worstPerformanceTime
    };
  }
  
  private extractMetricValue(results: TestResults, metric: TrendData['metric']): number {
    switch (metric) {
      case 'ping':
        return results.gateway.ping.avg;
      case 'jitter':
        return results.gateway.ping.jitter;
      case 'rssi':
        return results.wifi.rssi;
      case 'dns':
        return results.dns.resolvers[0]?.avgQueryTime || 0;
      case 'score':
        return this.calculateOverallScore(results);
      default:
        return 0;
    }
  }
  
  private calculateTrend(dataPoints: TrendData['dataPoints']): {
    direction: 'improving' | 'stable' | 'degrading';
    change: number;
  } {
    if (dataPoints.length < 2) {
      return { direction: 'stable', change: 0 };
    }
    
    // Simple linear regression
    const firstHalf = dataPoints.slice(0, Math.floor(dataPoints.length / 2));
    const secondHalf = dataPoints.slice(Math.floor(dataPoints.length / 2));
    
    const firstAvg = firstHalf.reduce((sum, dp) => sum + dp.value, 0) / firstHalf.length;
    const secondAvg = secondHalf.reduce((sum, dp) => sum + dp.value, 0) / secondHalf.length;
    
    const changePercentage = ((secondAvg - firstAvg) / firstAvg) * 100;
    
    let direction: 'improving' | 'stable' | 'degrading' = 'stable';
    if (changePercentage > 5) direction = 'improving';
    else if (changePercentage < -5) direction = 'degrading';
    
    return { direction, change: changePercentage };
  }
}
```

#### Visualization Components
```typescript
// HistoryChart.tsx
import { LineChart } from 'react-native-chart-kit';

interface HistoryChartProps {
  trendData: TrendData;
  width: number;
  height: number;
}

export const HistoryChart: React.FC<HistoryChartProps> = ({
  trendData,
  width,
  height
}) => {
  const chartData = {
    labels: trendData.dataPoints.map(dp => 
      dp.timestamp.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    ),
    datasets: [{
      data: trendData.dataPoints.map(dp => dp.value),
      color: (opacity = 1) => `rgba(74, 144, 226, ${opacity})`,
      strokeWidth: 2
    }]
  };
  
  return (
    <View>
      <Text>
        {trendData.metric.toUpperCase()} Trend: {trendData.trend}
        {trendData.changePercentage > 0 ? ' ↑' : ' ↓'} 
        {Math.abs(trendData.changePercentage).toFixed(1)}%
      </Text>
      <LineChart
        data={chartData}
        width={width}
        height={height}
        chartConfig={{
          backgroundColor: '#fff',
          backgroundGradientFrom: '#fff',
          backgroundGradientTo: '#fff',
          decimalPlaces: 1,
          color: (opacity = 1) => `rgba(74, 144, 226, ${opacity})`,
        }}
        bezier
      />
    </View>
  );
};

// HistoryScreen.tsx
export const HistoryScreen: React.FC = () => {
  const [timeRange, setTimeRange] = useState<'day' | 'week' | 'month'>('week');
  const [selectedMetric, setSelectedMetric] = useState<TrendData['metric']>('score');
  const [trendData, setTrendData] = useState<TrendData | null>(null);
  
  useEffect(() => {
    loadTrendData();
  }, [timeRange, selectedMetric]);
  
  const loadTrendData = async () => {
    const days = timeRange === 'day' ? 1 : timeRange === 'week' ? 7 : 30;
    const historyService = new HistoryService(db);
    const data = await historyService.getTrendData(selectedMetric, days);
    setTrendData(data);
  };
  
  return (
    <ScrollView>
      <View>
        {/* Time range selector */}
        <SegmentedControl
          values={['Day', 'Week', 'Month']}
          selectedIndex={timeRange === 'day' ? 0 : timeRange === 'week' ? 1 : 2}
          onChange={(e) => {
            const ranges = ['day', 'week', 'month'];
            setTimeRange(ranges[e.nativeEvent.selectedSegmentIndex]);
          }}
        />
        
        {/* Metric selector */}
        <Picker
          selectedValue={selectedMetric}
          onValueChange={setSelectedMetric}
        >
          <Picker.Item label="Overall Score" value="score" />
          <Picker.Item label="Gateway Ping" value="ping" />
          <Picker.Item label="Jitter" value="jitter" />
          <Picker.Item label="WiFi Signal" value="rssi" />
          <Picker.Item label="DNS Speed" value="dns" />
        </Picker>
        
        {/* Chart */}
        {trendData && (
          <HistoryChart
            trendData={trendData}
            width={Dimensions.get('window').width - 40}
            height={220}
          />
        )}
        
        {/* Statistics cards */}
        <StatisticsCards />
        
        {/* Export button */}
        <Button title="Export History" onPress={exportHistory} />
      </View>
    </ScrollView>
  );
};
```

---

## Implementation Guidelines

### Development Phases

**Phase 1: Foundation (Week 1)**
- Set up TypeScript types and interfaces
- Implement basic network scanner with ARP and ping
- Create native modules for WiFi signal strength and ARP scanning
- Set up SQLite database schema

**Phase 2: Core Testing (Week 2)**
- Implement performance test runner
- Add all test categories (Internet, Gateway, WiFi, DNS, Local)
- Create test result storage and retrieval
- Build issue classification algorithm

**Phase 3: Visualization (Week 3)**
- Implement network diagram component
- Add device details modal
- Create interactive graph with SVG
- Implement color coding and status indicators

**Phase 4: History & Polish (Week 4)**
- Implement history storage service
- Create trend analysis algorithms
- Build history visualization screens
- Add export functionality
- Performance optimization and testing

### Testing Requirements

```typescript
// __tests__/NetworkScanner.test.ts
describe('NetworkScanner', () => {
  it('should discover devices on local network', async () => {
    const scanner = new NetworkScanner();
    const topology = await scanner.discoverDevices();
    expect(topology.devices.length).toBeGreaterThan(0);
    expect(topology.gateway).toBeDefined();
  });
  
  it('should identify range extenders', async () => {
    // Mock data with known extender
    const topology = await scanner.discoverDevices();
    const extenders = await scanner.identifyExtenders();
    expect(extenders.length).toBeGreaterThanOrEqual(0);
  });
});

// __tests__/IssueClassifier.test.ts
describe('IssueClassifier', () => {
  it('should detect WiFi signal issues', () => {
    const classifier = new IssueClassifier();
    const results: TestResults = {
      wifi: { status: 'poor', rssi: -80, /* ... */ }
      // ... other results
    };
    const issues = classifier.classify(results, mockTopology);
    expect(issues.some(i => i.category === 'wifi')).toBe(true);
  });
  
  it('should prioritize issues by severity', () => {
    const issues = classifier.classify(mockResults, mockTopology);
    expect(issues[0].severity).toBe('critical');
  });
});
```

### Performance Considerations

- **Parallel scanning**: Run ping, ARP, and mDNS queries concurrently
- **Debouncing**: Avoid excessive re-scans when network changes
- **Progressive loading**: Show partial results while scanning continues
- **Caching**: Cache MAC OUI lookups and device information
- **Background processing**: Use native threads for intensive operations
- **Memory management**: Clean up old history data periodically

### Error Handling

```typescript
class NetworkError extends Error {
  constructor(
    message: string,
    public code: 'PERMISSION_DENIED' | 'NETWORK_UNAVAILABLE' | 'TIMEOUT' | 'UNKNOWN'
  ) {
    super(message);
  }
}

// Example usage
try {
  const topology = await scanner.discoverDevices();
} catch (error) {
  if (error instanceof NetworkError) {
    switch (error.code) {
      case 'PERMISSION_DENIED':
        // Show permission request UI
        break;
      case 'NETWORK_UNAVAILABLE':
        // Show "connect to WiFi" message
        break;
      case 'TIMEOUT':
        // Retry with timeout
        break;
    }
  }
}
```

### User Experience Guidelines

1. **Loading states**: Show progress for long-running operations
2. **Empty states**: Helpful messages when no issues detected
3. **Tooltips**: Explain technical terms in simple language
4. **Animations**: Smooth transitions between states
5. **Accessibility**: Proper labels, contrast ratios, screen reader support
6. **Offline support**: Cache last results, show when data is stale

---

## File Structure

```
src/
├── types/
│   ├── network.types.ts          # NetworkDevice, NetworkTopology
│   ├── performance.types.ts      # TestResults, PerformanceTest
│   ├── issues.types.ts           # NetworkIssue, Recommendation
│   └── history.types.ts          # PerformanceHistory, TrendData
├── services/
│   ├── NetworkScanner.ts         # Device discovery
│   ├── PerformanceTestRunner.ts  # Performance tests
│   ├── IssueClassifier.ts        # Issue detection
│   ├── HistoryService.ts         # Storage and retrieval
│   └── MacOuiLookup.ts          # MAC address lookup
├── native/
│   ├── ios/
│   │   ├── WiFiInfo.m           # WiFi signal strength
│   │   └── ARPScanner.m         # ARP requests
│   └── android/
│       ├── WiFiInfoModule.java
│       └── ARPScannerModule.java
├── components/
│   ├── NetworkDiagram/
│   │   ├── NetworkDiagram.tsx
│   │   ├── NetworkNode.tsx
│   │   ├── NetworkEdge.tsx
│   │   └── NetworkLegend.tsx
│   ├── History/
│   │   ├── HistoryChart.tsx
│   │   ├── StatisticsCards.tsx
│   │   └── TrendIndicator.tsx
│   └── shared/
│       ├── IssueCard.tsx
│       ├── DeviceDetailsModal.tsx
│       └── LoadingSpinner.tsx
├── screens/
│   ├── HomeScreen.tsx
│   ├── DiagnosticsScreen.tsx
│   ├── NetworkMapScreen.tsx
│   └── HistoryScreen.tsx
├── utils/
│   ├── thresholds.ts
│   ├── colors.ts
│   └── formatters.ts
└── constants/
    └── macOuiDatabase.ts         # Local MAC vendor database
```

---

## Next Steps

1. Review this specification and provide feedback
2. Set up React Native project structure if not already done
3. Implement native modules for iOS and Android
4. Start with Phase 1 (Foundation) implementation
5. Iterate and test each phase before moving to next

## Questions to Clarify

1. What native capabilities already exist in the current app?
2. Are there specific router brands/models to prioritize for router integration later?
3. What is the target minimum iOS/Android version?
4. Should history data sync across devices (cloud backup)?
5. Do you want premium features (e.g., advanced diagnostics behind paywall)?
