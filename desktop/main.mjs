import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { app, BrowserWindow, Menu, Tray, clipboard, dialog, globalShortcut, ipcMain, nativeImage, shell } from 'electron';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function resolveKnowledgePaths() {
  const exeDir = process.env.PORTABLE_EXECUTABLE_DIR || path.dirname(app.getPath('exe'));
  const externalKb = path.join(exeDir, 'knowledge-base', 'structured');
  const externalManifest = path.join(exeDir, 'sources', 'manifest.json');

  if (fs.existsSync(path.join(externalKb, 'operators.json'))) {
    return {
      kbDir: externalKb,
      manifestPath: fs.existsSync(externalManifest) ? externalManifest : '',
      presetsDir: app.isPackaged ? path.join(process.resourcesPath, 'presets') : path.resolve(__dirname, '../docs/presets'),
    };
  }

  if (app.isPackaged) {
    return {
      kbDir: path.join(process.resourcesPath, 'knowledge-base', 'structured'),
      manifestPath: path.join(process.resourcesPath, 'sources', 'manifest.json'),
      presetsDir: path.join(process.resourcesPath, 'presets'),
    };
  }

  return {
    kbDir: path.resolve(__dirname, '../knowledge-base/structured'),
    manifestPath: path.resolve(__dirname, '../sources/manifest.json'),
    presetsDir: path.resolve(__dirname, '../docs/presets'),
  };
}

// Configure KB paths BEFORE importing embedded server
const kbPaths = resolveKnowledgePaths();
process.env.POTETO_KB_DIR = kbPaths.kbDir;
if (kbPaths.manifestPath) process.env.POTETO_MANIFEST_PATH = kbPaths.manifestPath;
if (kbPaths.presetsDir) process.env.POTETO_PRESETS_DIR = kbPaths.presetsDir;

const { createAppServer, listenWithFallback, getLanUrls } = await import('./app-bundle/server.mjs');
const { checkLatestRelease, REPO_URL, RELEASES_URL } = await import('./app-bundle/engine/update-checker.mjs');

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
  process.exit(0);
}

let mainWindow = null;
let tray = null;
let isQuitting = false;
let shortcutRegistered = false;
let httpServer = null;
const desktopInstanceId = `desktop-${crypto.randomBytes(6).toString('hex')}`;
let boundPort = Number(process.env.PORT || 3456);
let currentBindHost = process.env.HOST || '0.0.0.0';
let settingsPath = '';
let userKbPath = '';
const startHidden = process.argv.includes('--hidden');
let desktopSettings = {
  lanEnabled: true,
  lanReadOnlyKb: true,
  port: 3456,
  minimizeToTray: true,
  openAtLogin: false,
  shortcutEnabled: true,
  globalShortcut: 'Alt+Shift+P',
};

function loadDesktopSettings() {
  try {
    if (fs.existsSync(settingsPath)) {
      const saved = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
      if (saved && typeof saved === 'object') {
        desktopSettings = {
          lanEnabled: saved.lanEnabled !== false,
          lanReadOnlyKb: saved.lanReadOnlyKb !== false,
          port: Number(saved.port) || 3456,
          minimizeToTray: saved.minimizeToTray !== false,
          openAtLogin: Boolean(saved.openAtLogin),
          shortcutEnabled: saved.shortcutEnabled !== false,
          globalShortcut: typeof saved.globalShortcut === 'string' && saved.globalShortcut.trim() ? saved.globalShortcut.trim() : 'Alt+Shift+P',
        };
      }
    }
  } catch {
    desktopSettings = {
      lanEnabled: true,
      lanReadOnlyKb: true,
      port: 3456,
      minimizeToTray: true,
      openAtLogin: false,
      shortcutEnabled: true,
      globalShortcut: 'Alt+Shift+P',
    };
  }
  if (process.env.HOST) desktopSettings.lanEnabled = process.env.HOST !== '127.0.0.1';
  if (process.env.PORT) desktopSettings.port = Number(process.env.PORT);
}

