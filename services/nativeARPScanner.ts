/**
 * Native ARP Scanner Bridge
 *
 * Provides TypeScript interface to the native ARPScanner module for
 * reading ARP tables and performing ICMP-like ping sweeps.
 *
 * Requires Expo Development Build with the withARPScanner config plugin.
 */

import { NativeModules, NativeEventEmitter, Platform } from 'react-native';

/**
 * ARP table entry representing a device discovered via ARP cache
 */
export interface ARPEntry {
  /** IP address of the device */
  ipAddress: string;
  /** MAC address in format XX:XX:XX:XX:XX:XX */
  macAddress: string;
  /** ARP flags (platform-specific) */
  flags: string;
  /** Network interface name */
  device: string;
}

/**
 * Progress event for subnet scanning
 */
export interface ScanProgressEvent {
  current: number;
  total: number;
}

/**
 * Callback type for scan progress updates
 */
export type ScanProgressCallback = (progress: ScanProgressEvent) => void;

/**
 * Native module interface
 */
interface ARPScannerNativeModule {
  getARPTable(): Promise<ARPEntry[]>;
  pingHost(ipAddress: string, timeout: number): Promise<number | null>;
  pingSubnet(
    baseIP: string,
    start: number,
    end: number,
    timeout: number
  ): Promise<ARPEntry[]>;
  refreshARPTable(): Promise<ARPEntry[]>;
  isAvailable(): Promise<boolean>;
}

// Get the native module
const ARPScannerNative = NativeModules.ARPScanner as ARPScannerNativeModule | undefined;

// Event emitter for progress updates
let eventEmitter: NativeEventEmitter | null = null;
let progressSubscription: { remove: () => void } | null = null;

/**
 * Check if the native ARP scanner module is available
 * This will return false in Expo Go or web builds
 */
export async function isNativeARPScannerAvailable(): Promise<boolean> {
  if (!ARPScannerNative) {
    return false;
  }

  try {
    return await ARPScannerNative.isAvailable();
  } catch {
    return false;
  }
}

/**
 * Get the current ARP table from the system cache
 *
 * The ARP cache contains mappings of IP addresses to MAC addresses
 * for devices that have been recently communicated with.
 *
 * @returns Array of ARP entries with IP and MAC addresses
 */
export async function getARPTable(): Promise<ARPEntry[]> {
  if (!ARPScannerNative) {
    console.warn('Native ARP scanner not available. Using fallback.');
    return [];
  }

  try {
    const entries = await ARPScannerNative.getARPTable();
    return entries.map(normalizeARPEntry);
  } catch (error) {
    console.error('Error getting ARP table:', error);
    return [];
  }
}

/**
 * Ping a single host and measure response time
 *
 * Uses TCP connect or platform-specific ping methods to check
 * if a host is reachable.
 *
 * @param ipAddress IP address to ping
 * @param timeout Optional timeout in milliseconds (default 2000)
 * @returns Response time in ms, or null if host is unreachable
 */
export async function pingHost(
  ipAddress: string,
  timeout: number = 2000
): Promise<number | null> {
  if (!ARPScannerNative) {
    // Fallback: Try fetch to a common port
    return fallbackPing(ipAddress, timeout);
  }

  try {
    return await ARPScannerNative.pingHost(ipAddress, timeout);
  } catch (error) {
    console.error(`Error pinging host ${ipAddress}:`, error);
    return null;
  }
}

/**
 * Scan a subnet range for active hosts
 *
 * Pings each IP in the range and returns discovered hosts with
 * their ARP information (MAC address if available).
 *
 * @param baseIP Subnet base (e.g., "192.168.1")
 * @param start Starting host number (e.g., 1)
 * @param end Ending host number (e.g., 254)
 * @param timeout Timeout per host in ms (default 1000)
 * @param onProgress Optional callback for progress updates
 * @returns Array of discovered hosts with ARP data
 */
export async function pingSubnet(
  baseIP: string,
  start: number = 1,
  end: number = 254,
  timeout: number = 1000,
  onProgress?: ScanProgressCallback
): Promise<ARPEntry[]> {
  if (!ARPScannerNative) {
    // Fallback to HTTP-based scanning
    return fallbackSubnetScan(baseIP, start, end, timeout, onProgress);
  }

  // Set up progress listener
  if (onProgress && !eventEmitter) {
    eventEmitter = new NativeEventEmitter(NativeModules.ARPScanner);
  }

  if (onProgress && eventEmitter) {
    // Remove any existing subscription
    progressSubscription?.remove();

    progressSubscription = eventEmitter.addListener(
      'onScanProgress',
      (event: ScanProgressEvent) => {
        onProgress(event);
      }
    );
  }

  try {
    const entries = await ARPScannerNative.pingSubnet(baseIP, start, end, timeout);
    return entries.map(normalizeARPEntry);
  } catch (error) {
    console.error('Error scanning subnet:', error);
    return [];
  } finally {
    // Clean up progress listener
    progressSubscription?.remove();
    progressSubscription = null;
  }
}

