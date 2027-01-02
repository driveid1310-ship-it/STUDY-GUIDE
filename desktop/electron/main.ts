import {
  app,
  BrowserWindow,
  globalShortcut,
  ipcMain,
  Menu,
  safeStorage,
  screen,
  shell,
  Tray,
} from 'electron';
import fs from 'node:fs';
import path from 'node:path';

export interface GhostSettings {
  x?: number;
  y?: number;
  width: number;
  height: number;
  alwaysOnTop: boolean;
  opacity: number;
  launchOnStartup: boolean;
  backendUrl: string;
  webAppUrl: string;
  mode: 'smart' | 'explanation' | 'mcq' | 'code';
  provider: 'gemini' | 'openai' | 'anthropic';
  toggleShortcut: string;
  focusShortcut: string;
}

const DEFAULT_SETTINGS: GhostSettings = {
  width: 320,
  height: 420,
  alwaysOnTop: true,
  opacity: 0.96,
  launchOnStartup: false,
  backendUrl: 'http://localhost:8787',
  webAppUrl: 'http://localhost:5173',
  mode: 'smart',
  provider: 'gemini',
  toggleShortcut: 'CommandOrControl+Shift+G',
  focusShortcut: 'CommandOrControl+Shift+F',
};

const MIN_WIDTH = 280;
const MIN_HEIGHT = 320;
const MAX_WIDTH = 720;
const MAX_HEIGHT = 860;

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;
let settings: GhostSettings = { ...DEFAULT_SETTINGS };
let shortcutWarnings: string[] = [];

function getStatePath(): string {
  return path.join(app.getPath('userData'), 'ghost-state.json');
}

