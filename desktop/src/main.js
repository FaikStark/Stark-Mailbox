'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell, safeStorage, Notification, Tray, Menu, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { Vault } = require('./vault');
const { Mail } = require('./mail');
const usb = require('./usb');

// ---- USB kurulum exe'si: resources/usb-setup.flag varsa yalnızca kurulum penceresi açılır ----
const SETUP = app.isPackaged && fs.existsSync(path.join(process.resourcesPath, 'usb-setup.flag'));

// ---- taşınabilir mod: exe'nin yanında portable.flag varsa her şey yanındaki data klasöründe ----
const exeDir = app.isPackaged ? path.dirname(process.execPath) : path.join(__dirname, '..');
const PORTABLE = app.isPackaged
  ? fs.existsSync(path.join(exeDir, 'portable.flag'))
  : process.env.STARK_PORTABLE === '1';
let dataDir;
if (PORTABLE) {
  dataDir = path.join(exeDir, 'data');
  fs.mkdirSync(path.join(dataDir, 'electron'), { recursive: true });
  app.setPath('userData', path.join(dataDir, 'electron'));
} else {
  dataDir = path.join(app.getPath('userData'), 'data');
}
fs.mkdirSync(dataDir, { recursive: true });

if (!app.requestSingleInstanceLock()) { app.quit(); }

const PRESETS = [
  { id: 'starkforge', name: 'Starkforge', imapHost: 'venus.hostingdunyam.net', imapPort: 993, smtpHost: 'venus.hostingdunyam.net', smtpPort: 465, hint: 'E-posta hesabının şifresini kullan.' },
  { id: 'gmail', name: 'Gmail', imapHost: 'imap.gmail.com', imapPort: 993, smtpHost: 'smtp.gmail.com', smtpPort: 465, hint: 'Gmail için "Uygulama şifresi" gerekir.' },
  { id: 'yandex', name: 'Yandex', imapHost: 'imap.yandex.com', imapPort: 993, smtpHost: 'smtp.yandex.com', smtpPort: 465, hint: 'Yandex ayarlarında uygulama parolası oluştur.' },
  { id: 'icloud', name: 'iCloud', imapHost: 'imap.mail.me.com', imapPort: 993, smtpHost: 'smtp.mail.me.com', smtpPort: 587, hint: 'Apple ID için uygulamaya özel parola gerekir.' },
  { id: 'other', name: 'Diğer', imapHost: '', imapPort: 993, smtpHost: '', smtpPort: 465, hint: 'Sunucu bilgilerini e-posta sağlayıcından öğren.' }
];
// Sunucu adresleri arayüzde yalnızca "Diğer" seçilince gösterilir; hazır sağlayıcılarda gizli kalır.
const publicPresets = () => PRESETS.map((p) => (p.id === 'other' ? p : { id: p.id, name: p.name, hint: p.hint }));

const vault = new Vault(dataDir, safeStorage);
const mail = new Mail();
const settingsFile = path.join(dataDir, 'settings.json');
let settings = { notify: true, theme: 'dark' };
try { settings = { ...settings, ...JSON.parse(fs.readFileSync(settingsFile, 'utf8')) }; } catch { /* ilk açılış */ }
const saveSettings = () => fs.writeFileSync(settingsFile, JSON.stringify(settings));

let win = null;
let tray = null;
let quitting = false;

const send = (ch, d) => { if (win && !win.isDestroyed()) win.webContents.send(ch, d); };
const find = (id) => {
  const a = vault.accounts().find((x) => x.id === id);
  if (!a) throw new Error('Hesap bulunamadı');
  return a;
};
const wrap = (fn) => async (_e, ...args) => {
  try { return { ok: true, data: await fn(...args) }; }
  catch (e) { return { ok: false, error: friendly(e) }; }
};
function friendly(e) {
  const m = (e && (e.responseText || e.message)) || String(e);
  if (e && e.authenticationFailed) return 'Giriş başarısız: e-posta veya parola hatalı';
  if (/ENOTFOUND|EAI_AGAIN/.test(m)) return 'Sunucuya ulaşılamadı. İnternet bağlantını kontrol et. Okul/iş ağında alan adı engelli olabilir: VPN aç ya da web postayı kullan (starkforge.site)';
  if (/ETIMEDOUT|timed? ?out|ECONNREFUSED|ECONNRESET|EHOSTUNREACH|ENETUNREACH|ESOCKET/i.test(m)) return 'Sunucuya bağlanılamadı. Bu ağ (okul/iş) e-posta portlarını (993, 143, 465, 587) engelliyor olabilir. Çözüm: VPN aç ya da tarayıcıdan web postayı kullan (starkforge.site)';
  return m;
}

