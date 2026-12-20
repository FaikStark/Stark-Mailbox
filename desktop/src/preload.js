'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const call = (ch, ...a) => ipcRenderer.invoke(ch, ...a);
contextBridge.exposeInMainWorld('api', {
  state: () => call('state'),
  setup: (password) => call('setup', password),
  unlock: (password) => call('unlock', password),
  lock: () => call('lock'),
  setPassword: (p) => call('setPassword', p),
  disablePassword: (p) => call('disablePassword', p),
  presets: () => call('presets'),
  addAccount: (a) => call('addAccount', a),
  removeAccount: (id) => call('removeAccount', id),
  accounts: () => call('accounts'),
  folders: (id) => call('folders', id),
  list: (id, folder, page, q) => call('list', id, folder, page, q),
  read: (id, folder, uid) => call('read', id, folder, uid),
  saveAttachment: (id, folder, uid, idx) => call('saveAttachment', id, folder, uid, idx),
  flag: (id, folder, uid, flag, on) => call('flag', id, folder, uid, flag, on),
  move: (id, folder, uid, target) => call('move', id, folder, uid, target),
  remove: (id, folder, uid) => call('remove', id, folder, uid),
  send: (id, draft) => call('send', id, draft),
  saveDraft: (id, draft) => call('saveDraft', id, draft),
  pickFiles: () => call('pickFiles'),
  openExternal: (url) => call('openExternal', url),
  settings: () => call('settings'),
  setSettings: (s) => call('setSettings', s),
  usbDrives: () => call('usbDrives'),
  usbPickFolder: () => call('usbPickFolder'),
  usbInstall: (dest) => call('usbInstall', dest),
  showItem: (p) => call('showItem', p),
  on: (ch, fn) => {
    const h = (_e, d) => fn(d);
    ipcRenderer.on(ch, h);
    return () => ipcRenderer.removeListener(ch, h);
  }
});
