const { app, BrowserWindow, Menu, ipcMain, powerSaveBlocker, session } = require('electron');
const path = require('node:path');

let mainWindow = null;

function isVideoOnly(details) {
  const types = details.mediaTypes ?? (details.mediaType ? [details.mediaType] : []);
  return !types.includes('audio');
}

function restrictPermissions() {
  const allowed = (permission, details) =>
    permission === 'fullscreen' || (permission === 'media' && isVideoOnly(details ?? {}));

  session.defaultSession.setPermissionRequestHandler((_contents, permission, callback, details) =>
    callback(allowed(permission, details)));
  session.defaultSession.setPermissionCheckHandler((_contents, permission, _origin, details) =>
    allowed(permission, details));
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 800,
    minWidth: 900,
    minHeight: 500,
    backgroundColor: '#15181c',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      // Keep the live images running while the CNC software has the focus.
      backgroundThrottling: false,
    },
  });
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event) => event.preventDefault());
  mainWindow.on('closed', () => { mainWindow = null; });
  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

// A second instance would compete for the same cameras.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    // macOS needs its application menu for the standard shortcuts.
    if (process.platform !== 'darwin') Menu.setApplicationMenu(null);
    restrictPermissions();
    powerSaveBlocker.start('prevent-display-sleep');
    ipcMain.on('set-always-on-top', (_event, enabled) => mainWindow?.setAlwaysOnTop(Boolean(enabled)));
    createWindow();
    app.on('activate', () => { if (!mainWindow) createWindow(); });
  });

  app.on('window-all-closed', () => app.quit());
}
