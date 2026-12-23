import fs from 'node:fs';
import path from 'node:path';
import { spawn, type ChildProcess } from 'node:child_process';
import QRCode from 'qrcode';
import { getDb, getSetting, setSetting } from '../db/connection.js';
import { getPrimaryLanIp } from '../utils/network.js';
import { eventBus } from './eventBus.js';

export interface TunnelStatus {
  running: boolean;
  starting: boolean;
  mode: 'quick' | 'named';
  publicUrl: string;
  lanUrl: string;
  localUrl: string;
  binaryAvailable: boolean;
  binaryPath: string;
  lastError: string;
  qrDataUrl?: string;
}

const CLOUDFLARED_WIN_URL =
  'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe';

class TunnelManager {
  private proc: ChildProcess | null = null;
  private starting = false;
  private publicUrl = '';
  private lastError = '';
  private dataDir = '';
  private port = 3847;
  private mode: 'quick' | 'named' = 'quick';

  configure(options: { dataDir: string; port: number }): void {
    this.dataDir = options.dataDir;
    this.port = options.port;
  }

  private getBinaryPath(): string {
    const binName = process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared';
    const localBin = path.join(this.dataDir || process.cwd(), 'bin', binName);
    if (fs.existsSync(localBin)) return localBin;

    // Also check alongside Electron resources if packaged
    const resourcesPath = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
    if (resourcesPath) {
      const resBin = path.join(resourcesPath, binName);
      if (fs.existsSync(resBin)) return resBin;
    }

    return localBin;
  }

  private isBinaryAvailable(): { available: boolean; resolved: string } {
    const local = this.getBinaryPath();
    if (fs.existsSync(local)) return { available: true, resolved: local };
    // Check common system paths on Windows
    const sysPaths = [
      'C:\\Program Files (x86)\\cloudflared\\cloudflared.exe',
      'C:\\Program Files\\cloudflared\\cloudflared.exe',
    ];
    for (const p of sysPaths) {
      if (fs.existsSync(p)) return { available: true, resolved: p };
    }
    return { available: false, resolved: local };
  }

  async ensureBinary(): Promise<string> {
    const check = this.isBinaryAvailable();
    if (check.available) return check.resolved;

    if (process.platform !== 'win32') {
      throw new Error('Instale o cloudflared no sistema (brew/apt) para ativar o túnel nesta plataforma.');
    }

    const dest = this.getBinaryPath();
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    const tmpDest = `${dest}.downloading`;

    const res = await fetch(CLOUDFLARED_WIN_URL, { redirect: 'follow' });
    if (!res.ok) {
      throw new Error(`Falha ao baixar cloudflared (HTTP ${res.status})`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    fs.writeFileSync(tmpDest, buf);
    fs.renameSync(tmpDest, dest);
    return dest;
  }

  getActivePublicBaseUrl(): string {
    if (this.publicUrl) return this.publicUrl;
    const configured = getSetting(getDb(), 'public_base_url', '').trim();
    if (configured) return configured.replace(/\/+$/, '');
    return `http://${getPrimaryLanIp()}:${this.port}`;
  }

  async getStatus(includeQr = false): Promise<TunnelStatus> {
    const check = this.isBinaryAvailable();
    const lanIp = getPrimaryLanIp();
    const lanUrl = `http://${lanIp}:${this.port}`;
    const localUrl = `http://127.0.0.1:${this.port}`;
    const effectiveUrl = this.publicUrl || getSetting(getDb(), 'public_base_url', '') || lanUrl;

    let qrDataUrl: string | undefined;
    if (includeQr && effectiveUrl) {
      qrDataUrl = await QRCode.toDataURL(effectiveUrl, { width: 280, margin: 2 });
    }

    return {
      running: Boolean(this.proc && !this.proc.killed),
      starting: this.starting,
      mode: this.mode,
      publicUrl: this.publicUrl || (this.mode === 'named' ? getSetting(getDb(), 'public_base_url', '') : ''),
      lanUrl,
      localUrl,
      binaryAvailable: check.available,
      binaryPath: check.resolved,
      lastError: this.lastError,
      qrDataUrl,
    };
  }

  async start(opts?: { mode?: 'quick' | 'named'; token?: string; customDomain?: string }): Promise<TunnelStatus> {
    if (this.proc && !this.proc.killed) {
      return this.getStatus(true);
    }

    const db = getDb();
    const mode = opts?.mode || (getSetting(db, 'tunnel_mode', 'quick') as 'quick' | 'named');
    const token = (opts?.token ?? getSetting(db, 'tunnel_token', '')).trim();
    const customDomain = (opts?.customDomain ?? getSetting(db, 'public_base_url', '')).trim();

    this.mode = mode;
    this.starting = true;
    this.lastError = '';
    this.publicUrl = '';

    setSetting(db, 'tunnel_mode', mode);
    if (opts?.token !== undefined) setSetting(db, 'tunnel_token', token);
    if (opts?.customDomain !== undefined) setSetting(db, 'public_base_url', customDomain.replace(/\/+$/, ''));

    this.emitStatus();

    try {
      const binPath = await this.ensureBinary();

      const args =
        mode === 'named' && token
          ? ['tunnel', '--no-autoupdate', 'run', '--token', token]
          : ['tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${this.port}`];

      const proc = spawn(binPath, args, {
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      this.proc = proc;

      const urlRegex = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/i;

      const handleOutput = (chunk: Buffer) => {
        const text = chunk.toString('utf8');
        const match = text.match(urlRegex);
        if (match && !this.publicUrl) {
          this.publicUrl = match[0];
          this.starting = false;
          setSetting(getDb(), 'public_base_url', this.publicUrl);
          this.emitStatus();
        }
        if (mode === 'named' && /Registered tunnel connection/i.test(text)) {
          this.publicUrl = customDomain.replace(/\/+$/, '');
          this.starting = false;
          this.emitStatus();
        }
      };

      proc.stdout?.on('data', handleOutput);
      proc.stderr?.on('data', handleOutput);

      proc.on('error', (err) => {
        this.lastError = err.message;
        this.starting = false;
        this.proc = null;
        this.emitStatus();
      });

      proc.on('exit', (code) => {
        if (code && code !== 0 && !this.lastError) {
          this.lastError = `Túnel encerrado (código ${code})`;
        }
        this.starting = false;
        this.proc = null;
        this.publicUrl = '';
        this.emitStatus();
      });

      // Wait briefly up to 12s for Quick Tunnel URL to appear
      const deadline = Date.now() + 12000;
      while (this.starting && Date.now() < deadline && this.proc) {
        await new Promise((r) => setTimeout(r, 300));
      }
      if (this.starting && mode === 'named' && customDomain) {
        this.publicUrl = customDomain.replace(/\/+$/, '');
        this.starting = false;
      }
      this.emitStatus();
      return this.getStatus(true);
    } catch (err) {
      this.starting = false;
      this.lastError = err instanceof Error ? err.message : String(err);
      this.emitStatus();
      throw err;
    }
  }

  stop(): void {
    if (this.proc) {
      try {
        this.proc.kill();
      } catch {
        // ignore
      }
      this.proc = null;
    }
    this.starting = false;
    this.publicUrl = '';
    this.emitStatus();
  }

  private emitStatus(): void {
    this.getStatus(false)
      .then((s) => eventBus.broadcast('tunnel:status', s))
      .catch(() => {});
  }
}

export const tunnelManager = new TunnelManager();
