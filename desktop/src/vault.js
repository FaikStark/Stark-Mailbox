'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

/**
 * Hesaplar AES-256-GCM ile şifreli saklanır.
 * - "password": anahtar ana paroladan (scrypt) türetilir. Taşınabilir (USB) kurulumda zorunludur.
 * - "device":   rastgele anahtar, işletim sisteminin güvenli deposuyla (Windows DPAPI) korunur.
 */
class Vault {
  constructor(dir, safeStorage) {
    this.dir = dir;
    this.safe = safeStorage || null;
    this.key = null;
    fs.mkdirSync(dir, { recursive: true });
    this.metaFile = path.join(dir, 'meta.json');
    this.dataFile = path.join(dir, 'accounts.enc');
    this.keyFile = path.join(dir, 'device.key');
  }

  meta() {
    try { return JSON.parse(fs.readFileSync(this.metaFile, 'utf8')); } catch { return null; }
  }
  isSetup() { return !!this.meta() && fs.existsSync(this.dataFile); }
  passwordless() { const m = this.meta(); return !!m && m.mode === 'device'; }
  unlocked() { return this.key !== null; }
  lock() { this.key = null; }
  deviceKeyAvailable() { return !!(this.safe && this.safe.isEncryptionAvailable()); }

  static derive(password, salt) {
    return new Promise((resolve, reject) => {
      crypto.scrypt(password, salt, 32, { N: 1 << 15, r: 8, p: 1, maxmem: 128 * 1024 * 1024 }, (e, k) => (e ? reject(e) : resolve(k)));
    });
  }

  encrypt(key, text) {
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', key, iv);
    const body = Buffer.concat([c.update(text, 'utf8'), c.final()]);
    return Buffer.concat([iv, c.getAuthTag(), body]);
  }
  decrypt(key, buf) {
    const d = crypto.createDecipheriv('aes-256-gcm', key, buf.subarray(0, 12));
    d.setAuthTag(buf.subarray(12, 28));
    return Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString('utf8');
  }

  writeAtomic(file, data) {
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, data);
    fs.renameSync(tmp, file);
  }

  /** Yeni kasa. password verilmezse cihaz anahtarı kullanılır. */
  async create(password) {
    if (password) {
      if (password.length < 8) throw new Error('Ana parola en az 8 karakter olmalı');
      const salt = crypto.randomBytes(16);
      this.key = await Vault.derive(password, salt);
      this.save([]);
      this.writeAtomic(this.metaFile, JSON.stringify({ mode: 'password', salt: salt.toString('base64') }));
    } else {
      if (!this.deviceKeyAvailable()) throw new Error('Bu bilgisayarda güvenli anahtar deposu yok; ana parola belirle');
      this.key = crypto.randomBytes(32);
      this.writeAtomic(this.keyFile, this.safe.encryptString(this.key.toString('base64')));
      this.save([]);
      this.writeAtomic(this.metaFile, JSON.stringify({ mode: 'device' }));
    }
  }

  async unlock(password) {
    const m = this.meta();
    if (!m) throw new Error('Kasa kurulmamış');
    let key;
    if (m.mode === 'device') {
      if (!this.deviceKeyAvailable()) throw new Error('Güvenli anahtar deposu kullanılamıyor');
      key = Buffer.from(this.safe.decryptString(fs.readFileSync(this.keyFile)), 'base64');
    } else {
      key = await Vault.derive(password || '', Buffer.from(m.salt, 'base64'));
    }
    try { this.decrypt(key, fs.readFileSync(this.dataFile)); }
    catch { throw new Error(m.mode === 'device' ? 'Kasa açılamadı' : 'Ana parola yanlış'); }
    this.key = key;
  }

  accounts() {
    if (!this.key) throw new Error('Kasa kilitli');
    return JSON.parse(this.decrypt(this.key, fs.readFileSync(this.dataFile)));
  }
  save(list) {
    if (!this.key) throw new Error('Kasa kilitli');
    this.writeAtomic(this.dataFile, this.encrypt(this.key, JSON.stringify(list)));
  }

  /** Ana parolayı belirler / değiştirir (kasa açık olmalı). */
  async setPassword(password) {
    if (!this.key) throw new Error('Kasa kilitli');
    if (!password || password.length < 8) throw new Error('Ana parola en az 8 karakter olmalı');
    const list = this.accounts();
    const salt = crypto.randomBytes(16);
    const key = await Vault.derive(password, salt);
    this.key = key;
    this.save(list);
    this.writeAtomic(this.metaFile, JSON.stringify({ mode: 'password', salt: salt.toString('base64') }));
    try { fs.unlinkSync(this.keyFile); } catch { /* yoksa sorun değil */ }
  }

  /** Ana parolayı kapatır: mevcut parola doğrulanır, cihaz anahtarına geçilir. */
  async disablePassword(current) {
    if (!this.deviceKeyAvailable()) throw new Error('Bu bilgisayarda güvenli anahtar deposu yok');
    const m = this.meta();
    if (m && m.mode === 'password') {
      const probe = await Vault.derive(current || '', Buffer.from(m.salt, 'base64'));
      try { this.decrypt(probe, fs.readFileSync(this.dataFile)); } catch { throw new Error('Ana parola yanlış'); }
    }
    const list = this.accounts();
    const key = crypto.randomBytes(32);
    this.writeAtomic(this.keyFile, this.safe.encryptString(key.toString('base64')));
    this.key = key;
    this.save(list);
    this.writeAtomic(this.metaFile, JSON.stringify({ mode: 'device' }));
  }
}

module.exports = { Vault };
