const { contextBridge, ipcRenderer } = require('electron');
const call = (ch) => (a) => ipcRenderer.invoke(ch, a);
contextBridge.exposeInMainWorld('sigeonApp', { host: call('host'), stop: call('stop'), discover: call('discover'), probe: call('probe') });