function startWatchers() {
  if (!vault.unlocked()) return;
  for (const a of vault.accounts()) {
    mail.watch(a, {
      arrived: (m) => {
        send('arrived', m);
        if (settings.notify && Notification.isSupported()) {
          const n = new Notification({ title: m.from, body: m.subject, icon: path.join(__dirname, '..', 'assets', 'logo.png') });
          n.on('click', () => { showWindow(); send('open', m); });
          n.show();
        }
      },
      changed: () => send('changed', { accountId: a.id })
    });
  }
}

function showWindow() {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function createWindow() {
  win = new BrowserWindow({
    width: SETUP ? 560 : 1280, height: SETUP ? 640 : 820, minWidth: SETUP ? 480 : 900, minHeight: SETUP ? 560 : 600,
    backgroundColor: '#0a0a0c', title: 'Stark Mail', autoHideMenuBar: true,
    icon: path.join(__dirname, '..', 'assets', 'icon.ico'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false }
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, 'renderer', SETUP ? 'setup.html' : 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => { openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) { e.preventDefault(); openExternal(url); } });
  win.on('close', (e) => {
    if (!SETUP && !quitting && tray && settings.notify && vault.unlocked()) { e.preventDefault(); win.hide(); }
  });
}

function openExternal(url) {
  if (/^(https?:|mailto:)/i.test(url)) shell.openExternal(url);
}

function createTray() {
  try {
    tray = new Tray(nativeImage.createFromPath(path.join(__dirname, '..', 'assets', 'logo.png')).resize({ width: 16, height: 16 }));
    tray.setToolTip('Stark Mail');
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'Stark Mail\'i aç', click: showWindow },
      { label: 'Çıkış', click: () => { quitting = true; app.quit(); } }
    ]));
    tray.on('click', showWindow);
  } catch { tray = null; }
}

app.on('second-instance', showWindow);
app.on('before-quit', () => { quitting = true; mail.disconnectAll(); });
app.on('window-all-closed', () => { if (quitting || !tray) app.quit(); });

app.whenReady().then(() => {
  // İçerik güvenliği: harici betik yok, resimler serbest (kullanıcı isteği: resimler hep gösterilsin)
  require('electron').session.defaultSession.webRequest.onHeadersReceived((d, cb) => {
    cb({ responseHeaders: { ...d.responseHeaders, 'Content-Security-Policy': ["default-src 'self'; img-src 'self' file: data: https: http:; style-src 'self' 'unsafe-inline'; script-src 'self'; frame-src 'self' about:"] } });
  });
  if (SETUP) { createWindow(); return; }
  createWindow();
  createTray();
  if (vault.isSetup() && vault.passwordless()) {
    vault.unlock().then(startWatchers).catch(() => {});
  }
});

// ---- IPC ----
ipcMain.handle('state', wrap(async () => ({
  portable: PORTABLE,
  setup: vault.isSetup(),
  unlocked: vault.unlocked(),
  passwordless: vault.isSetup() ? vault.passwordless() : false,
  deviceKey: vault.deviceKeyAvailable(),
  version: app.getVersion()
})));

ipcMain.handle('setup', wrap(async (password) => {
  // Taşınabilir modda cihaz anahtarı USB ile taşınamayacağı için ana parola zorunlu.
  if (PORTABLE && !password) throw new Error('USB sürümünde ana parola zorunlu');
  await vault.create(password || null);
  startWatchers();
}));
ipcMain.handle('unlock', wrap(async (password) => { await vault.unlock(password); startWatchers(); }));
ipcMain.handle('lock', wrap(async () => { mail.disconnectAll(); vault.lock(); }));
ipcMain.handle('setPassword', wrap(async (p) => { await vault.setPassword(p); }));
ipcMain.handle('disablePassword', wrap(async (p) => {
  if (PORTABLE) throw new Error('USB sürümünde ana parola kapatılamaz');
  await vault.disablePassword(p);
}));

