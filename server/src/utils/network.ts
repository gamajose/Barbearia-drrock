import os from 'node:os';

export function getLanAddresses(): string[] {
  const ifaces = os.networkInterfaces();
  const ips: string[] = [];
  for (const entries of Object.values(ifaces)) {
    if (!entries) continue;
    for (const entry of entries) {
      if (entry.family === 'IPv4' && !entry.internal) {
        ips.push(entry.address);
      }
    }
  }
  return ips;
}

export function getPrimaryLanIp(): string {
  const ips = getLanAddresses();
  const preferred = ips.find((ip) => ip.startsWith('192.168.') || ip.startsWith('10.'));
  return preferred || ips[0] || '127.0.0.1';
}
