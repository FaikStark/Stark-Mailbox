'use strict';
// Çekirdek mantık testleri (Electron gerektirmez): node test/run.js
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Vault } = require('../src/vault');
const usb = require('../src/usb');

const fakeSafe = {
  isEncryptionAvailable: () => true,
  encryptString: (s) => Buffer.from('ENC:' + Buffer.from(s).toString('hex')),
  decryptString: (b) => Buffer.from(b.toString().slice(4), 'hex').toString()
};

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'stark-'));

  // --- kasa: cihaz anahtarı ---
  const v1 = new Vault(path.join(tmp, 'v1'), fakeSafe);
  assert(!v1.isSetup());
  await v1.create(null);
  assert(v1.isSetup() && v1.passwordless() && v1.unlocked());
  v1.save([{ id: 'a', email: 'x@y.z', password: 'gizli' }]);
  const v1b = new Vault(path.join(tmp, 'v1'), fakeSafe);
  await v1b.unlock();
  assert.strictEqual(v1b.accounts()[0].password, 'gizli');

  // --- cihaz -> parola ---
  await v1b.setPassword('uzunparola1');
  assert(!v1b.passwordless());
  const v1c = new Vault(path.join(tmp, 'v1'), fakeSafe);
  await assert.rejects(() => v1c.unlock('yanlisparola'), /yanlış/);
  await v1c.unlock('uzunparola1');
  assert.strictEqual(v1c.accounts()[0].email, 'x@y.z');
  assert(!fs.existsSync(path.join(tmp, 'v1', 'device.key')));

  // --- parola -> cihaz ---
  await assert.rejects(() => v1c.disablePassword('yanlis'), /yanlış/);
  await v1c.disablePassword('uzunparola1');
  assert(v1c.passwordless());
  const v1d = new Vault(path.join(tmp, 'v1'), fakeSafe);
  await v1d.unlock();
  assert.strictEqual(v1d.accounts()[0].password, 'gizli');

  // --- doğrudan parolalı kasa, kısa parola reddi ---
  const v2 = new Vault(path.join(tmp, 'v2'), null);
  await assert.rejects(() => v2.create('kisa'), /en az 8/);
  await assert.rejects(() => v2.create(null), /güvenli anahtar/);
  await v2.create('sekizkarakter');
  assert(v2.unlocked() && !v2.passwordless());
  // dosyada düz metin yok
  v2.save([{ password: 'cokgizli' }]);
  assert(!fs.readFileSync(path.join(tmp, 'v2', 'accounts.enc')).toString('latin1').includes('cokgizli'));

  // --- USB kurulumu ---
  const src = path.join(tmp, 'app');
  fs.mkdirSync(path.join(src, 'resources', 'x'), { recursive: true });
  fs.mkdirSync(path.join(src, 'data'), { recursive: true });
  fs.writeFileSync(path.join(src, 'Stark Mail.exe'), Buffer.alloc(300000, 7));
  fs.writeFileSync(path.join(src, 'resources', 'x', 'a.bin'), Buffer.alloc(100000, 1));
  fs.writeFileSync(path.join(src, 'data', 'accounts.enc'), 'HESAP-BILGISI'); // kopyalanmamalı
  fs.writeFileSync(path.join(src, 'portable.flag'), 'x');
  const stick = path.join(tmp, 'usb');
  fs.mkdirSync(stick);
  let lastP = null;
  const r = await usb.install(src, stick, (p) => { lastP = p; });
  assert.strictEqual(r.files, 2);
  assert.strictEqual(lastP.done, lastP.total);
  const t = path.join(stick, 'StarkMail');
  assert(fs.existsSync(path.join(t, 'Stark Mail.exe')));
  assert(fs.existsSync(path.join(t, 'resources', 'x', 'a.bin')));
  assert(fs.existsSync(path.join(t, 'portable.flag')));
  assert(fs.existsSync(path.join(t, 'OKU.txt')));
  assert.deepStrictEqual(fs.readdirSync(path.join(t, 'data')), []); // hesap bilgisi kopyalanmadı
  assert.strictEqual(fs.statSync(path.join(t, 'Stark Mail.exe')).size, 300000);
  // kendi içine kurulum reddi
  await assert.rejects(() => usb.install(src, path.join(src, 'resources'), () => {}), /kendi klasörü/);
  const d = await usb.drives();
  assert(Array.isArray(d));

  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('Tüm testler geçti');
})().catch((e) => { console.error('TEST HATASI:', e); process.exit(1); });
