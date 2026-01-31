import * as Network from 'expo-network';
import { saveDiscoveredDevice } from './localStorage';
import { lookupManufacturer } from './ouiLookup';
import {
  isNativeARPScannerAvailable,
  pingHost as nativePingHost,
  pingSubnet as nativePingSubnet,
  getARPTable,
  discoverNetworkDevices,
  type ARPEntry,
  type ScanProgressCallback,
} from './nativeARPScanner';
import type { DiscoveredDevice } from '@/types';

// Cache for native scanner availability
let _nativeScannerAvailable: boolean | null = null;

// Common HTTP ports to probe
const PROBE_PORTS = [80, 8080, 443, 8443, 3000, 5000];

// Timeout for HTTP probes (ms)
const PROBE_TIMEOUT = 2000;

// Maximum concurrent probes
const MAX_CONCURRENT_PROBES = 10;

/**
 * Check if native ARP scanner is available (caches result)
 */
async function checkNativeScannerAvailable(): Promise<boolean> {
  if (_nativeScannerAvailable === null) {
    _nativeScannerAvailable = await isNativeARPScannerAvailable();
  }
  return _nativeScannerAvailable;
}

/**
 * Get MAC address for an IP from ARP table
 */
async function getMACForIP(ipAddress: string): Promise<string | undefined> {
  if (!(await checkNativeScannerAvailable())) {
    return undefined;
  }

  try {
    const arpTable = await getARPTable();
    const entry = arpTable.find((e) => e.ipAddress === ipAddress);
    return entry?.macAddress;
  } catch {
    return undefined;
  }
}

/**
 * Get the gateway IP from network info
 * Note: This is a best-effort approximation since Expo doesn't provide gateway directly
 */
export async function getSubnetFromGateway(): Promise<string | null> {
  try {
    const ip = await Network.getIpAddressAsync();
    if (!ip) return null;

    // Extract subnet (e.g., "192.168.1" from "192.168.1.105")
    const parts = ip.split('.');
    if (parts.length !== 4) return null;

    return `${parts[0]}.${parts[1]}.${parts[2]}`;
  } catch (error) {
    console.error('Error getting subnet:', error);
    return null;
  }
}

/**
 * Probe a single IP address using native ping or HTTP fallback
 */
async function probeIP(
  ipAddress: string,
  port: number,
  timeout: number = PROBE_TIMEOUT
): Promise<{ reachable: boolean; responseTime: number; hostname?: string }> {
  // Try native ping first if available
  if (await checkNativeScannerAvailable()) {
    const responseTime = await nativePingHost(ipAddress, timeout);
    if (responseTime !== null) {
      return { reachable: true, responseTime };
    }
    return { reachable: false, responseTime: 0 };
  }

  // Fallback to HTTP probe
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  const startTime = Date.now();
  const protocol = port === 443 || port === 8443 ? 'https' : 'http';
  const url = `${protocol}://${ipAddress}:${port}/`;

  try {
    const response = await fetch(url, {
      method: 'HEAD',
      signal: controller.signal,
      // @ts-ignore - React Native specific
      headers: {
        'Cache-Control': 'no-cache',
      },
    });

    clearTimeout(timeoutId);
    const responseTime = Date.now() - startTime;

    // Try to get hostname from response headers
    const hostname = response.headers.get('Server') || undefined;

    return { reachable: true, responseTime, hostname };
  } catch (error) {
    clearTimeout(timeoutId);
    return { reachable: false, responseTime: Date.now() - startTime };
  }
}

/**
 * Probe an IP address on multiple ports
 */
async function probeIPMultiPort(
  ipAddress: string
): Promise<{ reachable: boolean; responseTime: number; openPorts: number[]; hostname?: string }> {
  const openPorts: number[] = [];
  let fastestResponse = Infinity;
  let hostname: string | undefined;

  // Probe all ports concurrently
  const results = await Promise.all(
    PROBE_PORTS.map(async (port) => {
      const result = await probeIP(ipAddress, port);
      return { port, ...result };
    })
  );

  for (const result of results) {
    if (result.reachable) {
      openPorts.push(result.port);
      if (result.responseTime < fastestResponse) {
        fastestResponse = result.responseTime;
      }
      if (result.hostname && !hostname) {
        hostname = result.hostname;
      }
    }
  }

  return {
    reachable: openPorts.length > 0,
    responseTime: fastestResponse === Infinity ? 0 : fastestResponse,
    openPorts,
    hostname,
  };
}

/**
 * Guess device type from hostname, ports, and response
 */
