const { contextBridge, ipcRenderer } = require('electron');

const on = (channel, cb) => {
  const h = (_e, data) => cb(data);
  ipcRenderer.on(channel, h);
  return () => ipcRenderer.removeListener(channel, h);
};

contextBridge.exposeInMainWorld('treeApi', {
  platform: process.platform,
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (partial) => ipcRenderer.invoke('settings:set', partial),
  resetDefaults: () => ipcRenderer.invoke('settings:reset'),
  onSettings: (cb) => on('settings:changed', cb),
  getTimer: () => ipcRenderer.invoke('timer:get'),
  onTimer: (cb) => on('timer:state', cb),
  onSparkle: (cb) => on('sparkle', cb),
  onBubble: (cb) => on('bubble', cb),
  onTyping: (cb) => on('typing', cb),
  getTypingState: () => ipcRenderer.invoke('typing:get'),
  onTypingState: (cb) => on('typing:state', cb),
  requestTypingPermission: () => ipcRenderer.send('typing:permission'),
  getUpdate: () => ipcRenderer.invoke('update:get'),
  checkUpdate: () => ipcRenderer.invoke('update:check'),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  openUpdatePage: () => ipcRenderer.send('update:page'),
  onUpdate: (cb) => on('update:state', cb),
  onUpdateFocus: (cb) => on('update:focus', cb),
  getLoginStatus: () => ipcRenderer.invoke('login:status'),
  onLoginStatus: (cb) => on('login:status', cb),
  timerToggle: () => ipcRenderer.send('timer:toggle'),
  timerReset: () => ipcRenderer.send('timer:reset'),
  timerSkip: () => ipcRenderer.send('timer:skip'),
  testSparkle: () => ipcRenderer.send('sparkle:test'),
  testCheer: () => ipcRenderer.send('cheer:test'),
  bubbleRandom: () => ipcRenderer.send('bubble:random'),
  ready: () => ipcRenderer.send('renderer:ready'),
  setIgnoreMouse: (v) => ipcRenderer.send('mouse:ignore', !!v),
  dragStart: () => ipcRenderer.send('drag:start'),
  dragEnd: () => ipcRenderer.send('drag:end'),
  showMenu: () => ipcRenderer.send('menu:show'),
  openSettings: () => ipcRenderer.send('settings:open'),
  closeSettings: () => ipcRenderer.send('settings:close'),
  getLayout: () => ipcRenderer.invoke('layout:get'),
  onLayout: (cb) => on('layout', cb),
  hide: () => ipcRenderer.send('win:hide'),
  sizeStep: (d) => ipcRenderer.send('size:step', d),
});
