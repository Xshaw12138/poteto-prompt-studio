const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('potetoDesktop', {
  isDesktop: true,
  setTheme: (theme) => ipcRenderer.send('desktop:set-theme', theme === 'dark' ? 'dark' : 'light'),
  getInfo: () => ipcRenderer.invoke('desktop:get-info'),
  toggleLan: (enabled) => ipcRenderer.invoke('desktop:toggle-lan', Boolean(enabled)),
  toggleTray: (enabled) => ipcRenderer.invoke('desktop:toggle-tray', Boolean(enabled)),
  toggleAutoStart: (enabled) => ipcRenderer.invoke('desktop:toggle-autostart', Boolean(enabled)),
  toggleLanReadOnly: (enabled) => ipcRenderer.invoke('desktop:toggle-lan-readonly', Boolean(enabled)),
  readClipboard: () => ipcRenderer.invoke('desktop:read-clipboard'),
  onClipboardCheck: (cb) => {
    const handler = (_event, payload) => cb(payload);
    ipcRenderer.on('desktop:clipboard-check', handler);
    return () => ipcRenderer.removeListener('desktop:clipboard-check', handler);
  },
  toggleShortcut: (enabled) => ipcRenderer.invoke('desktop:toggle-shortcut', Boolean(enabled)),
  copyText: (text) => ipcRenderer.invoke('desktop:copy-text', String(text || '')),
  openExternal: (url) => ipcRenderer.invoke('desktop:open-external', String(url || '')),
  openPath: (kind) => ipcRenderer.invoke('desktop:open-path', String(kind || '')),
  windowAction: (action) => ipcRenderer.send('desktop:window-action', String(action || '')),
});