function guessDeviceType(
  hostname?: string,
  openPorts?: number[],
  manufacturer?: string
): DiscoveredDevice['deviceType'] {
  // Check hostname patterns
  const lowerHostname = hostname?.toLowerCase() || '';
  const lowerManufacturer = manufacturer?.toLowerCase() || '';

  // Router indicators
  if (
    lowerHostname.includes('router') ||
    lowerHostname.includes('gateway') ||
    lowerManufacturer.includes('netgear') ||
    lowerManufacturer.includes('linksys') ||
    lowerManufacturer.includes('tp-link') ||
    lowerManufacturer.includes('asus')
  ) {
    return 'router';
  }

  // Phone indicators
  if (
    lowerHostname.includes('iphone') ||
    lowerHostname.includes('android') ||
    lowerHostname.includes('phone') ||
    lowerManufacturer.includes('apple') ||
    lowerManufacturer.includes('samsung')
  ) {
    return 'phone';
  }

  // Computer indicators
  if (
    lowerHostname.includes('macbook') ||
    lowerHostname.includes('desktop') ||
    lowerHostname.includes('laptop') ||
    lowerHostname.includes('pc')
  ) {
    return 'computer';
  }

  // IoT indicators (common ports)
  if (openPorts?.includes(1883) || openPorts?.includes(8883)) {
    // MQTT ports
    return 'iot';
  }

  return 'unknown';
}

/**
 * Scan the local network for devices
 * Uses native ping/ARP scanning when available, falls back to HTTP probing
 */
export async function probeLocalNetwork(
  onProgress?: (current: number, total: number) => void
): Promise<DiscoveredDevice[]> {
  const subnet = await getSubnetFromGateway();
  if (!subnet) {
    throw new Error('Could not determine network subnet');
  }

  const discoveredDevices: DiscoveredDevice[] = [];
  const useNative = await checkNativeScannerAvailable();

  if (useNative) {
    // Use native scanning for better results
    const progressCallback: ScanProgressCallback = (progress) => {
      onProgress?.(progress.current, progress.total);
    };

    const nativeResults = await discoverNetworkDevices(subnet, {
      pingTimeout: 1000,
      scanRange: { start: 1, end: 254 },
      onProgress: onProgress ? progressCallback : undefined,
    });

    // Convert native results to DiscoveredDevice format
    for (const result of nativeResults) {
      const manufacturer = result.macAddress
        ? lookupManufacturer(result.macAddress)
        : undefined;

      // Do additional HTTP probing for hostname and ports
      const httpResult = await probeIPMultiPort(result.ipAddress);

      const deviceType = guessDeviceType(
        httpResult.hostname,
        httpResult.openPorts,
        manufacturer || undefined
      );

      const device: DiscoveredDevice = {
        ipAddress: result.ipAddress,
        hostname: httpResult.hostname,
        macAddress: result.macAddress || undefined,
        manufacturer: manufacturer || undefined,
        openPorts: httpResult.openPorts,
        responseTime: httpResult.responseTime || 0,
        deviceType,
        lastSeen: new Date().toISOString(),
      };

      discoveredDevices.push(device);

      // Save to local storage
      try {
        await saveDiscoveredDevice(device);
      } catch (err) {
        console.error('Error saving discovered device:', err);
      }
    }

    return discoveredDevices;
  }

  // Fallback: HTTP-only scanning
  const ipsToScan: string[] = [];

  // Generate IP list (1-254, excluding broadcast and network addresses)
  for (let i = 1; i < 255; i++) {
    ipsToScan.push(`${subnet}.${i}`);
  }

  // Common router IPs to prioritize
  const priorityIPs = [`${subnet}.1`, `${subnet}.254`];
  const sortedIPs = [
    ...priorityIPs,
    ...ipsToScan.filter((ip) => !priorityIPs.includes(ip)),
  ];

  let completed = 0;
  const total = sortedIPs.length;

  // Process IPs in batches
  for (let i = 0; i < sortedIPs.length; i += MAX_CONCURRENT_PROBES) {
    const batch = sortedIPs.slice(i, i + MAX_CONCURRENT_PROBES);

    const results = await Promise.all(
      batch.map(async (ip) => {
        const result = await probeIPMultiPort(ip);
        completed++;
        onProgress?.(completed, total);
        return { ip, ...result };
      })
    );

    // Process successful probes
    for (const result of results) {
      if (result.reachable) {
        const deviceType = guessDeviceType(result.hostname, result.openPorts, undefined);

        const device: DiscoveredDevice = {
          ipAddress: result.ip,
          hostname: result.hostname,
          openPorts: result.openPorts,
          responseTime: result.responseTime,
          deviceType,
          lastSeen: new Date().toISOString(),
        };

        discoveredDevices.push(device);

        // Save to local storage
        try {
          await saveDiscoveredDevice(device);
        } catch (err) {
          console.error('Error saving discovered device:', err);
        }
      }
    }
  }

  return discoveredDevices;
}

