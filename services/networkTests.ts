import * as Network from 'expo-network';
import type {
  ConnectionType,
  NetworkMetrics,
  QuickCheckResult,
  ServiceCheck,
} from '@/types';

// Cloudflare speed test endpoints
const CLOUDFLARE_DOWN = 'https://speed.cloudflare.com/__down?bytes=';
const CLOUDFLARE_UP = 'https://speed.cloudflare.com/__up';

// Test targets - using actual reachable endpoints
const DNS_SERVERS = {
  cloudflare: 'https://cloudflare-dns.com/dns-query',
  google: 'https://dns.google/dns-query',
};

const LATENCY_TARGETS = {
  gateway: 'https://connectivitycheck.gstatic.com/generate_204',
  dns: 'https://dns.google/resolve?name=example.com&type=A',
  internet: 'https://www.cloudflare.com/cdn-cgi/trace',
};

const POPULAR_SERVICES: Array<{ name: string; url: string }> = [
  { name: 'Google', url: 'https://www.google.com/generate_204' },
  { name: 'Cloudflare', url: 'https://www.cloudflare.com/cdn-cgi/trace' },
  { name: 'Apple', url: 'https://www.apple.com/library/test/success.html' },
  { name: 'Amazon', url: 'https://aws.amazon.com/favicon.ico' },
  { name: 'Microsoft', url: 'https://www.microsoft.com/favicon.ico' },
];

