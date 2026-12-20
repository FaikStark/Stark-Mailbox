'use strict';
const { ImapFlow } = require('imapflow');
const nodemailer = require('nodemailer');
const MailComposer = require('nodemailer/lib/mail-composer');
const { simpleParser } = require('mailparser');
const path = require('path');

const PAGE = 50;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function imapConfig(a) {
  return {
    host: a.imapHost,
    port: Number(a.imapPort),
    secure: Number(a.imapPort) === 993,
    auth: { user: a.user, pass: a.password },
    logger: false,
    socketTimeout: 5 * 60 * 1000
  };
}

function hasAttachment(node) {
  if (!node) return false;
  if (node.disposition === 'attachment') return true;
  return (node.childNodes || []).some(hasAttachment);
}

function shape(accountId, folder, m) {
  const f = m.envelope && m.envelope.from && m.envelope.from[0];
  const address = (f && f.address) || '';
  return {
    accountId, folder, uid: m.uid,
    subject: (m.envelope && m.envelope.subject) || '(konu yok)',
    from: (f && (f.name || f.address)) || '?',
    fromAddress: address,
    date: m.envelope && m.envelope.date ? new Date(m.envelope.date).toISOString() : new Date(0).toISOString(),
    seen: m.flags ? m.flags.has('\\Seen') : false,
    starred: m.flags ? m.flags.has('\\Flagged') : false,
    attachment: hasAttachment(m.bodyStructure)
  };
}

const ROLES = ['\\Sent', '\\Drafts', '\\Trash', '\\Junk', '\\Archive'];

class Mail {
  constructor() {
    this.clients = new Map();
    this.watchers = new Map();
  }

  // ---- bağlantı yönetimi ----
  async client(a) {
    let c = this.clients.get(a.id);
    if (c && c.usable) return c;
    if (c) { try { c.close(); } catch { /* kapalı */ } }
    c = new ImapFlow(imapConfig(a));
    c.on('error', () => { this.clients.delete(a.id); });
    c.on('close', () => { if (this.clients.get(a.id) === c) this.clients.delete(a.id); });
    await c.connect();
    this.clients.set(a.id, c);
    return c;
  }

  /** Bağlantı kopmuşsa bir kez yeniden bağlanıp tekrar dener. */
  async with(a, fn) {
    try {
      return await fn(await this.client(a));
    } catch (e) {
      if (e && (e.authenticationFailed || e.responseStatus === 'NO' || e.responseStatus === 'BAD')) throw e;
      this.clients.delete(a.id);
      return await fn(await this.client(a));
    }
  }

  disconnect(id) {
    const c = this.clients.get(id);
    this.clients.delete(id);
    if (c) { try { c.close(); } catch { /* kapalı */ } }
    this.unwatch(id);
  }

  disconnectAll() {
    for (const id of [...this.clients.keys()]) this.disconnect(id);
    for (const id of [...this.watchers.keys()]) this.unwatch(id);
  }

  async test(a) {
    const c = new ImapFlow(imapConfig(a));
    c.on('error', () => {});
    await c.connect();
    await c.logout();
    const t = nodemailer.createTransport({ host: a.smtpHost, port: Number(a.smtpPort), secure: Number(a.smtpPort) === 465, auth: { user: a.user, pass: a.password } });
    await t.verify();
    t.close();
  }

  // ---- klasörler ----
  async folders(a) {
    return this.with(a, async (c) => {
      const list = await c.list();
      const out = [];
      for (const f of list) {
        if (f.flags && f.flags.has('\\Noselect')) continue;
        let unseen = 0;
        try { unseen = (await c.status(f.path, { unseen: true })).unseen || 0; } catch { /* atla */ }
        const role = f.path.toUpperCase() === 'INBOX' ? '\\Inbox' : (ROLES.find((r) => f.specialUse === r) || '');
        out.push({ path: f.path, name: f.name, role, unseen });
      }
      const rank = (x) => (x.role === '\\Inbox' ? 0 : x.role ? 1 : 2);
      out.sort((x, y) => rank(x) - rank(y) || ROLES.indexOf(x.role) - ROLES.indexOf(y.role) || x.name.localeCompare(y.name, 'tr'));
      return out;
    });
  }