/**
 * Quick scan - only probe common router IPs and gateway
 */
export async function quickProbe(): Promise<DiscoveredDevice[]> {
  const subnet = await getSubnetFromGateway();
  if (!subnet) {
    throw new Error('Could not determine network subnet');
  }

  const commonIPs = [
    `${subnet}.1`, // Common router IP
    `${subnet}.254`, // Some routers
  ];

  const discoveredDevices: DiscoveredDevice[] = [];

  const results = await Promise.all(
    commonIPs.map(async (ip) => {
      const result = await probeIPMultiPort(ip);
      return { ip, ...result };
    })
  );

  for (const result of results) {
    if (result.reachable) {
      const device: DiscoveredDevice = {
        ipAddress: result.ip,
        hostname: result.hostname,
        openPorts: result.openPorts,
        responseTime: result.responseTime,
        deviceType: 'router',
        lastSeen: new Date().toISOString(),
      };

      discoveredDevices.push(device);

      try {
        await saveDiscoveredDevice(device);
      } catch (err) {
        console.error('Error saving device:', err);
      }
    }
  }

  return discoveredDevices;
}

/**
 * Probe a specific IP address
 */
export async function probeSingleIP(ipAddress: string): Promise<DiscoveredDevice | null> {
  const result = await probeIPMultiPort(ipAddress);

  if (!result.reachable) {
    return null;
  }

  // Try to get MAC address from ARP table
  const macAddress = await getMACForIP(ipAddress);
  const manufacturer = macAddress ? lookupManufacturer(macAddress) : undefined;

  const device: DiscoveredDevice = {
    ipAddress,
    hostname: result.hostname,
    macAddress,
    manufacturer: manufacturer || undefined,
    openPorts: result.openPorts,
    responseTime: result.responseTime,
    deviceType: guessDeviceType(result.hostname, result.openPorts, manufacturer || undefined),
    lastSeen: new Date().toISOString(),
  };

  try {
    await saveDiscoveredDevice(device);
  } catch (err) {
    console.error('Error saving device:', err);
  }

  return device;
}

/**
 * Get current device's IP address
 */
export async function getDeviceIP(): Promise<string | null> {
  try {
    return await Network.getIpAddressAsync();
  } catch {
    return null;
  }
}

/**
 * Check if native network scanning is available
 */
export async function isNativeScanningAvailable(): Promise<boolean> {
  return checkNativeScannerAvailable();
}

/**
 * Get all devices from the ARP cache (fast, no scanning)
 * Only available when native module is loaded
 */
export async function getARPCacheDevices(): Promise<DiscoveredDevice[]> {
  if (!(await checkNativeScannerAvailable())) {
    return [];
  }

  try {
    const arpEntries = await getARPTable();
    const devices: DiscoveredDevice[] = [];

    for (const entry of arpEntries) {
      const manufacturer = entry.macAddress
        ? lookupManufacturer(entry.macAddress)
        : undefined;

      devices.push({
        ipAddress: entry.ipAddress,
        macAddress: entry.macAddress || undefined,
        manufacturer: manufacturer || undefined,
        openPorts: [],
        responseTime: 0,
        deviceType: guessDeviceType(undefined, undefined, manufacturer || undefined),
        lastSeen: new Date().toISOString(),
      });
    }

    return devices;
  } catch (error) {
    console.error('Error getting ARP cache devices:', error);
    return [];
  }
}

/**
 * Enrich an existing device with MAC/manufacturer info from ARP table
 */
export async function enrichDeviceWithARPData(
  device: DiscoveredDevice
): Promise<DiscoveredDevice> {
  if (device.macAddress) {
    // Already has MAC address
    return device;
  }

  const macAddress = await getMACForIP(device.ipAddress);
  if (!macAddress) {
    return device;
  }

  const manufacturer = lookupManufacturer(macAddress);

  return {
    ...device,
    macAddress,
    manufacturer: manufacturer || device.manufacturer,
    deviceType:
      device.deviceType === 'unknown'
        ? guessDeviceType(device.hostname, device.openPorts, manufacturer || undefined)
        : device.deviceType,
  };
}
