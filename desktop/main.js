// ClarityPass Desktop (Windows, macOS, Linux) — Electron.
const { app, BrowserWindow, protocol, net, shell, clipboard, ipcMain, Tray, Menu, globalShortcut, powerMonitor, nativeImage, session } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');

const WEB = app.isPackaged ? path.join(process.resourcesPath, 'web') : path.join(__dirname, '..', 'src');
let win = null;
let tray = null;
let quitting = false;

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
]);

if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => showWindow());

function showWindow() {
  if (!win) return createWindow();
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function createWindow() {
  win = new BrowserWindow({
    width: 1200,
    height: 780,
    minWidth: 380,
    minHeight: 500,
    title: 'ClarityPass',
    icon: path.join(WEB, 'icons', 'icon-512.png'),
    backgroundColor: '#0e1118',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });
  win.setContentProtection(true); // impede capturas de ecrã da janela (Windows/macOS)
  win.loadURL('app://claritypass/index.html');
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://')) e.preventDefault(); });
  win.on('close', (e) => {
    if (!quitting && tray) { e.preventDefault(); win.hide(); }
  });
  win.on('closed', () => { win = null; });
}

function createTray() {
  const img = nativeImage.createFromPath(path.join(WEB, 'icons', process.platform === 'darwin' ? 'icon-16.png' : 'icon-32.png'));
  tray = new Tray(img);
  tray.setToolTip('ClarityPass');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Abrir ClarityPass', click: showWindow },
    { label: 'Bloquear cofre', click: () => win?.webContents.send('system-lock') },
    { type: 'separator' },
    { label: 'Sair', click: () => { quitting = true; app.quit(); } },
  ]));
  tray.on('click', showWindow);
}

let clipTimer = null;
ipcMain.handle('copy', (_e, text, seconds) => {
  clipboard.writeText(String(text));
  clearTimeout(clipTimer);
  if (seconds > 0) {
    clipTimer = setTimeout(() => { if (clipboard.readText() === String(text)) clipboard.clear(); }, seconds * 1000);
  }
});
ipcMain.handle('open-external', (_e, url) => {
  if (/^https?:\/\//i.test(url)) shell.openExternal(url);
});

app.whenReady().then(() => {
  protocol.handle('app', (req) => {
    const { pathname } = new URL(req.url);
    const file = path.normalize(path.join(WEB, decodeURIComponent(pathname)));
    if (!file.startsWith(WEB)) return new Response('Forbidden', { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });
  session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => cb(perm === 'clipboard-sanitized-write'));
  createWindow();
  createTray();
  globalShortcut.register('CommandOrControl+Shift+P', showWindow);
  for (const ev of ['lock-screen', 'suspend']) powerMonitor.on(ev, () => win?.webContents.send('system-lock'));
});

app.on('before-quit', () => { quitting = true; clipboard.clear(); });
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', showWindow);
