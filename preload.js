const { contextBridge, ipcRenderer } = require('electron');
const CHANNELS = ['settings', 'media', 'lyrics', 'audio', 'stats', 'weather', 'sys', 'covered', 'cursor', 'edit', 'audio-status', 'device-request', 'lift', 'spotify', 'remote', 'pcm'];
contextBridge.exposeInMainWorld('api', {
  get: () => ipcRenderer.invoke('state:get'),
  patch: (p) => ipcRenderer.invoke('settings:patch', p),
  cmd: (c, a) => ipcRenderer.invoke('app:cmd', c, a),
  on: (ch, cb) => { if (CHANNELS.includes(ch)) ipcRenderer.on(ch, (_e, d) => cb(d)); },
  sendFrame: (f) => ipcRenderer.send('audio:frame', f),
  sendPcm: (b) => ipcRenderer.send('audio:pcm', b),
  sendAudioStatus: (s) => ipcRenderer.send('audio:status', s),
});