function saveDesktopSettings() {
  try {
    fs.writeFileSync(settingsPath, JSON.stringify(desktopSettings, null, 2), 'utf8');
  } catch {
    // Non-fatal
  }
}

async function stopHttpServer() {
  if (!httpServer) return;
  const s = httpServer;
  httpServer = null;
  await new Promise((resolve) => {
    try {
      s.close(() => resolve());
      setTimeout(resolve, 1000);
    } catch {
      resolve();
    }
  });
}

async function verifyOwnServerHealth(port) {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/health`, {
      signal: AbortSignal.timeout(2000),
    });
    if (!res.ok) return false;
    const data = await res.json();
    return Boolean(data && data.ok && data.instanceId === desktopInstanceId);
  } catch {
    return false;
  }
}

async function startHttpServer() {
  await stopHttpServer();
  currentBindHost = desktopSettings.lanEnabled ? '0.0.0.0' : '127.0.0.1';
  const basePort = desktopSettings.port;
  for (let offset = 0; offset < 20; offset++) {
    const candidate = basePort + offset;
    const srv = createAppServer({
      getBindHost: () => currentBindHost,
      getLanReadOnlyKb: () => desktopSettings.lanReadOnlyKb,
      instanceId: desktopInstanceId,
    });
    try {
      const actualPort = await listenWithFallback(srv, candidate, currentBindHost, 0);
      const isOurs = await verifyOwnServerHealth(actualPort);
      if (isOurs) {
        boundPort = actualPort;
        httpServer = srv;
        return boundPort;
      }
      await new Promise((resolve) => {
        try { srv.close(() => resolve()); } catch { resolve(); }
      });
    } catch (err) {
      if (err && err.code === 'EADDRINUSE' && offset < 19) {
        continue;
      }
      throw err;
    }
  }
  throw new Error(`无法在 ${basePort}..${basePort + 19} 范围内绑定独立端口，请关闭占用的旧服务后重试。`);
}

const TITLEBAR_HEIGHT = 52;
const THEME_COLORS = {
  light: { bg: '#edf2f8', symbol: '#141923' },
  dark: { bg: '#0c1018', symbol: '#e6ecf6' },
};

function notifyClipboardCheck() {
  if (!mainWindow || mainWindow.isDestroyed() || mainWindow.webContents.isLoading()) return;
  try {
    const text = String(clipboard.readText() || '');
    mainWindow.webContents.send('desktop:clipboard-check', { text });
  } catch {
    // Non-fatal clipboard read failure
  }
}

function syncAutoLaunch() {
  if (!app.isPackaged || (process.platform !== 'win32' && process.platform !== 'darwin')) {
    return false;
  }
  const exePath = process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
  try {
    app.setLoginItemSettings({
      openAtLogin: Boolean(desktopSettings.openAtLogin),
      path: exePath,
      args: ['--hidden'],
    });
    return true;
  } catch {
    return false;
  }
}

function showAndFocusWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow();
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
  notifyClipboardCheck();
}

function toggleWindowVisibility() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow();
    return;
  }
  if (mainWindow.isVisible() && mainWindow.isFocused() && !mainWindow.isMinimized()) {
    mainWindow.hide();
  } else {
    showAndFocusWindow();
  }
}

function syncGlobalShortcut() {
  try {
    globalShortcut.unregisterAll();
  } catch {}
  shortcutRegistered = false;
  if (!desktopSettings.shortcutEnabled) return false;
  const accel = desktopSettings.globalShortcut || 'Alt+Shift+P';
  try {
    shortcutRegistered = globalShortcut.register(accel, toggleWindowVisibility);
  } catch {
    shortcutRegistered = false;
  }
  return shortcutRegistered;
}

function buildTrayMenu() {
  const lans = currentBindHost === '0.0.0.0' ? getLanUrls(boundPort) : [];
  const primaryLan = lans.find((l) => !l.isVirtual) || lans[0] || null;
  const template = [
    { label: '显示主窗口', click: () => showAndFocusWindow() },
    { type: 'separator' },
    {
      label: '开放局域网访问',
      type: 'checkbox',
      checked: desktopSettings.lanEnabled,
      click: async (menuItem) => {
        desktopSettings.lanEnabled = menuItem.checked;
        saveDesktopSettings();
        try {
          await startHttpServer();
          updateTrayMenu();
        } catch (err) {
          dialog.showErrorBox('切换局域网监听失败', String(err.message || err));
        }
      },
    },
    ...(primaryLan
      ? [{ label: `复制内网地址 (${primaryLan.url})`, click: () => clipboard.writeText(primaryLan.url) }]
      : []),
    {
      label: '开机静默启动',
      type: 'checkbox',
      checked: Boolean(desktopSettings.openAtLogin),
      enabled: Boolean(app.isPackaged),
      click: (menuItem) => {
        desktopSettings.openAtLogin = Boolean(menuItem.checked);
        saveDesktopSettings();
        syncAutoLaunch();
      },
    },
    {
      label: '在默认浏览器打开',
      click: () => shell.openExternal(`http://127.0.0.1:${boundPort}`),
    },
    {
      label: '检查更新 / Check Updates',
      click: async () => {
        const res = await checkLatestRelease(app.getVersion());
        if (!res.ok) {
          dialog.showMessageBox({
            type: 'warning',
            title: '检查更新',
            message: `暂时无法连接 GitHub Releases：${res.error || '未知错误'}`,
            buttons: ['确定', '打开 Releases 页面'],
          }).then((r) => {
            if (r.response === 1) shell.openExternal(RELEASES_URL);
          });
          return;
        }
        if (res.hasUpdate) {
          dialog.showMessageBox({
            type: 'info',
            title: '发现新版本',
            message: `发现新版本 v${res.latestVersion}（当前 v${res.currentVersion}）`,
            buttons: ['前往下载', '稍后再说'],
            defaultId: 0,
          }).then((r) => {
            if (r.response === 0) shell.openExternal(res.releaseUrl || RELEASES_URL);
          });
        } else {
          dialog.showMessageBox({
            type: 'info',
            title: '检查更新',
            message: `当前已是最新版本 (v${res.currentVersion})。`,
            buttons: ['确定'],
          });
        }
      },
    },
    {
      label: 'GitHub 开源主页',
      click: () => shell.openExternal(REPO_URL),
    },
    { type: 'separator' },
    {
      label: '彻底退出',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ];
  return Menu.buildFromTemplate(template);
}

