'use strict';
// Electron'da normal 'fs' app.asar dosyasını klasör gibi görür ve içindeki sanal dosyaları kopyalatır
// (USB'de gerçek app.asar oluşmaz -> "app.asar yok" hatası). Gerçek dosya için 'original-fs' kullanılır.
let fs;
try { fs = require('original-fs'); } catch { fs = require('fs'); }
const path = require('path');
const { execFile } = require('child_process');

/** Takılı USB bellekleri (çıkarılabilir sürücüler) listeler. */
function drives() {
  return new Promise((resolve) => {
    if (process.platform === 'win32') {
      const ps = 'Get-CimInstance Win32_LogicalDisk | Where-Object { $_.DriveType -eq 2 } | ' +
        'Select-Object DeviceID,VolumeName,Size,FreeSpace | ConvertTo-Json -Compress';
      execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { timeout: 15000, windowsHide: true }, (err, out) => {
        if (err || !out.trim()) return resolve([]);
        try {
          const j = JSON.parse(out);
          const arr = Array.isArray(j) ? j : [j];
          resolve(arr.map((d) => ({
            path: d.DeviceID + '\\', label: d.VolumeName || 'Adsız', size: Number(d.Size) || 0, free: Number(d.FreeSpace) || 0
          })));
        } catch { resolve([]); }
      });
      return;
    }
    // Windows dışında (geliştirme/test): bağlı ortamlar
    const roots = process.platform === 'darwin' ? ['/Volumes'] : ['/media', '/run/media', '/mnt'];
    const found = [];
    for (const r of roots) {
      let names = [];
      try { names = fs.readdirSync(r); } catch { continue; }
      for (const n of names) {
        const p = path.join(r, n);
        try {
          if (!fs.statSync(p).isDirectory()) continue;
          const s = fs.statfsSync(p);
          found.push({ path: p, label: n, size: s.blocks * s.bsize, free: s.bavail * s.bsize });
        } catch { /* atla */ }
      }
    }
    resolve(found);
  });
}

function walk(dir, skip, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (skip(p, e)) continue;
    if (e.isDirectory()) walk(p, skip, out);
    else if (e.isFile()) out.push({ path: p, size: fs.statSync(p).size });
  }
  return out;
}

function inside(child, parent) {
  const r = path.relative(path.resolve(parent), path.resolve(child));
  return r === '' || (!r.startsWith('..') && !path.isAbsolute(r));
}

function copyFile(src, dst, onBytes) {
  return new Promise((resolve, reject) => {
    const rs = fs.createReadStream(src);
    const ws = fs.createWriteStream(dst);
    rs.on('data', (c) => onBytes(c.length));
    rs.on('error', reject);
    ws.on('error', reject);
    ws.on('finish', resolve);
    rs.pipe(ws);
  });
}

const README = [
  'Stark Mail - Taşınabilir',
  '',
  'Başlatmak için "Stark Mail.exe" dosyasına çift tıkla.',
  'Verilerin bu klasördeki "data" klasöründe saklanır ve bilgisayara iz bırakmaz.',
  'İlk açılışta bir ana parola belirlersin; hesap bilgilerin bu parolayla şifrelenir.',
  'USB belleği çıkarmadan önce uygulamayı kapat.',
  ''
].join('\r\n');

/**
 * Programı USB belleğe taşınabilir olarak kurar.
 * Hesap bilgileri KOPYALANMAZ; USB'deki kopya kendi boş kasasıyla açılır.
 * @param {string} srcDir  kurulu program klasörü
 * @param {string} destRoot sürücü kökü ya da seçilen klasör
 * @param {(p:{done:number,total:number,file:string})=>void} onProgress
 */
async function install(srcDir, destRoot, onProgress) {
  const exeName = process.platform === 'win32' ? 'Stark Mail.exe' : null;
  if (!fs.existsSync(srcDir)) throw new Error('Program klasörü bulunamadı');
  const target = path.join(destRoot, 'StarkMail');
  if (inside(target, srcDir) || inside(srcDir, target)) throw new Error('Hedef, programın kendi klasörü olamaz');
  if (!fs.existsSync(destRoot)) throw new Error('Hedef sürücü bulunamadı');

  const skip = (p) => (['data', 'portable.flag'].includes(path.basename(p)) && path.dirname(p) === srcDir) || path.basename(p) === 'usb-setup.flag';
  const files = walk(srcDir, skip);
  const total = files.reduce((s, f) => s + f.size, 0);
  try {
    const st = fs.statfsSync(destRoot);
    const free = st.bavail * st.bsize;
    if (free < total + 20 * 1024 * 1024) {
      throw new Error(`USB'de yeterli yer yok (gerekli ${Math.ceil(total / 1048576)} MB, boş ${Math.floor(free / 1048576)} MB)`);
    }
  } catch (e) { if (/yeterli yer/.test(e.message)) throw e; }

  fs.mkdirSync(target, { recursive: true });
  // Eski/bozuk kurulumdan kalan program dosyalarını (ör. app.asar yerine oluşmuş klasör) temizle.
  // Kullanıcı verisi olan "data" klasörüne dokunulmaz.
  try { fs.rmSync(path.join(target, 'resources'), { recursive: true, force: true }); } catch { /* yoksa sorun değil */ }
  let done = 0;
  let last = 0;
  for (const f of files) {
    const rel = path.relative(srcDir, f.path);
    const dst = path.join(target, rel);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    await copyFile(f.path, dst, (n) => {
      done += n;
      const now = Date.now();
      if (now - last > 120) { last = now; onProgress({ done, total, file: rel }); }
    });
  }
  // Doğrulama: her dosya hedefte aynı boyutta olmalı (özellikle resources/app.asar)
  for (const f of files) {
    const rel = path.relative(srcDir, f.path);
    let sz = -1;
    try { sz = fs.statSync(path.join(target, rel)).size; } catch { /* yok */ }
    if (sz !== f.size) throw new Error('Kopyalama doğrulanamadı: ' + rel + ' (USB dolu ya da bellek hatalı olabilir)');
  }
  fs.mkdirSync(path.join(target, 'data'), { recursive: true });
  fs.writeFileSync(path.join(target, 'portable.flag'), 'Stark Mail taşınabilir kurulum\n');
  fs.writeFileSync(path.join(target, 'OKU.txt'), README);
  onProgress({ done: total, total, file: '' });
  return { target, exe: exeName ? path.join(target, exeName) : target, bytes: total, files: files.length };
}

module.exports = { drives, install, walk, inside };
