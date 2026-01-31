/**
 * OUI (Organizationally Unique Identifier) Lookup Service
 *
 * This provides manufacturer lookup based on MAC address prefixes.
 * Since we can't get MAC addresses in Expo managed workflow without native modules,
 * this is prepared for future use when ejecting or when MAC info becomes available.
 *
 * OUI database can be downloaded from IEEE:
 * https://standards-oui.ieee.org/oui/oui.txt
 */

// Trimmed OUI database - top ~100 most common manufacturers
// In production, you'd load this from a separate JSON file
const OUI_DATABASE: Record<string, string> = {
  // Apple
  '00:03:93': 'Apple',
  '00:0A:27': 'Apple',
  '00:0A:95': 'Apple',
  '00:0D:93': 'Apple',
  '00:11:24': 'Apple',
  '00:14:51': 'Apple',
  '00:16:CB': 'Apple',
  '00:17:F2': 'Apple',
  '00:19:E3': 'Apple',
  '00:1B:63': 'Apple',
  '00:1C:B3': 'Apple',
  '00:1D:4F': 'Apple',
  '00:1E:52': 'Apple',
  '00:1E:C2': 'Apple',
  '00:1F:5B': 'Apple',
  '00:1F:F3': 'Apple',
  '00:21:E9': 'Apple',
  '00:22:41': 'Apple',
  '00:23:12': 'Apple',
  '00:23:32': 'Apple',
  '00:23:6C': 'Apple',
  '00:23:DF': 'Apple',
  '00:24:36': 'Apple',
  '00:25:00': 'Apple',
  '00:25:4B': 'Apple',
  '00:25:BC': 'Apple',
  '00:26:08': 'Apple',
  '00:26:4A': 'Apple',
  '00:26:B0': 'Apple',
  '00:26:BB': 'Apple',
  // Samsung
  '00:00:F0': 'Samsung',
  '00:02:78': 'Samsung',
  '00:07:AB': 'Samsung',
  '00:09:18': 'Samsung',
  '00:0D:AE': 'Samsung',
  '00:12:47': 'Samsung',
  '00:12:FB': 'Samsung',
  '00:13:77': 'Samsung',
  '00:15:99': 'Samsung',
  '00:15:B9': 'Samsung',
  '00:16:32': 'Samsung',
  '00:16:6B': 'Samsung',
  '00:16:6C': 'Samsung',
  '00:16:DB': 'Samsung',
  '00:17:C9': 'Samsung',
  '00:17:D5': 'Samsung',
  '00:18:AF': 'Samsung',
  // Google
  '00:1A:11': 'Google',
  '3C:5A:B4': 'Google',
  '54:60:09': 'Google',
  '94:EB:2C': 'Google',
  'F4:F5:D8': 'Google',
  // Amazon
  '00:FC:8B': 'Amazon',
  '0C:47:C9': 'Amazon',
  '10:AE:60': 'Amazon',
  '18:74:2E': 'Amazon',
  '34:D2:70': 'Amazon',
  '40:B4:CD': 'Amazon',
  '44:65:0D': 'Amazon',
  '50:DC:E7': 'Amazon',
  '68:37:E9': 'Amazon',
  '68:54:FD': 'Amazon',
  '74:C2:46': 'Amazon',
  '84:D6:D0': 'Amazon',
  'A0:02:DC': 'Amazon',
  'AC:63:BE': 'Amazon',
  'B4:7C:9C': 'Amazon',
  // Netgear
  '00:09:5B': 'Netgear',
  '00:0F:B5': 'Netgear',
  '00:14:6C': 'Netgear',
  '00:18:4D': 'Netgear',
  '00:1B:2F': 'Netgear',
  '00:1E:2A': 'Netgear',
  '00:1F:33': 'Netgear',
  '00:22:3F': 'Netgear',
  '00:24:B2': 'Netgear',
  '00:26:F2': 'Netgear',
  '20:4E:7F': 'Netgear',
  '2C:B0:5D': 'Netgear',
  '30:46:9A': 'Netgear',
  // TP-Link
  '00:27:19': 'TP-Link',
  '14:CC:20': 'TP-Link',
  '14:CF:92': 'TP-Link',
  '18:A6:F7': 'TP-Link',
  '1C:3B:F3': 'TP-Link',
  '30:B5:C2': 'TP-Link',
  '50:C7:BF': 'TP-Link',
  '54:C8:0F': 'TP-Link',
  '60:E3:27': 'TP-Link',
  '64:66:B3': 'TP-Link',
  '6C:5A:B0': 'TP-Link',
  // Linksys
  '00:04:5A': 'Linksys',
  '00:06:25': 'Linksys',
  '00:0C:41': 'Linksys',
  '00:0F:66': 'Linksys',
  '00:12:17': 'Linksys',
  '00:13:10': 'Linksys',
  '00:14:BF': 'Linksys',
  '00:16:B6': 'Linksys',
  '00:18:39': 'Linksys',
  '00:18:F8': 'Linksys',
  '00:1A:70': 'Linksys',
  '00:1C:10': 'Linksys',
  '00:1D:7E': 'Linksys',
  '00:1E:E5': 'Linksys',
  '00:21:29': 'Linksys',
  '00:22:6B': 'Linksys',
  '00:23:69': 'Linksys',
  '00:25:9C': 'Linksys',
  // ASUS
  '00:0C:6E': 'ASUS',
  '00:0E:A6': 'ASUS',
  '00:11:2F': 'ASUS',
  '00:11:D8': 'ASUS',
  '00:13:D4': 'ASUS',
  '00:15:F2': 'ASUS',
  '00:17:31': 'ASUS',
  '00:18:F3': 'ASUS',
  '00:1A:92': 'ASUS',
  '00:1B:FC': 'ASUS',
  '00:1D:60': 'ASUS',
  '00:1E:8C': 'ASUS',
  '00:1F:C6': 'ASUS',
  '00:22:15': 'ASUS',
  '00:23:54': 'ASUS',
  '00:24:8C': 'ASUS',
  '00:26:18': 'ASUS',
  // Microsoft
  '00:03:FF': 'Microsoft',
  '00:0D:3A': 'Microsoft',
  '00:12:5A': 'Microsoft',
  '00:15:5D': 'Microsoft',
  '00:17:FA': 'Microsoft',
  '00:1D:D8': 'Microsoft',
  '00:22:48': 'Microsoft',
  '00:25:AE': 'Microsoft',
  '00:50:F2': 'Microsoft',
  // Intel
  '00:02:B3': 'Intel',
  '00:03:47': 'Intel',
  '00:04:23': 'Intel',
  '00:07:E9': 'Intel',
  '00:0C:F1': 'Intel',
  '00:0E:0C': 'Intel',
  '00:0E:35': 'Intel',
  '00:11:11': 'Intel',
  '00:12:F0': 'Intel',
  '00:13:02': 'Intel',
  '00:13:20': 'Intel',
  '00:13:CE': 'Intel',
  '00:13:E8': 'Intel',
  '00:15:00': 'Intel',
  '00:15:17': 'Intel',
  '00:16:6F': 'Intel',
  '00:16:76': 'Intel',
  '00:16:EA': 'Intel',
  '00:16:EB': 'Intel',
  '00:17:35': 'Intel',
  '00:18:DE': 'Intel',
  '00:19:D1': 'Intel',
  '00:19:D2': 'Intel',
  '00:1B:21': 'Intel',
  '00:1B:77': 'Intel',
  '00:1C:BF': 'Intel',
  '00:1C:C0': 'Intel',
  '00:1D:E0': 'Intel',
  '00:1D:E1': 'Intel',
  '00:1E:64': 'Intel',
  '00:1E:65': 'Intel',
  '00:1E:67': 'Intel',
  '00:1F:3B': 'Intel',
  '00:1F:3C': 'Intel',
  '00:20:A6': 'Intel',
  '00:21:5C': 'Intel',
  '00:21:5D': 'Intel',
  '00:21:6A': 'Intel',
  '00:21:6B': 'Intel',
  '00:22:FA': 'Intel',
  '00:22:FB': 'Intel',
  '00:24:D6': 'Intel',
  '00:24:D7': 'Intel',
  // Dell
  '00:06:5B': 'Dell',
  '00:08:74': 'Dell',
  '00:0B:DB': 'Dell',
  '00:0D:56': 'Dell',
  '00:0F:1F': 'Dell',
  '00:11:43': 'Dell',
  '00:12:3F': 'Dell',
  '00:13:72': 'Dell',
  '00:14:22': 'Dell',
  '00:15:C5': 'Dell',
  '00:16:F0': 'Dell',
  '00:18:8B': 'Dell',
  '00:19:B9': 'Dell',
  '00:1A:A0': 'Dell',
  '00:1C:23': 'Dell',
  '00:1D:09': 'Dell',
  '00:1E:4F': 'Dell',
  '00:1E:C9': 'Dell',
  '00:21:70': 'Dell',
  '00:21:9B': 'Dell',
  '00:22:19': 'Dell',
  '00:23:AE': 'Dell',
  '00:24:E8': 'Dell',
  '00:25:64': 'Dell',
  '00:26:B9': 'Dell',
  // HP
  '00:01:E6': 'HP',
  '00:01:E7': 'HP',
  '00:02:A5': 'HP',
  '00:04:EA': 'HP',
  '00:08:02': 'HP',
  '00:08:83': 'HP',
  '00:0A:57': 'HP',
  '00:0B:CD': 'HP',
  '00:0D:9D': 'HP',
  '00:0E:7F': 'HP',
  '00:0F:20': 'HP',
  '00:0F:61': 'HP',
  '00:10:83': 'HP',
  '00:10:E3': 'HP',
  '00:11:0A': 'HP',
  '00:11:85': 'HP',
  '00:12:79': 'HP',
  '00:13:21': 'HP',
  '00:14:38': 'HP',
  '00:14:C2': 'HP',
  '00:15:60': 'HP',
  '00:16:35': 'HP',
  '00:17:08': 'HP',
  '00:17:A4': 'HP',
  '00:18:71': 'HP',
  '00:18:FE': 'HP',
  '00:19:BB': 'HP',
  '00:1A:4B': 'HP',
  '00:1B:78': 'HP',
  '00:1C:2E': 'HP',
  '00:1C:C4': 'HP',
  '00:1D:31': 'HP',
  '00:1D:B3': 'HP',
  '00:1E:0B': 'HP',
  '00:1F:29': 'HP',
  '00:1F:FE': 'HP',
  '00:21:5A': 'HP',
  '00:22:64': 'HP',
  '00:23:7D': 'HP',
  '00:24:81': 'HP',
  '00:25:B3': 'HP',
  '00:26:55': 'HP',
};