function updateTrayMenu() {
  if (!tray || tray.isDestroyed()) return;
  tray.setContextMenu(buildTrayMenu());
}

function setupTray() {
  if (tray && !tray.isDestroyed()) return;
  const icoPath = path.join(__dirname, 'assets', 'icon.ico');
  const pngPath = path.join(__dirname, 'assets', 'icon.png');
  const iconFile = fs.existsSync(icoPath) ? icoPath : fs.existsSync(pngPath) ? pngPath : '';
  if (!iconFile) return;
  const image = nativeImage.createFromPath(iconFile);
  tray = new Tray(image);
  tray.setToolTip('Poteto Prompt Studio · 提示词升级工作台');
  tray.on('click', () => showAndFocusWindow());
  tray.on('double-click', () => showAndFocusWindow());
  updateTrayMenu();
}

function getDesktopInfo() {
  const lans = currentBindHost === '0.0.0.0' ? getLanUrls(boundPort) : [];
  return {
    version: app.getVersion(),
    lanEnabled: desktopSettings.lanEnabled,
    lanReadOnlyKb: desktopSettings.lanReadOnlyKb,
    bindHost: currentBindHost,
    boundPort,
    localUrl: `http://127.0.0.1:${boundPort}`,
    lanUrls: lans,
    kbDir: kbPaths.kbDir,
    userDataDir: app.getPath('userData'),
    userKbPath,
    minimizeToTray: desktopSettings.minimizeToTray,
    openAtLogin: Boolean(desktopSettings.openAtLogin),
    canAutoLaunch: Boolean(app.isPackaged),
    shortcutEnabled: desktopSettings.shortcutEnabled,
    globalShortcut: desktopSettings.globalShortcut,
    shortcutRegistered,
  };
}

