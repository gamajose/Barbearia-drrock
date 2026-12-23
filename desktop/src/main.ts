import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { app, BrowserWindow, Menu, Tray, clipboard, dialog, ipcMain, nativeImage, shell } from 'electron';

interface RunningServer {
  port: number;
  localUrl: string;
  lanUrl: string;
  close: () => Promise<void>;
}

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let runningServer: RunningServer | null = null;
let isQuitting = false;

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

function resolvePaths(): { serverEntry: string; staticDir: string; dataDir: string; iconPath: string } {
  const isPackaged = app.isPackaged;
  const dataDir = path.join(app.getPath('userData'), 'data');

  if (isPackaged) {
    return {
      serverEntry: path.join(process.resourcesPath, 'server', 'dist', 'index.js'),
      staticDir: path.join(process.resourcesPath, 'web'),
      dataDir,
      iconPath: path.join(process.resourcesPath, 'assets', 'icon.png'),
    };
  }

  const repoRoot = path.resolve(__dirname, '..', '..');
  return {
    serverEntry: path.join(repoRoot, 'server', 'dist', 'index.js'),
    staticDir: path.join(repoRoot, 'web', 'dist'),
    dataDir,
    iconPath: path.join(repoRoot, 'desktop', 'assets', 'icon.png'),
  };
}

async function bootEmbeddedServer(): Promise<RunningServer> {
  const { serverEntry, staticDir, dataDir } = resolvePaths();
  // Use dynamic import via Function to avoid TypeScript compiling import() to require() in CJS
  const dynamicImport = new Function('u', 'return import(u)') as (
    u: string
  ) => Promise<{ startBarberServer: (opts: { port: number; dataDir: string; staticDir: string }) => Promise<RunningServer> }>;

  const mod = await dynamicImport(pathToFileURL(serverEntry).href);
  return mod.startBarberServer({
    port: Number(process.env.PORT || 3847),
    dataDir,
    staticDir,
  });
}

function createWindow(url: string, iconPath: string): void {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: 'Barbearia Dr. Rock — Gestão & Agenda',
    backgroundColor: '#0b0b0f',
    icon: iconPath,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadURL(url);

  // Open external links (WhatsApp wa.me, Google Calendar, etc.) in default system browser
  mainWindow.webContents.setWindowOpenHandler(({ url: targetUrl }) => {
    if (!targetUrl.startsWith(url)) {
      shell.openExternal(targetUrl);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  // Keep running in System Tray when closed so Mobile / Tunnel / WhatsApp stay online!
  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });
}

function createTray(server: RunningServer, iconPath: string): void {
  const img = nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 });
  tray = new Tray(img);
  tray.setToolTip('Barbearia Dr. Rock — Servidor Local Online');

  const buildMenu = () => {
    const loginSettings = app.getLoginItemSettings();
    return Menu.buildFromTemplate([
      {
        label: 'Abrir Barbearia Dr. Rock',
        click: () => {
          mainWindow?.show();
          mainWindow?.focus();
        },
      },
      {
        label: `Copiar link Wi-Fi (${server.lanUrl})`,
        click: () => clipboard.writeText(server.lanUrl),
      },
      {
        label: 'Abrir no Navegador',
        click: () => shell.openExternal(server.localUrl),
      },
      { type: 'separator' },
      {
        label: 'Iniciar automaticamente com o Windows',
        type: 'checkbox',
        checked: loginSettings.openAtLogin,
        click: (item) => {
          app.setLoginItemSettings({ openAtLogin: item.checked });
        },
      },
      { type: 'separator' },
      {
        label: 'Encerrar Servidor e Sair',
        click: async () => {
          isQuitting = true;
          if (runningServer) {
            await runningServer.close().catch(() => {});
          }
          app.quit();
        },
      },
    ]);
  };

  tray.setContextMenu(buildMenu());
  tray.on('double-click', () => {
    mainWindow?.show();
    mainWindow?.focus();
  });
}

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  }
});

ipcMain.handle('desktop:get-autostart', () => app.getLoginItemSettings().openAtLogin);
ipcMain.handle('desktop:set-autostart', (_evt, enabled: boolean) => {
  app.setLoginItemSettings({ openAtLogin: enabled });
  return true;
});

app.whenReady().then(async () => {
  const { iconPath } = resolvePaths();
  try {
    runningServer = await bootEmbeddedServer();
    createWindow(runningServer.localUrl, iconPath);
    createTray(runningServer, iconPath);
  } catch (err) {
    dialog.showErrorBox(
      'Erro ao iniciar Barbearia Dr. Rock',
      err instanceof Error ? err.stack || err.message : String(err)
    );
    app.quit();
  }
});

app.on('before-quit', async () => {
  isQuitting = true;
  if (runningServer) {
    await runningServer.close().catch(() => {});
    runningServer = null;
  }
});