/**
 * Lookup manufacturer from MAC address
 * @param macAddress MAC address in format "00:11:22:33:44:55" or "00-11-22-33-44-55"
 */
export function lookupManufacturer(macAddress: string): string | null {
  if (!macAddress) return null;

  // Normalize MAC address - extract first 3 octets (OUI)
  const normalized = macAddress
    .toUpperCase()
    .replace(/-/g, ':')
    .split(':')
    .slice(0, 3)
    .join(':');

  return OUI_DATABASE[normalized] || null;
}

/**
 * Get all known manufacturers
 */
export function getKnownManufacturers(): string[] {
  return [...new Set(Object.values(OUI_DATABASE))].sort();
}

/**
 * Check if a MAC address is from a known manufacturer
 */
export function isKnownManufacturer(macAddress: string): boolean {
  return lookupManufacturer(macAddress) !== null;
}

/**
 * Get manufacturer icon/emoji based on name
 */
export function getManufacturerIcon(manufacturer: string | null): string {
  if (!manufacturer) return '🔗';

  const lower = manufacturer.toLowerCase();

  if (lower.includes('apple')) return '🍎';
  if (lower.includes('samsung')) return '📱';
  if (lower.includes('google')) return '🔍';
  if (lower.includes('amazon')) return '📦';
  if (lower.includes('microsoft')) return '🪟';
  if (
    lower.includes('netgear') ||
    lower.includes('linksys') ||
    lower.includes('tp-link') ||
    lower.includes('asus')
  )
    return '📶';
  if (lower.includes('intel') || lower.includes('dell') || lower.includes('hp')) return '💻';

  return '🔌';
}
