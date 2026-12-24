const { contextBridge, ipcRenderer, webUtils } = require('electron');
contextBridge.exposeInMainWorld('toasti', {
  call: (name, ...args) => ipcRenderer.invoke('call', name, args).then((r) => { if (r.error) throw new Error(r.error); return r.value; }),
  on: (name, fn) => ipcRenderer.on(name, (_e, ...a) => fn(...a)),
  pathOf: (file) => webUtils.getPathForFile(file),
});
