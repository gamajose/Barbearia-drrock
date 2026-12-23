import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { createServerApp } from './app.js';
import { closeDatabase, getDb, getSetting } from './db/connection.js';
import { getPrimaryLanIp } from './utils/network.js';
import { startReminderScheduler, stopReminderScheduler } from './services/scheduler.js';
import { tunnelManager } from './services/tunnel.js';
import { whatsappService } from './services/whatsapp.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export interface RunningServer {
  server: http.Server;
  port: number;
  localUrl: string;
  lanUrl: string;
  close: () => Promise<void>;
}

export async function startBarberServer(opts?: {
  port?: number;
  dataDir?: string;
  staticDir?: string;
}): Promise<RunningServer> {
  const port = opts?.port ?? Number(process.env.PORT || 3847);
  const dataDir = opts?.dataDir || process.env.DRROCK_DATA_DIR || path.resolve(__dirname, '../../data');
  const dbPath = path.join(dataDir, 'drrock.sqlite');
  const staticDir = opts?.staticDir || path.resolve(__dirname, '../../web/dist');

  const app = createServerApp({ dbPath, dataDir, staticDir, port });

  const server = await new Promise<http.Server>((resolve, reject) => {
    const srv = app.listen(port, '0.0.0.0', () => resolve(srv));
    srv.on('error', reject);
  });

  startReminderScheduler();

  // Auto-restore WhatsApp session if already paired previously
  if (whatsappService.getMode() === 'baileys' && whatsappService.hasSavedSession()) {
    whatsappService.connectBaileys().catch(() => {});
  }

  // Auto-start Cloudflare Tunnel if enabled by the user
  if (getSetting(getDb(), 'tunnel_autostart', 'false') === 'true') {
    tunnelManager.start().catch(() => {});
  }

  const localUrl = `http://127.0.0.1:${port}`;
  const lanUrl = `http://${getPrimaryLanIp()}:${port}`;

  return {
    server,
    port,
    localUrl,
    lanUrl,
    close: async () => {
      stopReminderScheduler();
      tunnelManager.stop();
      await whatsappService.disconnect(false);
      await new Promise<void>((res) => server.close(() => res()));
      closeDatabase();
    },
  };
}

// Direct CLI execution
const isDirect =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirect) {
  startBarberServer()
    .then(({ localUrl, lanUrl }) => {
      console.log(`🤘 Barbearia Dr. Rock Server v2.0 rodando!`);
      console.log(`   Local: ${localUrl}`);
      console.log(`   Wi-Fi: ${lanUrl}`);
    })
    .catch((err) => {
      console.error('Erro ao iniciar servidor:', err);
      process.exit(1);
    });
}