ipcMain.handle('presets', wrap(async () => publicPresets()));
ipcMain.handle('accounts', wrap(async () => vault.accounts().map((a) => ({ id: a.id, email: a.email, name: a.name }))));
ipcMain.handle('addAccount', wrap(async (input) => {
  const p = PRESETS.find((x) => x.id === input.preset) || PRESETS[PRESETS.length - 1];
  let email = String(input.email || '').trim();
  if (p.id === 'starkforge' && email && !email.includes('@')) email += '@starkforge.site';
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Geçerli bir e-posta adresi yaz');
  if (!input.password) throw new Error('Parola boş olamaz');
  const a = {
    id: crypto.randomUUID(), email, name: String(input.name || '').trim(), user: String(input.user || email).trim(), password: input.password,
    imapHost: p.id === 'other' ? String(input.imapHost || '').trim() : p.imapHost,
    imapPort: p.id === 'other' ? Number(input.imapPort) || 993 : p.imapPort,
    smtpHost: p.id === 'other' ? String(input.smtpHost || '').trim() : p.smtpHost,
    smtpPort: p.id === 'other' ? Number(input.smtpPort) || 465 : p.smtpPort
  };
  if (!a.imapHost || !a.smtpHost) throw new Error('Sunucu bilgileri eksik');
  await mail.test(a);
  const list = vault.accounts();
  if (list.some((x) => x.email.toLowerCase() === email.toLowerCase())) throw new Error('Bu hesap zaten ekli');
  list.push(a);
  vault.save(list);
  mail.watch(a, { arrived: (m) => send('arrived', m), changed: () => send('changed', { accountId: a.id }) });
  return { id: a.id, email: a.email, name: a.name };
}));
ipcMain.handle('removeAccount', wrap(async (id) => {
  mail.disconnect(id);
  vault.save(vault.accounts().filter((a) => a.id !== id));
}));

ipcMain.handle('folders', wrap((id) => mail.folders(find(id))));
ipcMain.handle('list', wrap((id, folder, page, q) => mail.list(find(id), folder, page || 0, q || '')));
ipcMain.handle('read', wrap((id, folder, uid) => mail.read(find(id), folder, uid)));
ipcMain.handle('flag', wrap((id, folder, uid, flag, on) => mail.flag(find(id), folder, uid, flag, on)));
ipcMain.handle('move', wrap((id, folder, uid, t) => mail.move(find(id), folder, uid, t)));
ipcMain.handle('remove', wrap((id, folder, uid) => mail.remove(find(id), folder, uid)));
ipcMain.handle('send', wrap((id, d) => mail.send(find(id), d)));
ipcMain.handle('saveDraft', wrap((id, d) => mail.saveDraft(find(id), d)));
ipcMain.handle('saveAttachment', wrap(async (id, folder, uid, idx) => {
  const at = await mail.attachment(find(id), folder, uid, idx);
  const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('downloads'), path.basename(at.name)) });
  if (r.canceled || !r.filePath) return { saved: false };
  fs.writeFileSync(r.filePath, at.data);
  return { saved: true, path: r.filePath };
}));
ipcMain.handle('pickFiles', wrap(async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile', 'multiSelections'] });
  return r.canceled ? [] : r.filePaths.map((p) => ({ path: p, name: path.basename(p), size: fs.statSync(p).size }));
}));
ipcMain.handle('openExternal', wrap(async (url) => openExternal(String(url))));
ipcMain.handle('showItem', wrap(async (p) => { shell.showItemInFolder(String(p)); }));

ipcMain.handle('settings', wrap(async () => settings));
ipcMain.handle('setSettings', wrap(async (s) => {
  settings = { ...settings, notify: !!s.notify, theme: s.theme === 'light' ? 'light' : 'dark' };
  saveSettings();
  return settings;
}));

// ---- USB kurulum sihirbazı (yalnızca kurulu sürümde) ----
ipcMain.handle('usbDrives', wrap(async () => { if (PORTABLE) throw new Error('Sihirbaz yalnızca ana programdan çalışır'); return usb.drives(); }));
ipcMain.handle('usbPickFolder', wrap(async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'], title: 'USB bellek veya klasör seç' });
  if (r.canceled || !r.filePaths[0]) return null;
  const p = r.filePaths[0];
  let free = 0;
  try { const s = fs.statfsSync(p); free = s.bavail * s.bsize; } catch { /* bilinmiyor */ }
  return { path: p, label: path.basename(p) || p, free };
}));
ipcMain.handle('usbInstall', wrap(async (dest) => {
  if (PORTABLE) throw new Error('Sihirbaz yalnızca ana programdan çalışır');
  // Program klasörü kopyalanır; hesaplar ve ayarlar (data) kesinlikle kopyalanmaz.
  return usb.install(exeDir, String(dest), (p) => send('usbProgress', p));
}));
