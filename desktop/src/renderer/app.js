'use strict';
(() => {
  const api = window.api;
  const root = document.getElementById('root');
  const LOGO = '../../assets/logo.png';

  // ---- yardımcılar ----
  const h = (tag, props, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (k === 'class') e.className = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
    return e;
  };
  const call = async (p) => { const r = await p; if (!r.ok) throw new Error(r.error); return r.data; };
  const toast = (t) => { const e = h('div', { class: 'toast' }, t); document.body.append(e); setTimeout(() => e.remove(), 2600); };
  const size = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
  const fmtDate = (iso) => {
    const d = new Date(iso); const n = new Date();
    if (d.toDateString() === n.toDateString()) return d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
    return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: d.getFullYear() === n.getFullYear() ? undefined : 'numeric' });
  };
  const FOLDER_NAMES = { '\\Inbox': 'Gelen kutusu', '\\Sent': 'Gönderilenler', '\\Drafts': 'Taslaklar', '\\Trash': 'Çöp kutusu', '\\Junk': 'Önemsiz', '\\Archive': 'Arşiv' };

  const S = { st: null, accounts: [], acc: null, folders: [], folder: 'INBOX', msgs: [], more: false, page: 0, q: '', sel: null, settings: { notify: true, theme: 'dark' } };

  function theme() { document.body.classList.toggle('light', S.settings.theme === 'light'); }

  // ---- açılış ----
  async function boot() {
    S.st = await call(api.state());
    S.settings = await call(api.settings());
    theme();
    if (!S.st.setup) return viewSetup();
    if (!S.st.unlocked) return viewUnlock();
    return enter();
  }

  function shell(card) { root.replaceChildren(h('div', { class: 'center' }, card)); }

  function viewSetup() {
    const pw = h('input', { type: 'password', placeholder: 'Ana parola (en az 8 karakter)' });
    const pw2 = h('input', { type: 'password', placeholder: 'Ana parola tekrar' });
    const err = h('div', { class: 'err' });
    const go = async (password) => {
      err.textContent = '';
      try { await call(api.setup(password)); S.st = await call(api.state()); await enter(); }
      catch (e) { err.textContent = e.message; }
    };
    const withPw = async () => {
      if (pw.value !== pw2.value) { err.textContent = 'Parolalar aynı değil'; return; }
      await go(pw.value);
    };
    shell(h('div', { class: 'card' },
      h('img', { class: 'logo', src: LOGO }),
      h('h1', {}, 'Stark Mail'),
      h('p', { class: 'sub' }, S.st.portable ? 'USB sürümü: hesapların bu USB\'de ana parolayla şifreli saklanır.' : 'E-postalarını güvenle yönet.'),
      h('label', {}, 'Ana parola'), pw, pw2, err,
      h('div', { class: 'stack' },
        h('button', { class: 'btn pri', onclick: withPw }, 'Ana parola ile başla'),
        !S.st.portable && S.st.deviceKey ? h('button', { class: 'btn', onclick: () => go(null) }, 'Parolasız kullan (bu bilgisayara bağlı)') : null,
        !S.st.portable ? h('p', { class: 'mut', style: 'font-size:12px;text-align:center;margin:0' }, 'Ana parolayı sonra Ayarlar\'dan açıp kapatabilirsin.') : null)));
    pw.focus();
  }

  function viewUnlock() {
    const pw = h('input', { type: 'password', placeholder: 'Ana parola' });
    const err = h('div', { class: 'err' });
    const go = async () => {
      err.textContent = '';
      try { await call(api.unlock(pw.value)); S.st = await call(api.state()); await enter(); }
      catch (e) { err.textContent = e.message; }
    };
    pw.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    shell(h('div', { class: 'card' },
      h('img', { class: 'logo', src: LOGO }), h('h1', {}, 'Stark Mail'),
      h('p', { class: 'sub' }, 'Kilidi aç'), pw, err,
      h('div', { class: 'stack' }, h('button', { class: 'btn pri', onclick: go }, 'Aç'))));
    pw.focus();
  }

  async function enter() {
    S.accounts = await call(api.accounts());
    if (!S.accounts.length) return viewAddAccount(true);
    S.acc = S.accounts[0].id;
    S.folder = 'INBOX'; S.sel = null;
    viewApp();
    await loadFolders();
    await loadList(true);
  }

  // ---- hesap ekleme ----
  async function viewAddAccount(first) {
    const presets = await call(api.presets());
    let cur = presets[0];
    const name = h('input', { placeholder: 'Adın (gönderen adı)' });
    const email = h('input', { placeholder: 'adin@starkforge.site', type: 'text' });
    const pass = h('input', { type: 'password', placeholder: 'E-posta parolası' });
    const imapHost = h('input', { placeholder: 'IMAP sunucusu' }); const imapPort = h('input', { value: '993' });
    const smtpHost = h('input', { placeholder: 'SMTP sunucusu' }); const smtpPort = h('input', { value: '465' });
    const manual = h('div', { class: 'hidden' },
      h('label', {}, 'IMAP sunucusu / port'), h('div', { class: 'grid2' }, imapHost, imapPort),
      h('label', {}, 'SMTP sunucusu / port'), h('div', { class: 'grid2' }, smtpHost, smtpPort));
    const hint = h('p', { class: 'mut', style: 'font-size:12px' }, cur.hint);
    const err = h('div', { class: 'err' });
    const chips = h('div', { class: 'chips' });
    const draw = () => {
      chips.replaceChildren(...presets.map((p) => h('div', { class: 'chip' + (p === cur ? ' on' : ''), onclick: () => {
        cur = p; hint.textContent = p.hint; manual.classList.toggle('hidden', p.id !== 'other');
        email.placeholder = p.id === 'starkforge' ? 'adin@starkforge.site' : 'E-posta adresi'; draw();
      } }, p.name)));
    };
    draw();
    const add = h('button', { class: 'btn pri', onclick: async () => {
      err.textContent = ''; add.disabled = true; add.textContent = 'Bağlanılıyor…';
      try {
        const a = await call(api.addAccount({ preset: cur.id, name: name.value, email: email.value, password: pass.value, imapHost: imapHost.value, imapPort: imapPort.value, smtpHost: smtpHost.value, smtpPort: smtpPort.value }));
        S.accounts = await call(api.accounts()); S.acc = a.id; closeModal();
        viewApp(); await loadFolders(); await loadList(true);
      } catch (e) { err.textContent = e.message; add.disabled = false; add.textContent = 'Hesabı ekle'; }
    } }, 'Hesabı ekle');
    const card = h('div', { class: 'card' },
      h('h1', {}, 'Hesap ekle'), h('p', { class: 'sub' }, 'Sağlayıcını seç'), chips, hint,
      h('label', {}, 'Ad'), name, h('label', {}, 'E-posta'), email, h('label', {}, 'Parola'), pass, manual, err,
      h('div', { class: 'actions' }, first ? null : h('button', { class: 'btn', onclick: closeModal }, 'Vazgeç'), add));
    if (first) shell(card); else openModal(card);
  }

  // ---- ana görünüm ----
  function viewApp() {
    root.replaceChildren(h('div', { class: 'app', id: 'app' },
      h('div', { class: 'side', id: 'side' }),
      h('div', { class: 'listcol' },
        h('div', { class: 'search' }, h('input', { id: 'q', placeholder: 'Ara…', onkeydown: (e) => { if (e.key === 'Enter') { S.q = e.target.value.trim(); loadList(true); } } })),
        h('div', { class: 'msgs', id: 'msgs' })),
      h('div', { class: 'reader', id: 'reader' }, h('div', { class: 'empty' }, 'Bir e-posta seç'))));
    drawSide();
  }

  function drawSide() {
    const side = document.getElementById('side');
    const sel = h('select', { onchange: async (e) => { S.acc = e.target.value; S.folder = 'INBOX'; S.q = ''; S.sel = null; drawSide(); await loadFolders(); await loadList(true); } },
      S.accounts.map((a) => h('option', { value: a.id, selected: a.id === S.acc }, a.email)));
    side.replaceChildren(
      h('div', { class: 'brand' }, h('img', { src: LOGO }), 'STARK MAIL'),
      sel,
      h('button', { class: 'btn pri', style: 'margin-top:10px', onclick: () => compose() }, 'Yeni e-posta'),
      h('div', { class: 'folders', id: 'folders' }),
      h('div', { class: 'row' },
        h('button', { class: 'btn sm', onclick: viewSettings }, 'Ayarlar'),
        h('button', { class: 'btn sm', onclick: async () => { await call(api.lock()); S.st = await call(api.state()); viewUnlock(); } }, 'Kilitle')));
    drawFolders();
  }

  function drawFolders() {
    const box = document.getElementById('folders'); if (!box) return;
    box.replaceChildren(...S.folders.map((f) => h('div', { class: 'folder' + (f.path === S.folder ? ' on' : ''), onclick: () => { S.folder = f.path; S.q = ''; S.sel = null; const q = document.getElementById('q'); if (q) q.value = ''; drawFolders(); loadList(true); } },
      h('span', {}, FOLDER_NAMES[f.role] || f.name), f.unseen ? h('span', { class: 'badge' }, f.unseen) : null)));
  }

  async function loadFolders() {
    try { S.folders = await call(api.folders(S.acc)); } catch (e) { S.folders = [{ path: 'INBOX', name: 'INBOX', role: '\\Inbox', unseen: 0 }]; toast(e.message); }
    drawFolders();
  }

  async function loadList(reset) {
    const box = document.getElementById('msgs'); if (!box) return;
    if (reset) { S.page = 0; S.msgs = []; box.replaceChildren(h('div', { class: 'empty' }, 'Yükleniyor…')); }
    const acc = S.acc, folder = S.folder;
    try {
      const r = await call(api.list(acc, folder, S.page, S.q));
      if (acc !== S.acc || folder !== S.folder) return;
      S.msgs = reset ? r.messages : S.msgs.concat(r.messages);
      S.more = r.more;
    } catch (e) { box.replaceChildren(h('div', { class: 'empty' }, e.message)); return; }
    drawList();
  }

  function drawList() {
    const box = document.getElementById('msgs'); if (!box) return;
    if (!S.msgs.length) { box.replaceChildren(h('div', { class: 'empty' }, S.q ? 'Sonuç yok' : 'Bu klasör boş')); return; }
    box.replaceChildren(...S.msgs.map((m) => h('div', { class: 'msg' + (m.seen ? '' : ' unread') + (S.sel && S.sel.uid === m.uid ? ' on' : ''), onclick: () => openMsg(m) },
      h('div', { class: 'top' }, h('span', { class: 'from' }, m.from), h('span', { class: 'date' }, (m.attachment ? '📎 ' : '') + fmtDate(m.date))),
      h('div', { class: 'subj' }, m.starred ? h('span', { class: 'star' }, '★ ') : null, m.subject))),
      ...(S.more ? [h('div', { class: 'empty' }, h('button', { class: 'btn', onclick: async () => { S.page++; await loadList(false); } }, 'Daha fazla'))] : []));
  }

  // ---- okuma ----
  async function openMsg(m) {
    S.sel = m; drawList();
    const rd = document.getElementById('reader');
    rd.replaceChildren(h('div', { class: 'empty' }, 'Yükleniyor…'));
    let d;
    try { d = await call(api.read(S.acc, S.folder, m.uid)); } catch (e) { rd.replaceChildren(h('div', { class: 'empty' }, e.message)); return; }
    if (!S.sel || S.sel.uid !== m.uid) return;
    if (!m.seen) { m.seen = true; drawList(); loadFolders(); }
    const tools = h('div', { class: 'rtools' },
      h('button', { class: 'btn sm', onclick: () => compose({ reply: d, to: (d.replyTo[0] || d.from[0] || ''), subject: /^re:/i.test(d.subject) ? d.subject : 'Re: ' + d.subject }) }, 'Yanıtla'),
      h('button', { class: 'btn sm', onclick: () => compose({ reply: d, all: true, to: (d.replyTo[0] || d.from[0] || ''), subject: /^re:/i.test(d.subject) ? d.subject : 'Re: ' + d.subject }) }, 'Tümünü yanıtla'),
      h('button', { class: 'btn sm', onclick: () => compose({ fwd: d, subject: /^(fwd?|ilt):/i.test(d.subject) ? d.subject : 'Fwd: ' + d.subject }) }, 'İlet'),
      h('button', { class: 'btn sm', onclick: async () => { try { await call(api.flag(S.acc, S.folder, m.uid, '\\Flagged', !m.starred)); m.starred = !m.starred; drawList(); toast(m.starred ? 'Yıldızlandı' : 'Yıldız kaldırıldı'); } catch (e) { toast(e.message); } } }, 'Yıldız'),
      h('button', { class: 'btn sm', onclick: async () => { try { await call(api.flag(S.acc, S.folder, m.uid, '\\Seen', false)); m.seen = false; drawList(); loadFolders(); toast('Okunmadı yapıldı'); } catch (e) { toast(e.message); } } }, 'Okunmadı yap'),
      h('button', { class: 'btn sm danger', onclick: async () => {
        try { await call(api.remove(S.acc, S.folder, m.uid)); S.msgs = S.msgs.filter((x) => x.uid !== m.uid); S.sel = null; drawList(); rd.replaceChildren(h('div', { class: 'empty' }, 'Silindi')); loadFolders(); } catch (e) { toast(e.message); }
      } }, 'Sil'));
    const atts = d.attachments.length ? h('div', { class: 'atts' }, d.attachments.map((a) => h('span', { class: 'file' }, a.name + ' · ' + size(a.size), h('button', { class: 'btn sm', onclick: async () => { try { const r = await call(api.saveAttachment(S.acc, S.folder, m.uid, a.index)); if (r.saved) toast('Kaydedildi'); } catch (e) { toast(e.message); } } }, 'Kaydet')))) : null;
    const body = h('div', { class: 'rbody' });
    if (d.html) {
      const f = h('iframe', { sandbox: 'allow-same-origin' });
      // Betikler kapalı (sandbox), resimler açık; bağlantılar dışarıda varsayılan tarayıcıda açılır.
      f.srcdoc = '<base target="_blank"><style>body{font-family:Segoe UI,sans-serif;color:#111;margin:16px;word-wrap:break-word}img{max-width:100%;height:auto}</style>' + d.html;
      f.addEventListener('load', () => {
        try { f.contentDocument.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('a[href]'); if (a) { e.preventDefault(); api.openExternal(a.href); } }); } catch { /* erişilemedi */ }
      });
      body.append(f);
    } else body.append(h('pre', {}, d.text || '(içerik yok)'));
    rd.replaceChildren(
      h('div', { class: 'rhead' }, h('h2', {}, d.subject),
        h('div', { class: 'mut' }, d.fromText + ' · ' + (d.date ? new Date(d.date).toLocaleString('tr-TR') : '')),
        d.to.length ? h('div', { class: 'mut', style: 'font-size:12px' }, 'Kime: ' + d.to.join(', ')) : null, tools, atts), body);
  }

  // ---- yazma ----
  function compose(opt = {}) {
    const acc = S.accounts.find((a) => a.id === S.acc);
    const files = [];
    const to = h('input', { value: opt.to || '', placeholder: 'alici@ornek.com (virgülle ayır)' });
    const cc = h('input', { value: opt.all ? [...(opt.reply.to || []), ...(opt.reply.cc || [])].filter((x) => x && x.toLowerCase() !== acc.email.toLowerCase() && x !== opt.to).join(', ') : '' });
    const subject = h('input', { value: opt.subject || '' });
    let quote = '';
    const src = opt.reply || opt.fwd;
    if (src) {
      const text = (src.text || '').split('\n').map((l) => (opt.fwd ? l : '> ' + l)).join('\n');
      quote = '\n\n' + (opt.fwd ? '---------- İletilen ileti ----------\nKimden: ' + src.fromText + '\nKonu: ' + src.subject + '\n\n' : (src.date ? new Date(src.date).toLocaleString('tr-TR') : '') + ' tarihinde ' + src.fromText + ' yazdı:\n') + text;
    }
    const text = h('textarea', { rows: 12 }); text.value = quote;
    const fl = h('div', { class: 'atts' });
    const drawFiles = () => fl.replaceChildren(...files.map((f, i) => h('span', { class: 'file' }, f.name + ' · ' + size(f.size), h('button', { class: 'btn sm', onclick: () => { files.splice(i, 1); drawFiles(); } }, '✕'))));
    const err = h('div', { class: 'err' });
    const list = (v) => v.split(/[,;]/).map((x) => x.trim()).filter(Boolean);
    const draft = () => ({
      to: list(to.value), cc: list(cc.value), subject: subject.value, text: text.value, files: files.map((f) => f.path),
      inReplyTo: opt.reply ? opt.reply.messageId : undefined,
      references: opt.reply ? [...(opt.reply.references || []), opt.reply.messageId].filter(Boolean) : undefined
    });
    const sendBtn = h('button', { class: 'btn pri', onclick: async () => {
      err.textContent = '';
      if (!list(to.value).length) { err.textContent = 'Alıcı yaz'; return; }
      sendBtn.disabled = true; sendBtn.textContent = 'Gönderiliyor…';
      try { await call(api.send(S.acc, draft())); closeModal(); toast('Gönderildi'); setTimeout(() => { loadFolders(); if (/sent|gönder/i.test(S.folder)) loadList(true); }, 2500); }
      catch (e) { err.textContent = e.message; sendBtn.disabled = false; sendBtn.textContent = 'Gönder'; }
    } }, 'Gönder');
    openModal(h('div', { class: 'card wide' }, h('h1', { style: 'text-align:left' }, 'Yeni e-posta'),
      h('p', { class: 'mut', style: 'margin:0' }, 'Gönderen: ' + acc.email),
      h('label', {}, 'Kime'), to, h('label', {}, 'Bilgi (Cc)'), cc, h('label', {}, 'Konu'), subject, h('label', {}, 'İleti'), text, fl, err,
      h('div', { class: 'actions' },
        h('button', { class: 'btn', onclick: async () => { const r = await call(api.pickFiles()); files.push(...r); drawFiles(); } }, 'Dosya ekle'),
        h('button', { class: 'btn', onclick: async () => { try { await call(api.saveDraft(S.acc, draft())); toast('Taslak kaydedildi'); } catch (e) { err.textContent = e.message; } } }, 'Taslak'),
        h('button', { class: 'btn', onclick: closeModal }, 'Vazgeç'), sendBtn)));
    (opt.to ? text : to).focus();
  }

  // ---- ayarlar ----
  function viewSettings() {
    const err = h('div', { class: 'err' });
    const notify = h('input', { type: 'checkbox', checked: S.settings.notify, style: 'width:auto', onchange: async () => { S.settings = await call(api.setSettings({ ...S.settings, notify: notify.checked })); } });
    const th = h('select', { onchange: async () => { S.settings = await call(api.setSettings({ ...S.settings, theme: th.value })); theme(); } },
      h('option', { value: 'dark', selected: S.settings.theme !== 'light' }, 'Koyu'), h('option', { value: 'light', selected: S.settings.theme === 'light' }, 'Açık'));
    const pwRow = h('div', {});
    const drawPw = () => {
      const pass = S.st.passwordless;
      pwRow.replaceChildren(h('div', { class: 'sw' }, h('div', {}, h('div', {}, 'Ana parola'), h('div', { class: 'mut', style: 'font-size:12px' }, pass ? 'Kapalı: bu bilgisayarda parolasız açılır' : S.st.portable ? 'USB sürümünde zorunlu' : 'Açık: her açılışta sorulur')),
        h('div', { style: 'display:flex;gap:6px' },
          h('button', { class: 'btn sm', onclick: () => askPassword(pass ? 'Ana parola belirle' : 'Yeni ana parola', async (v) => { await call(api.setPassword(v)); S.st = await call(api.state()); drawPw(); toast('Ana parola ayarlandı'); }) }, pass ? 'Aç' : 'Değiştir'),
          !pass && !S.st.portable && S.st.deviceKey ? h('button', { class: 'btn sm', onclick: () => askPassword('Mevcut ana parola', async (v) => { await call(api.disablePassword(v)); S.st = await call(api.state()); drawPw(); toast('Ana parola kapatıldı'); }) }, 'Kapat') : null)));
    };
    drawPw();
    const accList = h('div', {}, S.accounts.map((a) => h('div', { class: 'sw' }, h('span', {}, a.email),
      h('button', { class: 'btn sm danger', onclick: async () => {
        if (!confirm(a.email + ' hesabı bu programdan kaldırılsın mı? (Sunucudaki e-postalar silinmez)')) return;
        await call(api.removeAccount(a.id)); S.accounts = await call(api.accounts()); closeModal();
        if (!S.accounts.length) return viewAddAccount(true);
        S.acc = S.accounts[0].id; drawSide(); await loadFolders(); await loadList(true);
      } }, 'Kaldır'))));
    openModal(h('div', { class: 'card wide' }, h('h1', { style: 'text-align:left' }, 'Ayarlar'),
      h('div', { class: 'sw' }, h('span', {}, 'Yeni e-posta bildirimi'), notify),
      h('div', { class: 'sw' }, h('span', {}, 'Tema'), h('div', { style: 'width:140px' }, th)),
      pwRow, h('label', {}, 'Hesaplar'), accList,
      h('div', { class: 'actions', style: 'justify-content:flex-start' }, h('button', { class: 'btn', onclick: () => { closeModal(); viewAddAccount(false); } }, 'Hesap ekle'),
        !S.st.portable ? h('button', { class: 'btn', onclick: () => { closeModal(); viewUsb(); } }, 'USB\'ye kur…') : null),
      err, h('p', { class: 'mut', style: 'font-size:12px' }, 'Stark Mail · sürüm ' + S.st.version + (S.st.portable ? ' · USB (taşınabilir)' : '')),
      h('div', { class: 'actions' }, h('button', { class: 'btn pri', onclick: closeModal }, 'Kapat'))));
  }

  function askPassword(title, fn) {
    const pw = h('input', { type: 'password', placeholder: 'Parola' }); const err = h('div', { class: 'err' });
    const go = async () => { try { await fn(pw.value); closeModal2(); } catch (e) { err.textContent = e.message; } };
    pw.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    openModal2(h('div', { class: 'card' }, h('h1', {}, title), pw, err, h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: closeModal2 }, 'Vazgeç'), h('button', { class: 'btn pri', onclick: go }, 'Tamam'))));
    pw.focus();
  }

  // ---- USB kurulum sihirbazı ----
  async function viewUsb() {
    const st = { step: 0, dest: null, drives: [] };
    let off = null;
    const body = h('div', {});
    const wrap = h('div', { class: 'card wide' }, body);
    const steps = (n) => h('div', { class: 'steps' }, [0, 1, 2, 3].map((i) => h('i', { class: i <= n ? 'on' : '' })));
    const close = () => { if (off) off(); closeModal(); };
    const intro = () => {
      body.replaceChildren(steps(0), h('h1', {}, 'USB kurulum sihirbazı'),
        h('p', { class: 'sub' }, 'Stark Mail\'i USB belleğe kur, istediğin bilgisayarda kurulum yapmadan aç.'),
        h('div', { class: 'sw' }, h('span', {}, 'Programın kendisi USB\'ye kopyalanır')),
        h('div', { class: 'sw' }, h('span', {}, 'Hesap ve parola bilgilerin kopyalanmaz; USB\'de ilk açılışta yeni ana parola belirlersin')),
        h('div', { class: 'sw' }, h('span', {}, 'USB\'de ana parola zorunludur (kaybolursa verilerin korunur)')),
        h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: close }, 'Vazgeç'), h('button', { class: 'btn pri', onclick: pick }, 'Devam')));
    };
    const pick = async () => {
      let drives = []; let err = '';
      try { drives = await call(api.usbDrives()); } catch (e) { err = e.message; }
      st.drives = drives;
      const list = h('div', {});
      const draw = () => list.replaceChildren(...st.drives.map((d) => h('div', { class: 'drive' + (st.dest && st.dest.path === d.path ? ' on' : ''), onclick: () => { st.dest = d; draw(); next.disabled = false; } },
        h('span', {}, d.label + ' (' + d.path + ')'), h('span', { class: 'mut' }, size(d.free) + ' boş'))));
      draw();
      const next = h('button', { class: 'btn pri', disabled: !st.dest, onclick: confirmStep }, 'Devam');
      body.replaceChildren(steps(1), h('h1', {}, 'Hedefi seç'),
        st.drives.length ? h('p', { class: 'sub' }, 'Takılı USB bellekler:') : h('p', { class: 'sub' }, 'USB bellek bulunamadı. Takıp yenileyebilir ya da klasör seçebilirsin.'),
        list, h('div', { class: 'err' }, err),
        h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: intro }, 'Geri'), h('button', { class: 'btn', onclick: pick }, 'Yenile'),
          h('button', { class: 'btn', onclick: async () => { const r = await call(api.usbPickFolder()); if (r) { st.dest = r; st.drives = [r]; draw(); next.disabled = false; } } }, 'Klasör seç…'), next));
    };
    const confirmStep = () => {
      body.replaceChildren(steps(2), h('h1', {}, 'Onay'),
        h('p', { class: 'sub' }, 'Stark Mail şuraya kurulacak:'), h('div', { class: 'drive on' }, h('span', {}, st.dest.path + 'StarkMail'.replace(/^/, st.dest.path.endsWith('\\') || st.dest.path.endsWith('/') ? '' : '\\')), h('span', { class: 'mut' }, size(st.dest.free) + ' boş')),
        h('div', { class: 'err', id: 'uerr' }),
        h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: pick }, 'Geri'), h('button', { class: 'btn pri', onclick: run }, 'Kurulumu başlat')));
    };
    const run = async () => {
      const fill = h('i'); const label = h('div', { class: 'mut', style: 'font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis' }, 'Hazırlanıyor…');
      body.replaceChildren(steps(3), h('h1', {}, 'Kopyalanıyor…'), h('div', { class: 'bar' }, fill), label);
      off = api.on('usbProgress', (p) => { fill.style.width = (p.total ? Math.round((p.done / p.total) * 100) : 0) + '%'; label.textContent = p.file || 'Bitiyor…'; });
      try {
        const r = await call(api.usbInstall(st.dest.path));
        if (off) off(); off = null;
        body.replaceChildren(steps(3), h('h1', {}, 'Kurulum tamamlandı ✓'),
          h('p', { class: 'sub' }, 'USB\'deki StarkMail klasöründen "Stark Mail.exe" dosyasını çalıştır. İlk açılışta bu USB için bir ana parola belirleyeceksin.'),
          h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: () => api.showItem(r.exe) }, 'Klasörü göster'), h('button', { class: 'btn pri', onclick: close }, 'Bitti')));
      } catch (e) {
        if (off) off(); off = null;
        body.replaceChildren(steps(2), h('h1', {}, 'Kurulum başarısız'), h('div', { class: 'err' }, e.message),
          h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: close }, 'Kapat'), h('button', { class: 'btn pri', onclick: confirmStep }, 'Tekrar dene')));
      }
    };
    openModal(wrap);
    intro();
  }

  // ---- modal ----
  function openModal(c) { closeModal(); document.body.append(h('div', { class: 'modal', id: 'modal' }, c)); }
  function closeModal() { const m = document.getElementById('modal'); if (m) m.remove(); }
  function openModal2(c) { closeModal2(); document.body.append(h('div', { class: 'modal', id: 'modal2', style: 'z-index:15' }, c)); }
  function closeModal2() { const m = document.getElementById('modal2'); if (m) m.remove(); }

  // ---- olaylar ----
  api.on('arrived', async (m) => {
    if (m.accountId !== S.acc) return;
    loadFolders();
    if (S.folder === 'INBOX' && !S.q) loadList(true);
  });
  api.on('changed', (d) => { if (d.accountId === S.acc) { loadFolders(); if (S.folder === 'INBOX' && !S.q && !document.getElementById('modal')) loadList(true); } });
  api.on('open', (m) => { if (m.accountId && S.accounts.some((a) => a.id === m.accountId)) { S.acc = m.accountId; S.folder = 'INBOX'; drawSide(); loadFolders(); loadList(true); } });

  boot().catch((e) => { root.textContent = 'Başlatılamadı: ' + e.message; });
})();