function registerIpcHandlers() {
  ipcMain.on('desktop:set-theme', (_event, theme) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const palette = theme === 'dark' ? THEME_COLORS.dark : THEME_COLORS.light;
    mainWindow.setBackgroundColor(palette.bg);
    if (typeof mainWindow.setTitleBarOverlay === 'function') {
      mainWindow.setTitleBarOverlay({
        color: '#00000000',
        symbolColor: palette.symbol,
        height: TITLEBAR_HEIGHT,
      });
    }
  });

  ipcMain.handle('desktop:get-info', () => getDesktopInfo());

  ipcMain.handle('desktop:toggle-lan', async (_event, enabled) => {
    desktopSettings.lanEnabled = Boolean(enabled);
    saveDesktopSettings();
    try {
      const prevPort = boundPort;
      await startHttpServer();
      if (mainWindow && !mainWindow.isDestroyed() && prevPort !== boundPort) {
        await mainWindow.loadURL(`http://127.0.0.1:${boundPort}`);
      }
      updateTrayMenu();
      return { ok: true, info: getDesktopInfo() };
    } catch (err) {
      return { ok: false, error: String(err.message || err), info: getDesktopInfo() };
    }
  });

  ipcMain.handle('desktop:toggle-tray', (_event, enabled) => {
    desktopSettings.minimizeToTray = Boolean(enabled);
    saveDesktopSettings();
    return { ok: true, info: getDesktopInfo() };
  });

  ipcMain.handle('desktop:toggle-autostart', (_event, enabled) => {
    if (!app.isPackaged) {
      return { ok: false, error: '仅在打包后的桌面客户端中支持开机自启', info: getDesktopInfo() };
    }
    desktopSettings.openAtLogin = Boolean(enabled);
    saveDesktopSettings();
    const ok = syncAutoLaunch();
    updateTrayMenu();
    return { ok, info: getDesktopInfo() };
  });

  ipcMain.handle('desktop:toggle-lan-readonly', (_event, enabled) => {
    desktopSettings.lanReadOnlyKb = Boolean(enabled);
    saveDesktopSettings();
    updateTrayMenu();
    return { ok: true, info: getDesktopInfo() };
  });

  ipcMain.handle('desktop:read-clipboard', () => {
    try {
      return { ok: true, text: String(clipboard.readText() || '') };
    } catch {
      return { ok: false, text: '' };
    }
  });

  ipcMain.handle('desktop:toggle-shortcut', (_event, enabled) => {
    desktopSettings.shortcutEnabled = Boolean(enabled);
    saveDesktopSettings();
    syncGlobalShortcut();
    return { ok: true, info: getDesktopInfo() };
  });

  ipcMain.handle('desktop:copy-text', (_event, text) => {
    clipboard.writeText(String(text || ''));
    return { ok: true };
  });

  ipcMain.handle('desktop:open-external', async (_event, url) => {
    const raw = String(url || '');
    if (!/^https?:\/\//i.test(raw)) {
      return { ok: false, error: 'Unsupported URL scheme' };
    }
    await shell.openExternal(raw);
    return { ok: true };
  });

  ipcMain.handle('desktop:open-path', async (_event, kind) => {
    const target = kind === 'kb' ? kbPaths.kbDir : kind === 'userData' ? app.getPath('userData') : '';
    if (!target) return { ok: false, error: 'Unknown path kind' };
    const errMsg = await shell.openPath(target);
    return errMsg ? { ok: false, error: errMsg } : { ok: true };
  });

  ipcMain.on('desktop:window-action', (_event, action) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (action === 'reload') mainWindow.webContents.reload();
    else if (action === 'forceReload') mainWindow.webContents.reloadIgnoringCache();
    else if (action === 'toggleDevTools') mainWindow.webContents.toggleDevTools();
    else if (action === 'quit') {
      isQuitting = true;
      app.quit();
    }
  });
}