/**
 * Refresh the ARP table by pinging known hosts
 *
 * This triggers the OS to update its ARP cache by attempting
 * to communicate with previously seen hosts.
 *
 * @returns Updated ARP table entries
 */
export async function refreshARPTable(): Promise<ARPEntry[]> {
  if (!ARPScannerNative) {
    return [];
  }

  try {
    const entries = await ARPScannerNative.refreshARPTable();
    return entries.map(normalizeARPEntry);
  } catch (error) {
    console.error('Error refreshing ARP table:', error);
    return [];
  }
}

/**
 * Normalize ARP entry data
 */
function normalizeARPEntry(entry: ARPEntry): ARPEntry {
  return {
    ipAddress: entry.ipAddress || '',
    macAddress: entry.macAddress ? entry.macAddress.toUpperCase() : '',
    flags: entry.flags || '',
    device: entry.device || '',
  };
}

/**
 * Fallback ping using HTTP fetch
 * Used when native module is not available
 */
async function fallbackPing(ipAddress: string, timeout: number): Promise<number | null> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  const startTime = Date.now();
  const ports = [80, 443];

  for (const port of ports) {
    const protocol = port === 443 ? 'https' : 'http';

    try {
      await fetch(`${protocol}://${ipAddress}:${port}/`, {
        method: 'HEAD',
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      return Date.now() - startTime;
    } catch {
      // Try next port
    }
  }

  clearTimeout(timeoutId);
  return null;
}

/**
 * Fallback subnet scan using HTTP fetch
 * Used when native module is not available
 */
async function fallbackSubnetScan(
  baseIP: string,
  start: number,
  end: number,
  timeout: number,
  onProgress?: ScanProgressCallback
): Promise<ARPEntry[]> {
  const discovered: ARPEntry[] = [];
  const total = end - start + 1;
  let completed = 0;

  const batchSize = 10;
  const ips: string[] = [];

  for (let i = start; i <= end; i++) {
    ips.push(`${baseIP}.${i}`);
  }

  // Process in batches
  for (let i = 0; i < ips.length; i += batchSize) {
    const batch = ips.slice(i, i + batchSize);

    const results = await Promise.all(
      batch.map(async (ip) => {
        const responseTime = await fallbackPing(ip, timeout);
        completed++;
        onProgress?.({ current: completed, total });

        if (responseTime !== null) {
          return {
            ipAddress: ip,
            macAddress: '', // Not available in fallback
            flags: '',
            device: '',
          };
        }
        return null;
      })
    );

    for (const result of results) {
      if (result) {
        discovered.push(result);
      }
    }
  }

  return discovered;
}

/**
 * Extended discovery result with manufacturer info
 */
export interface DiscoveryResult extends ARPEntry {
  manufacturer?: string;
  responseTime?: number;
  hostname?: string;
}

/**
 * Perform a comprehensive network discovery
 *
 * Combines ARP scanning with ping sweep and OUI lookup
 * to provide rich device information.
 *
 * @param subnet Subnet to scan (e.g., "192.168.1")
 * @param options Discovery options
 * @returns Array of discovered devices with manufacturer info
 */
export async function discoverNetworkDevices(
  subnet: string,
  options: {
    pingTimeout?: number;
    scanRange?: { start: number; end: number };
    onProgress?: ScanProgressCallback;
  } = {}
): Promise<DiscoveryResult[]> {
  const {
    pingTimeout = 1000,
    scanRange = { start: 1, end: 254 },
    onProgress,
  } = options;

  // First, get existing ARP entries (fast)
  const arpEntries = await getARPTable();
  const arpMap = new Map<string, ARPEntry>();
  for (const entry of arpEntries) {
    arpMap.set(entry.ipAddress, entry);
  }

  // Then do ping sweep to find active hosts
  const pingResults = await pingSubnet(
    subnet,
    scanRange.start,
    scanRange.end,
    pingTimeout,
    onProgress
  );

  // Merge results
  const results: DiscoveryResult[] = [];

  for (const ping of pingResults) {
    const arpEntry = arpMap.get(ping.ipAddress) || ping;

    results.push({
      ipAddress: ping.ipAddress,
      macAddress: arpEntry.macAddress || ping.macAddress,
      flags: arpEntry.flags || ping.flags,
      device: arpEntry.device || ping.device,
    });
  }

  // Also include ARP entries that weren't in ping results
  arpMap.forEach((entry, ip) => {
    if (!results.find((r) => r.ipAddress === ip)) {
      results.push({
        ipAddress: ip,
        macAddress: entry.macAddress,
        flags: entry.flags,
        device: entry.device,
      });
    }
  });

  return results;
}

export default {
  isNativeARPScannerAvailable,
  getARPTable,
  pingHost,
  pingSubnet,
  refreshARPTable,
  discoverNetworkDevices,
};