  async roleFolder(a, role) {
    const f = (await this.folders(a)).find((x) => x.role === role);
    return f ? f.path : null;
  }

  // ---- liste ----
  async list(a, folder, page, query) {
    return this.with(a, async (c) => {
      const lock = await c.getMailboxLock(folder);
      try {
        const opts = { uid: true, flags: true, envelope: true, bodyStructure: true };
        const items = [];
        let more = false;
        if (query) {
          const found = (await c.search({ or: [{ subject: query }, { from: query }, { to: query }, { body: query }] }, { uid: true })) || [];
          found.sort((x, y) => x - y);
          const end = Math.max(0, found.length - page * PAGE);
          const start = Math.max(0, end - PAGE);
          more = start > 0;
          const slice = found.slice(start, end);
          if (slice.length) for await (const m of c.fetch(slice.join(','), opts, { uid: true })) items.push(shape(a.id, folder, m));
        } else {
          const total = c.mailbox.exists;
          const end = total - page * PAGE;
          const first = Math.max(1, end - PAGE + 1);
          more = first > 1;
          if (end >= 1) for await (const m of c.fetch(`${first}:${end}`, opts)) items.push(shape(a.id, folder, m));
        }
        items.sort((x, y) => (x.date < y.date ? 1 : x.date > y.date ? -1 : y.uid - x.uid));
        return { messages: items, more };
      } finally {
        lock.release();
      }
    });
  }

  // ---- okuma ----
  async parse(a, folder, uid) {
    return this.with(a, async (c) => {
      const lock = await c.getMailboxLock(folder);
      try {
        const msg = await c.fetchOne(String(uid), { source: true }, { uid: true });
        if (!msg || !msg.source) throw new Error('Mesaj bulunamadı (silinmiş olabilir)');
        return await simpleParser(msg.source);
      } finally {
        lock.release();
      }
    });
  }