function attachShortcutsAndContextMenu(win) {
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    const ctrl = input.control || input.meta;
    const key = String(input.key || '').toLowerCase();
    if (key === 'f12' || (ctrl && input.shift && key === 'i')) {
      event.preventDefault();
      win.webContents.toggleDevTools();
    } else if (ctrl && input.shift && key === 'r') {
      event.preventDefault();
      win.webContents.reloadIgnoringCache();
    } else if (ctrl && !input.shift && key === 'r') {
      event.preventDefault();
      win.webContents.reload();
    } else if (ctrl && !input.shift && key === 'q') {
      event.preventDefault();
      isQuitting = true;
      app.quit();
    }
  });

  win.webContents.on('context-menu', (_event, params) => {
    const items = [];
    if (params.isEditable) {
      items.push(
        { label: '撤销', role: 'undo', enabled: params.editFlags.canUndo },
        { label: '重做', role: 'redo', enabled: params.editFlags.canRedo },
        { type: 'separator' },
        { label: '剪切', role: 'cut', enabled: params.editFlags.canCut },
        { label: '复制', role: 'copy', enabled: params.editFlags.canCopy },
        { label: '粘贴', role: 'paste', enabled: params.editFlags.canPaste },
        { type: 'separator' },
        { label: '全选', role: 'selectAll', enabled: params.editFlags.canSelectAll }
      );
    } else if (params.selectionText) {
      items.push(
        { label: '复制', role: 'copy' },
        { label: '全选', role: 'selectAll' }
      );
    }
    if (items.length > 0) {
      Menu.buildFromTemplate(items).popup({ window: win });
    }
  });
}

function createWindow() {
  const iconPath = path.join(__dirname, 'assets', 'icon.png');
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    show: !startHidden,
    title: 'Poteto Prompt Studio',
    backgroundColor: THEME_COLORS.light.bg,
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#00000000',
      symbolColor: THEME_COLORS.light.symbol,
      height: TITLEBAR_HEIGHT,
    },
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });

  attachShortcutsAndContextMenu(mainWindow);

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url) && !url.startsWith(`http://127.0.0.1:${boundPort}`)) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  mainWindow.on('focus', () => {
    notifyClipboardCheck();
  });

  mainWindow.webContents.once('did-finish-load', () => {
    notifyClipboardCheck();
  });

  mainWindow.on('close', (event) => {
    if (!isQuitting && desktopSettings.minimizeToTray) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.loadURL(`http://127.0.0.1:${boundPort}`);
}

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.whenReady().then(async () => {
  settingsPath = path.join(app.getPath('userData'), 'desktop-settings.json');
  userKbPath = path.join(app.getPath('userData'), 'user-kb.json');
  process.env.POTETO_USER_KB_PATH = userKbPath;
  loadDesktopSettings();
  try {
    await startHttpServer();
    Menu.setApplicationMenu(null);
    registerIpcHandlers();
    createWindow();
    setupTray();
    syncGlobalShortcut();
    if (desktopSettings.openAtLogin) {
      syncAutoLaunch();
    }
  } catch (err) {
    dialog.showErrorBox('Poteto Prompt Studio 启动失败', String(err.stack || err.message || err));
    app.quit();
  }
});

app.on('before-quit', async () => {
  isQuitting = true;
  await stopHttpServer();
});

app.on('will-quit', () => {
  try {
    globalShortcut.unregisterAll();
  } catch {}
  if (tray && !tray.isDestroyed()) {
    tray.destroy();
    tray = null;
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && !desktopSettings.minimizeToTray) {
    app.quit();
  }
});
