// Ponte segura entre a interface e o Electron (contextIsolation).
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('claritypassDesktop', {
  copy: (text, seconds) => ipcRenderer.invoke('copy', text, seconds),
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  onSystemLock: (fn) => ipcRenderer.on('system-lock', () => fn()),
});
