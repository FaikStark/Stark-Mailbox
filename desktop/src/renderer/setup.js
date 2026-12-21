'use strict';
(() => {
  const card = document.getElementById('card');
  const h = (t, a = {}, ...k) => {
    const e = document.createElement(t);
    for (const [n, v] of Object.entries(a)) { if (n === 'onclick') e.onclick = v; else if (n === 'class') e.className = v; else if (v !== false && v != null) e.setAttribute(n, v); }
    for (const c of k.flat()) if (c != null) e.append(c);
    return e;
  };
  const mb = (n) => (n >= 1073741824 ? (n / 1073741824).toFixed(1) + ' GB' : Math.round(n / 1048576) + ' MB');
  const call = async (p) => { const r = await p; if (!r.ok) throw new Error(r.error); return r.data; };
  let dest = null;
  let drives = [];
  let busy = false;

  const head = (title, sub) => [h('img', { class: 'logo', src: '../../assets/logo.png' }), h('h1', {}, title), h('p', { class: 'sub' }, sub)];

  async function pick() {
    let err = '';
    try { drives = await call(window.api.usbDrives()); } catch (e) { err = e.message; }
    if (!dest || !drives.some((d) => d.path === dest.path)) dest = drives.length === 1 ? drives[0] : null;
    const list = h('div', {});
    const go = h('button', { class: 'btn pri', disabled: !dest, onclick: run }, 'USB\'ye kur');
    const draw = () => {
      list.replaceChildren(...drives.map((d) => h('div', { class: 'drive' + (dest && dest.path === d.path ? ' on' : ''), onclick: () => { dest = d; go.disabled = false; draw(); } },
        h('span', {}, d.label + ' (' + d.path + ')'), h('span', { class: 'mut' }, mb(d.free) + ' boş'))));
    };
    draw();
    card.replaceChildren(...head('Stark Mail USB Kurulum', 'USB belleği seç, tek tuşla kur. Hesapların kopyalanmaz.'),
      drives.length ? list : h('p', { class: 'sub' }, 'USB bellek bulunamadı. Tak ve "Yenile"ye bas.'),
      h('div', { class: 'err' }, err),
      h('div', { class: 'actions' },
        h('button', { class: 'btn', onclick: async () => { const r = await call(window.api.usbPickFolder()); if (r) { dest = r; drives = [r]; pick(); } } }, 'Klasör seç…'),
        h('button', { class: 'btn', onclick: pick }, 'Yenile'), go));
  }

  async function run() {
    if (busy || !dest) return;
    busy = true;
    const fill = h('i');
    const label = h('div', { class: 'mut', style: 'font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis' }, 'Hazırlanıyor…');
    card.replaceChildren(...head('Kopyalanıyor…', dest.path), h('div', { class: 'bar' }, fill), label);
    const off = window.api.on('usbProgress', (p) => { fill.style.width = (p.total ? Math.round((p.done / p.total) * 100) : 0) + '%'; label.textContent = p.file || 'Doğrulanıyor…'; });
    try {
      const r = await call(window.api.usbInstall(dest.path));
      off(); busy = false;
      card.replaceChildren(...head('Kurulum tamamlandı ✓', 'USB\'deki StarkMail klasöründen "Stark Mail.exe" dosyasını çalıştır. İlk açılışta bu USB için bir ana parola belirlersin.'),
        h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: () => window.api.showItem(r.exe) }, 'Klasörü göster'), h('button', { class: 'btn pri', onclick: () => window.close() }, 'Bitti')));
    } catch (e) {
      off(); busy = false;
      card.replaceChildren(...head('Kurulum başarısız', ''), h('div', { class: 'err' }, e.message),
        h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: () => window.close() }, 'Kapat'), h('button', { class: 'btn pri', onclick: pick }, 'Tekrar dene')));
    }
  }
  pick();
})();
