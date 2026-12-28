const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktop', {
  setAlwaysOnTop: (enabled) => ipcRenderer.send('set-always-on-top', enabled),
});