function getTokenPath(): string {
  return path.join(app.getPath('userData'), 'ghost-session.bin');
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function isSafeHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

function loadSettings(): GhostSettings {
  try {
    const p = getStatePath();
    if (!fs.existsSync(p)) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(fs.readFileSync(p, 'utf8')) as Partial<GhostSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      width: clamp(Number(parsed.width) || DEFAULT_SETTINGS.width, MIN_WIDTH, MAX_WIDTH),
      height: clamp(Number(parsed.height) || DEFAULT_SETTINGS.height, MIN_HEIGHT, MAX_HEIGHT),
      opacity: clamp(Number(parsed.opacity) || DEFAULT_SETTINGS.opacity, 0.55, 1),
      launchOnStartup: Boolean(parsed.launchOnStartup),
      alwaysOnTop: parsed.alwaysOnTop !== false,
      backendUrl:
        typeof parsed.backendUrl === 'string' && isSafeHttpUrl(parsed.backendUrl)
          ? parsed.backendUrl.replace(/\/+$/, '')
          : DEFAULT_SETTINGS.backendUrl,
      webAppUrl:
        typeof parsed.webAppUrl === 'string' && isSafeHttpUrl(parsed.webAppUrl)
          ? parsed.webAppUrl.replace(/\/+$/, '')
          : DEFAULT_SETTINGS.webAppUrl,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings(): void {
  try {
    fs.writeFileSync(getStatePath(), JSON.stringify(settings, null, 2), 'utf8');
  } catch {
    // Ignore write failures in read-only environments.
  }
}

/**
 * Ensures saved window position stays visible on an active monitor,
 * safely snapping back to the primary display if a secondary display disconnected.
 */
function resolveBounds(s: GhostSettings): { x: number; y: number; width: number; height: number } {
  const width = clamp(s.width, MIN_WIDTH, MAX_WIDTH);
  const height = clamp(s.height, MIN_HEIGHT, MAX_HEIGHT);
  const displays = screen.getAllDisplays();
  const primary = screen.getPrimaryDisplay().workArea;

  if (typeof s.x === 'number' && typeof s.y === 'number') {
    const onScreen = displays.some(({ workArea: w }) => {
      return (
        s.x! + 60 > w.x &&
        s.x! < w.x + w.width - 60 &&
        s.y! + 40 > w.y &&
        s.y! < w.y + w.height - 40
      );
    });
    if (onScreen) {
      return { x: Math.round(s.x), y: Math.round(s.y), width, height };
    }
  }

  return {
    x: Math.round(primary.x + primary.width - width - 24),
    y: Math.round(primary.y + primary.height - height - 24),
    width,
    height,
  };
}

function readSessionToken(): string | null {
  try {
    const p = getTokenPath();
    if (!fs.existsSync(p)) return null;
    if (!safeStorage.isEncryptionAvailable()) return null;
    const buf = fs.readFileSync(p);
    return safeStorage.decryptString(buf) || null;
  } catch {
    return null;
  }
}

function writeSessionToken(token: string | null): boolean {
  try {
    const p = getTokenPath();
    if (!token) {
      if (fs.existsSync(p)) fs.unlinkSync(p);
      return true;
    }
    if (!safeStorage.isEncryptionAvailable()) return false;
    const encrypted = safeStorage.encryptString(token.trim());
    fs.writeFileSync(p, encrypted);
    return true;
  } catch {
    return false;
  }
}

function toggleWindow(): void {
  if (!mainWindow) return;
  if (mainWindow.isVisible()) {
    mainWindow.hide();
  } else {
    mainWindow.show();
    mainWindow.focus();
  }
}

function showAndFocusInput(): void {
  if (!mainWindow) return;
  if (!mainWindow.isVisible()) mainWindow.show();
  mainWindow.focus();
  mainWindow.webContents.send('ghost:focus-input');
}

function registerShortcuts(): string[] {
  globalShortcut.unregisterAll();
  const warnings: string[] = [];

  if (settings.toggleShortcut) {
    try {
      const ok = globalShortcut.register(settings.toggleShortcut, toggleWindow);
      if (!ok) warnings.push(`Could not register toggle shortcut: ${settings.toggleShortcut}`);
    } catch {
      warnings.push(`Invalid toggle shortcut: ${settings.toggleShortcut}`);
    }
  }

  if (settings.focusShortcut && settings.focusShortcut !== settings.toggleShortcut) {
    try {
      const ok = globalShortcut.register(settings.focusShortcut, showAndFocusInput);
      if (!ok) warnings.push(`Could not register focus shortcut: ${settings.focusShortcut}`);
    } catch {
      warnings.push(`Invalid focus shortcut: ${settings.focusShortcut}`);
    }
  } else if (settings.focusShortcut === settings.toggleShortcut) {
    warnings.push('Focus shortcut must differ from toggle shortcut.');
  }

  shortcutWarnings = warnings;
  return warnings;
}

function createWindow(): void {
  const bounds = resolveBounds(settings);
  const iconPath = path.join(__dirname, '..', 'assets', 'icon.png');

  mainWindow = new BrowserWindow({
    ...bounds,
    minWidth: MIN_WIDTH,
    minHeight: MIN_HEIGHT,
    maxWidth: MAX_WIDTH,
    maxHeight: MAX_HEIGHT,
    frame: false,
    resizable: true,
    alwaysOnTop: settings.alwaysOnTop,
    opacity: settings.opacity,
    backgroundColor: '#090909',
    show: false,
    title: 'OCRYX Ghost Mode',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl && isSafeHttpUrl(devUrl)) {
    void mainWindow.loadURL(devUrl);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeHttpUrl(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    const allowedDev = devUrl && isSafeHttpUrl(devUrl) && targetUrl.startsWith(devUrl);
    if (!targetUrl.startsWith('file://') && !allowedDev) {
      event.preventDefault();
      if (isSafeHttpUrl(targetUrl)) {
        void shell.openExternal(targetUrl);
      }
    }
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  const persistBounds = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const b = mainWindow.getBounds();
    settings.x = b.x;
    settings.y = b.y;
    settings.width = clamp(b.width, MIN_WIDTH, MAX_WIDTH);
    settings.height = clamp(b.height, MIN_HEIGHT, MAX_HEIGHT);
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(saveSettings, 250);
  };

  mainWindow.on('move', persistBounds);
  mainWindow.on('resize', persistBounds);

  // Quick dismissal hides to tray without terminating Ghost Mode
  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });
}

function createTray(): void {
  const iconPath = path.join(__dirname, '..', 'assets', 'tray.png');
  if (!fs.existsSync(iconPath)) return;
  tray = new Tray(iconPath);
  tray.setToolTip('OCRYX Ghost Mode');

  const menu = Menu.buildFromTemplate([
    { label: 'Show / Hide Ghost Mode', click: toggleWindow },
    { label: 'Focus Input', click: showAndFocusInput },
    { type: 'separator' },
    {
      label: 'Quit OCRYX Ghost Mode',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(menu);
  tray.on('click', toggleWindow);
}

// Single-instance lock & ocryx:// protocol handler for extension/website handoff
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    showAndFocusInput();
  });

  if (process.defaultApp && process.argv.length >= 2) {
    app.setAsDefaultProtocolClient('ocryx', process.execPath, [path.resolve(process.argv[1]!)]);
  } else {
    app.setAsDefaultProtocolClient('ocryx');
  }

  app.whenReady().then(() => {
    settings = loadSettings();
    app.setLoginItemSettings({ openAtLogin: settings.launchOnStartup });
    createWindow();
    createTray();
    registerShortcuts();

    // IPC handlers (strictly validated)
    ipcMain.handle('ghost:get-state', () => ({
      settings,
      shortcutWarnings,
      hasToken: Boolean(readSessionToken()),
      encryptionAvailable: safeStorage.isEncryptionAvailable(),
    }));

    ipcMain.handle('ghost:update-settings', (_event, partial: unknown) => {
      if (!partial || typeof partial !== 'object' || Array.isArray(partial)) {
        return { settings, shortcutWarnings };
      }
      const patch = partial as Partial<GhostSettings>;

      if (typeof patch.alwaysOnTop === 'boolean') {
        settings.alwaysOnTop = patch.alwaysOnTop;
        mainWindow?.setAlwaysOnTop(settings.alwaysOnTop);
      }
      if (typeof patch.opacity === 'number' && Number.isFinite(patch.opacity)) {
        settings.opacity = clamp(patch.opacity, 0.55, 1);
        mainWindow?.setOpacity(settings.opacity);
      }
      if (typeof patch.launchOnStartup === 'boolean') {
        settings.launchOnStartup = patch.launchOnStartup;
        app.setLoginItemSettings({ openAtLogin: settings.launchOnStartup });
      }
      if (patch.mode && ['smart', 'explanation', 'mcq', 'code'].includes(patch.mode)) {
        settings.mode = patch.mode;
      }
      if (patch.provider && ['gemini', 'openai', 'anthropic'].includes(patch.provider)) {
        settings.provider = patch.provider;
      }
      if (typeof patch.backendUrl === 'string' && isSafeHttpUrl(patch.backendUrl)) {
        settings.backendUrl = patch.backendUrl.replace(/\/+$/, '');
      }
      if (typeof patch.webAppUrl === 'string' && isSafeHttpUrl(patch.webAppUrl)) {
        settings.webAppUrl = patch.webAppUrl.replace(/\/+$/, '');
      }

      let shortcutsChanged = false;
      if (typeof patch.toggleShortcut === 'string') {
        settings.toggleShortcut = patch.toggleShortcut.trim();
        shortcutsChanged = true;
      }
      if (typeof patch.focusShortcut === 'string') {
        settings.focusShortcut = patch.focusShortcut.trim();
        shortcutsChanged = true;
      }
      if (shortcutsChanged) {
        registerShortcuts();
      }

      saveSettings();
      return { settings, shortcutWarnings };
    });

    ipcMain.handle('ghost:hide', () => mainWindow?.hide());
    ipcMain.handle('ghost:minimize', () => mainWindow?.minimize());
    ipcMain.handle('ghost:quit', () => {
      isQuitting = true;
      app.quit();
    });

    ipcMain.handle('ghost:get-token', () => readSessionToken());
    ipcMain.handle('ghost:set-token', (_event, token: string | null) => {
      const safe = typeof token === 'string' && token.trim().length > 0 ? token.trim() : null;
      return writeSessionToken(safe);
    });

    ipcMain.handle('ghost:open-external', async (_event, targetUrl: string) => {
      if (!isSafeHttpUrl(targetUrl)) return false;
      await shell.openExternal(targetUrl);
      return true;
    });
  });

  app.on('will-quit', () => {
    globalShortcut.unregisterAll();
  });

  app.on('before-quit', () => {
    isQuitting = true;
  });
}