  async read(a, folder, uid) {
    const p = await this.parse(a, folder, uid);
    let html = p.html || '';
    const text = p.text || '';
    if (html) {
      for (const at of p.attachments || []) {
        if (at.cid && /^image\//i.test(at.contentType)) {
          html = html.split('cid:' + at.cid).join(`data:${at.contentType};base64,${at.content.toString('base64')}`);
        }
      }
    }
    const addr = (v) => (v && v.value ? v.value.map((x) => x.address).filter(Boolean) : []);
    const files = (p.attachments || []).map((at, i) => ({ at, i })).filter(({ at }) => !(at.cid && at.contentDisposition === 'inline' && /^image\//i.test(at.contentType)))
      .map(({ at, i }) => ({ index: i, name: at.filename || 'ek', size: at.size || (at.content ? at.content.length : 0) }));
    this.flag(a, folder, uid, '\\Seen', true).catch(() => {});
    return {
      subject: p.subject || '(konu yok)',
      fromText: p.from ? p.from.text : '',
      from: addr(p.from), replyTo: addr(p.replyTo), to: addr(p.to), cc: addr(p.cc),
      date: p.date ? new Date(p.date).toISOString() : '',
      html, text,
      messageId: p.messageId || '',
      references: Array.isArray(p.references) ? p.references : (p.references ? [p.references] : []),
      attachments: files
    };
  }

  async attachment(a, folder, uid, index) {
    const p = await this.parse(a, folder, uid);
    const at = (p.attachments || [])[index];
    if (!at) throw new Error('Ek bulunamadı');
    return { name: at.filename || 'ek', data: at.content };
  }

  // ---- işlemler ----
  async flag(a, folder, uid, flag, on) {
    return this.with(a, async (c) => {
      const lock = await c.getMailboxLock(folder);
      try {
        if (on) await c.messageFlagsAdd(String(uid), [flag], { uid: true });
        else await c.messageFlagsRemove(String(uid), [flag], { uid: true });
      } finally { lock.release(); }
    });
  }

  async move(a, folder, uid, target) {
    return this.with(a, async (c) => {
      const lock = await c.getMailboxLock(folder);
      try { await c.messageMove(String(uid), target, { uid: true }); } finally { lock.release(); }
    });
  }

  async remove(a, folder, uid) {
    const trash = await this.roleFolder(a, '\\Trash');
    if (trash && trash !== folder) return this.move(a, folder, uid, trash);
    return this.with(a, async (c) => {
      const lock = await c.getMailboxLock(folder);
      try { await c.messageDelete(String(uid), { uid: true }); } finally { lock.release(); }
    });
  }

  // ---- gönderme ----
  mailOptions(a, d) {
    const attachments = (d.files || []).map((f) => ({ path: f, filename: path.basename(f) }));
    return {
      from: { name: a.name || '', address: a.email },
      to: d.to, cc: d.cc || undefined, bcc: d.bcc || undefined,
      subject: d.subject || '', text: d.text || '',
      inReplyTo: d.inReplyTo || undefined,
      references: d.references && d.references.length ? d.references : undefined,
      attachments
    };
  }

  async send(a, d) {
    const opts = this.mailOptions(a, d);
    const t = nodemailer.createTransport({ host: a.smtpHost, port: Number(a.smtpPort), secure: Number(a.smtpPort) === 465, auth: { user: a.user, pass: a.password } });
    try { await t.sendMail(opts); } finally { t.close(); }
    // Gönderilenler'e kaydı arka planda yap; gönderme bitti sayılır.
    if (!/gmail\.com$/i.test(a.smtpHost)) {
      this.appendTo(a, '\\Sent', opts, '\\Seen').catch(() => {});
    }
    return { ok: true };
  }

  async saveDraft(a, d) {
    await this.appendTo(a, '\\Drafts', this.mailOptions(a, d), '\\Draft');
    return { ok: true };
  }

  async appendTo(a, role, opts, flag) {
    const folder = await this.roleFolder(a, role);
    if (!folder) throw new Error('Sunucuda hedef klasör bulunamadı');
    const raw = await new MailComposer(opts).compile().build();
    await this.with(a, async (c) => { await c.append(folder, raw, [flag]); });
  }

  // ---- anlık izleme (IMAP IDLE) ----
  watch(a, cb) {
    this.unwatch(a.id);
    const st = { stopped: false, client: null };
    this.watchers.set(a.id, st);
    (async () => {
      while (!st.stopped) {
        try {
          const c = new ImapFlow(imapConfig(a));
          c.on('error', () => {});
          st.client = c;
          await c.connect();
          const lock = await c.getMailboxLock('INBOX');
          try {
            c.on('exists', async (ev) => {
              try {
                for await (const m of c.fetch(`${ev.prevCount + 1}:*`, { uid: true, flags: true, envelope: true })) {
                  if (m.flags && m.flags.has('\\Seen')) continue;
                  const f = m.envelope && m.envelope.from && m.envelope.from[0];
                  cb.arrived({ accountId: a.id, uid: m.uid, from: (f && (f.name || f.address)) || '?', subject: (m.envelope && m.envelope.subject) || '(konu yok)' });
                }
              } catch { /* sonraki olayda dene */ }
              cb.changed();
            });
            c.on('expunge', () => cb.changed());
            c.on('flags', () => cb.changed());
            await new Promise((resolve) => c.once('close', resolve));
          } finally {
            try { lock.release(); } catch { /* bağlantı kapalı */ }
          }
        } catch { /* bağlanamadı; bekleyip yeniden dene */ }
        for (let i = 0; i < 20 && !st.stopped; i++) await sleep(1000);
      }
    })();
  }

  unwatch(id) {
    const st = this.watchers.get(id);
    if (!st) return;
    st.stopped = true;
    this.watchers.delete(id);
    if (st.client) { try { st.client.close(); } catch { /* kapalı */ } }
  }
}

module.exports = { Mail, hasAttachment, shape };