// Measure latency to a URL using HTTP timing
export async function measureLatency(url: string, timeout: number = 5000): Promise<number | null> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    const start = performance.now();
    await fetch(url, {
      method: 'HEAD',
      cache: 'no-store',
      signal: controller.signal,
    });
    const end = performance.now();
    return Math.round(end - start);
  } catch (error) {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

// Measure latency with multiple samples for accuracy
export async function measureLatencyWithSamples(
  url: string,
  samples: number = 5,
  timeout: number = 5000
): Promise<{ avg: number | null; min: number | null; max: number | null; jitter: number | null; packetLoss: number }> {
  const results: number[] = [];
  let failures = 0;

  for (let i = 0; i < samples; i++) {
    const latency = await measureLatency(url, timeout);
    if (latency !== null) {
      results.push(latency);
    } else {
      failures++;
    }
    // Small delay between samples
    if (i < samples - 1) {
      await sleep(100);
    }
  }

  const packetLoss = (failures / samples) * 100;

  if (results.length === 0) {
    return { avg: null, min: null, max: null, jitter: null, packetLoss };
  }

  const avg = Math.round(results.reduce((a, b) => a + b, 0) / results.length);
  const min = Math.min(...results);
  const max = Math.max(...results);

  // Calculate jitter (variation in latency)
  let jitter: number | null = null;
  if (results.length > 1) {
    const differences: number[] = [];
    for (let i = 1; i < results.length; i++) {
      differences.push(Math.abs(results[i] - results[i - 1]));
    }
    jitter = Math.round(differences.reduce((a, b) => a + b, 0) / differences.length);
  }

  return { avg, min, max, jitter, packetLoss };
}

// Measure DNS resolution time using Google's DNS-over-HTTPS API
export async function measureDnsResolution(domain: string = 'example.com'): Promise<number | null> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);

  try {
    const start = performance.now();
    // Use Google's DNS-over-HTTPS API which actually performs DNS resolution
    const response = await fetch(
      `https://dns.google/resolve?name=${domain}&type=A`,
      {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal,
        headers: {
          'Accept': 'application/dns-json',
        },
      }
    );
    if (!response.ok) {
      return null;
    }
    await response.json(); // Ensure we read the response
    const end = performance.now();
    return Math.round(end - start);
  } catch (error) {
    console.log('DNS resolution error:', error);
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

// Compare DNS servers
export async function compareDnsServers(): Promise<{
  cloudflare: number | null;
  google: number | null;
  fastest: 'cloudflare' | 'google' | null;
}> {
  const [cloudflare, google] = await Promise.all([
    measureLatency(DNS_SERVERS.cloudflare),
    measureLatency(DNS_SERVERS.google),
  ]);

  let fastest: 'cloudflare' | 'google' | null = null;
  if (cloudflare !== null && google !== null) {
    fastest = cloudflare < google ? 'cloudflare' : 'google';
  } else if (cloudflare !== null) {
    fastest = 'cloudflare';
  } else if (google !== null) {
    fastest = 'google';
  }

  return { cloudflare, google, fastest };
}

// Measure download speed using Cloudflare
export async function measureDownloadSpeed(
  bytes: number = 10000000, // 10MB
  timeout: number = 30000
): Promise<number | null> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    const start = performance.now();
    const response = await fetch(`${CLOUDFLARE_DOWN}${bytes}`, {
      signal: controller.signal,
      cache: 'no-store',
    });

    if (!response.ok) {
      return null;
    }

    // Read the response body
    const buffer = await response.arrayBuffer();
    const end = performance.now();

    const durationSeconds = (end - start) / 1000;
    const bytesReceived = buffer.byteLength;
    const bitsPerSecond = (bytesReceived * 8) / durationSeconds;
    const mbps = bitsPerSecond / 1000000;

    return Math.round(mbps * 100) / 100;
  } catch (error) {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

// Measure upload speed using Cloudflare
export async function measureUploadSpeed(
  bytes: number = 2000000, // 2MB - smaller for mobile
  timeout: number = 30000
): Promise<number | null> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    console.log('Starting upload test with', bytes, 'bytes');

    // Create random data as a string (more compatible with React Native)
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let data = '';
    for (let i = 0; i < bytes; i++) {
      data += chars.charAt(Math.floor(Math.random() * chars.length));
    }

    const start = performance.now();
    const response = await fetch(CLOUDFLARE_UP, {
      method: 'POST',
      body: data,
      signal: controller.signal,
      headers: {
        'Content-Type': 'text/plain',
      },
    });

    console.log('Upload response status:', response.status);

    if (!response.ok) {
      console.log('Upload failed with status:', response.status);
      return null;
    }

    await response.text();
    const end = performance.now();

    const durationSeconds = (end - start) / 1000;
    const bitsPerSecond = (bytes * 8) / durationSeconds;
    const mbps = bitsPerSecond / 1000000;

    console.log('Upload speed:', Math.round(mbps * 100) / 100, 'Mbps');
    return Math.round(mbps * 100) / 100;
  } catch (error) {
    console.log('Upload test error:', error);
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

// Check if popular services are reachable
export async function checkServiceReachability(): Promise<ServiceCheck[]> {
  const results = await Promise.all(
    POPULAR_SERVICES.map(async (service) => {
      const latency = await measureLatency(service.url);
      return {
        name: service.name,
        url: service.url,
        reachable: latency !== null,
        latency,
      };
    })
  );

  return results;
}

// Get current connection type
export async function getConnectionType(): Promise<ConnectionType> {
  try {
    const networkState = await Network.getNetworkStateAsync();

    if (!networkState.isConnected) {
      return 'none';
    }

    switch (networkState.type) {
      case Network.NetworkStateType.WIFI:
        return 'wifi';
      case Network.NetworkStateType.CELLULAR:
        return 'cellular';
      case Network.NetworkStateType.NONE:
        return 'none';
      default:
        return 'unknown';
    }
  } catch (error) {
    console.error('Error getting connection type:', error);
    return 'unknown';
  }
}

// Get basic network info
export async function getNetworkInfo(): Promise<{
  isConnected: boolean;
  isInternetReachable: boolean;
  type: ConnectionType;
}> {
  try {
    const networkState = await Network.getNetworkStateAsync();
    const connectionType = await getConnectionType();

    return {
      isConnected: networkState.isConnected ?? false,
      isInternetReachable: networkState.isInternetReachable ?? false,
      type: connectionType,
    };
  } catch (error) {
    console.error('Error getting network info:', error);
    return {
      isConnected: false,
      isInternetReachable: false,
      type: 'unknown',
    };
  }
}

// Quick check on app open
export async function performQuickCheck(): Promise<QuickCheckResult> {
  const connectionType = await getConnectionType();
  const networkInfo = await getNetworkInfo();

  return {
    connectionType,
    isConnected: networkInfo.isConnected && networkInfo.isInternetReachable,
    signalStrength: null, // Signal strength requires native modules
    ssid: null, // SSID requires native modules and permissions
    carrier: null, // Carrier info requires native modules
  };
}

// Run full diagnostic suite
export async function runFullDiagnostics(
  onProgress?: (stage: string, progress: number) => void
): Promise<NetworkMetrics> {
  const metrics: NetworkMetrics = {
    latencyGateway: null,
    latencyDns: null,
    latencyInternet: null,
    packetLoss: null,
    jitter: null,
    downloadSpeed: null,
    uploadSpeed: null,
    dnsTime: null,
    signalStrength: null,
  };

  try {
    // Stage 1: Latency tests (30%)
    onProgress?.('Testing latency...', 10);

    const [gatewayResult, dnsResult, internetResult] = await Promise.all([
      measureLatencyWithSamples(LATENCY_TARGETS.gateway, 5),
      measureLatencyWithSamples(LATENCY_TARGETS.dns, 5),
      measureLatencyWithSamples(LATENCY_TARGETS.internet, 5),
    ]);

    metrics.latencyGateway = gatewayResult.avg;
    metrics.latencyDns = dnsResult.avg;
    metrics.latencyInternet = internetResult.avg;

    // Use internet test results for jitter and packet loss
    metrics.jitter = internetResult.jitter;
    metrics.packetLoss = internetResult.packetLoss;

    onProgress?.('Latency tests complete', 30);

    // Stage 2: DNS resolution (40%)
    onProgress?.('Testing DNS resolution...', 35);
    metrics.dnsTime = await measureDnsResolution('google.com');
    onProgress?.('DNS test complete', 40);

    // Stage 3: Download speed (70%)
    onProgress?.('Testing download speed...', 45);
    metrics.downloadSpeed = await measureDownloadSpeed(5000000); // 5MB for faster test
    onProgress?.('Download test complete', 70);

    // Stage 4: Upload speed (100%)
    onProgress?.('Testing upload speed...', 75);
    console.log('About to run upload test...');
    metrics.uploadSpeed = await measureUploadSpeed(1000000); // 1MB for faster test
    console.log('Upload test returned:', metrics.uploadSpeed);
    onProgress?.('Upload test complete', 100);

    return metrics;
  } catch (error) {
    console.error('Error running diagnostics:', error);
    return metrics;
  }
}

// Measure latency under load (bufferbloat detection)
export async function measureBufferbloat(): Promise<{
  idleLatency: number | null;
  loadedLatency: number | null;
  bufferbloatScore: 'none' | 'mild' | 'moderate' | 'severe' | null;
}> {
  try {
    // Measure idle latency
    const idleResult = await measureLatencyWithSamples(LATENCY_TARGETS.internet, 3);
    const idleLatency = idleResult.avg;

    if (idleLatency === null) {
      return { idleLatency: null, loadedLatency: null, bufferbloatScore: null };
    }

    // Start a download in the background
    const downloadPromise = measureDownloadSpeed(20000000); // 20MB

    // Wait a moment for download to saturate the connection
    await sleep(500);

    // Measure latency under load
    const loadedResult = await measureLatencyWithSamples(LATENCY_TARGETS.internet, 3);
    const loadedLatency = loadedResult.avg;

    // Wait for download to complete
    await downloadPromise;

    if (loadedLatency === null) {
      return { idleLatency, loadedLatency: null, bufferbloatScore: null };
    }

    // Calculate bufferbloat score
    const latencyIncrease = loadedLatency - idleLatency;
    let bufferbloatScore: 'none' | 'mild' | 'moderate' | 'severe';

    if (latencyIncrease < 20) {
      bufferbloatScore = 'none';
    } else if (latencyIncrease < 50) {
      bufferbloatScore = 'mild';
    } else if (latencyIncrease < 150) {
      bufferbloatScore = 'moderate';
    } else {
      bufferbloatScore = 'severe';
    }

    return { idleLatency, loadedLatency, bufferbloatScore };
  } catch (error) {
    console.error('Error measuring bufferbloat:', error);
    return { idleLatency: null, loadedLatency: null, bufferbloatScore: null };
  }
}

// Helper function
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
