/* TieMind business module: local-first relationship follow-up CRM.
   Flow: add contacts by hand or import a CSV -> set cold / warm / hot -> jot notes and
   mark a touch -> a due list of contacts you have not touched in a while -> BYOK draft
   of a follow-up email. v1 does not connect to an email account or inbox, and is not an
   enterprise sales pipeline. Factory module contract: MODULE = { id, title, order, init(ctx), render(el) }.
   Limits are soft (localStorage, resettable by clearing storage). */
import { makeLimit } from './limit.js';

export const MODULE = {
  id: 'ties',
  title: 'Contacts',
  order: 70,
  async init(ctx) {
    const api = makeTieMind(ctx.config, ctx);
    ctx.ties = api;
    return api;
  },
  render(el) { el.__api.render(el); }
};

const TEMPS = ['cold', 'warm', 'hot'];
const TEMP_LABEL = { cold: 'Cold', warm: 'Warm', hot: 'Hot' };
const DUE_DAYS = 21;

export function makeTieMind(config, ctx) {
  const cfg = config || {};
  const contactLimit = makeLimit({ prefix: cfg.contactLimitPrefix || 'tiemind_touch_', max: cfg.contactMax || 10 });
  const aiLimit = (ctx && ctx.limit) || makeLimit({ prefix: 'tiemind_ai_', max: 20 });

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function nowIso() { return new Date().toISOString(); }
  function ts(v) { const n = Number(v); return isFinite(n) ? n : (Date.parse(String(v || '')) || 0); }
  function money(v) { return '$' + (Number(v) || 0).toFixed(2); }

  /* ---------- contacts ---------- */

  async function list() {
    const rows = await ctx.db.getAll('contacts');
    return rows.sort((a, b) => ts(b.lastTouch) - ts(a.lastTouch) || ts(b.updatedAt) - ts(a.updatedAt));
  }

  function isDue(rec) {
    const t = ts(rec.lastTouch);
    if (!t) return true;
    return (Date.now() - t) / 86400000 > DUE_DAYS;
  }

  async function addContact(rec) {
    const name = String(rec.name || '').trim();
    if (!name) return { ok: false, error: 'Enter a name.' };
    if (Number(contactLimit.remaining()) <= 0) {
      return { ok: false, error: 'Contact limit reached for this month (up to ' + contactLimit.max + '). Pro removes the limit.' };
    }
    const row = {
      name,
      email: String(rec.email || '').trim(),
      company: String(rec.company || '').trim(),
      temperature: TEMPS.includes(rec.temperature) ? rec.temperature : 'cold',
      lastTouch: rec.lastTouch ? String(rec.lastTouch) : new Date().toISOString().slice(0, 10),
      notes: String(rec.notes || ''),
      createdAt: nowIso(),
      updatedAt: nowIso()
    };
    const id = await ctx.db.add('contacts', row);
    contactLimit.recordUsage();
    return { ok: true, id };
  }

  async function saveContact(id, changes) {
    const next = await ctx.db.update('contacts', id, Object.assign({}, changes || {}, { updatedAt: nowIso() }));
    if (!next) return { ok: false, error: 'Contact not found.' };
    return { ok: true };
  }

  async function removeContact(id) { return ctx.db.remove('contacts', id); }

  async function touch(id) {
    return saveContact(id, { lastTouch: new Date().toISOString().slice(0, 10) });
  }

  /* ---------- CSV ---------- */

  function download(name, content, type) {
    const url = URL.createObjectURL(new Blob([content], { type: type || 'text/plain' }));
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function exportCsv() {
    const rows = await list();
    if (!rows.length) return 0;
    const header = 'name,email,company,temperature,lastTouch,notes';
    const body = rows.map((r) => [
      '"' + String(r.name || '').replace(/"/g, '""') + '"',
      '"' + String(r.email || '').replace(/"/g, '""') + '"',
      '"' + String(r.company || '').replace(/"/g, '""') + '"',
      r.temperature, r.lastTouch || '',
      '"' + String(r.notes || '').replace(/"/g, '""') + '"'
    ].join(',')).join('\n');
    download('tiemind-contacts.csv', header + '\n' + body, 'text/csv');
    return rows.length;
  }

  async function importCsv(text) {
    const lines = String(text || '').split(/\r?\n/).filter((l) => l.trim());
    if (!lines.length) return { ok: false, error: 'CSV is empty.' };
    const header = lines[0].toLowerCase();
    const idx = (name) => header.split(',').indexOf(name);
    const iName = idx('name');
    if (iName < 0) return { ok: false, error: 'CSV needs a name column.' };
    const iEmail = idx('email'), iCompany = idx('company'), iTemp = idx('temperature'), iTouch = idx('lasttouch'), iNotes = idx('notes');
    let added = 0, skipped = 0;
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',').map((c) => c.trim());
      const name = cols[iName];
      if (!name) { skipped++; continue; }
      const rec = {
        name,
        email: iEmail >= 0 ? cols[iEmail] : '',
        company: iCompany >= 0 ? cols[iCompany] : '',
        temperature: iTemp >= 0 && TEMPS.includes(cols[iTemp]) ? cols[iTemp] : 'cold',
        lastTouch: iTouch >= 0 ? cols[iTouch] : '',
        notes: iNotes >= 0 ? cols[iNotes] : ''
      };
      const r = await addContact(rec);
      if (r.ok) added++; else skipped++;
    }
    return { ok: true, added, skipped };
  }

  /* ---------- AI draft ---------- */

  async function draftFollowUp(id, goal) {
    if (!ctx.settings || !ctx.gemini) return { ok: false, error: 'AI is not configured.' };
    const key = ctx.settings.getKey() || '';
    if (!key) return { ok: false, error: 'No API key. Add your key in settings.' };
    if (!ctx.pro.isPro() && !aiLimit.canUse()) {
      return { ok: false, error: 'AI limit reached for this month (up to ' + aiLimit.max + '). Pro removes the limit.' };
    }
    const rec = await ctx.db.get('contacts', id);
    if (!rec) return { ok: false, error: 'Contact not found.' };
    const input = 'Contact: ' + rec.name + (rec.email ? ' (' + rec.email + ')' : '') + (rec.company ? ' at ' + rec.company : '') +
      '. Temperature: ' + rec.temperature + '. Notes: ' + (rec.notes || 'none') + '. Goal: ' + (goal || 'a natural follow-up');
    const r = await ctx.gemini.extract(input, { apiKey: key, provider: 'gemini' });
    if (!r.ok) return { ok: false, error: r.error };
    aiLimit.recordUsage();
    return { ok: true, data: r.data };
  }

  /* ---------- UI ---------- */

  function renderLimits(el) {
    const node = el.querySelector('[data-x="limits"]');
    if (node) node.textContent = 'Free limits this month \u2014 contacts: ' + contactLimit.remaining() + '/' + contactLimit.max +
      ' \u00b7 AI drafts: ' + aiLimit.remaining() + '/' + aiLimit.max + '.';
  }

  async function renderList(el) {
    const rows = await list();
    const box = el.querySelector('[data-x="list"]');
    if (!rows.length) {
      box.innerHTML = '<p class="empty">No contacts yet. Add one by hand or import a CSV.</p>';
      return;
    }
    box.innerHTML = rows.map((r) => {
      const due = isDue(r) ? ' <span class="chip">due</span>' : '';
      return '<div class="add-form" data-c="' + r.id + '">' +
        '<div class="row between"><span><strong>' + esc(r.name) + '</strong> <span class="chip">' + TEMP_LABEL[r.temperature] + '</span>' + due + '</span>' +
        '<span class="muted small">' + esc(r.email) + (r.company ? ' \u00b7 ' + esc(r.company) : '') + '</span></div>' +
        '<p class="muted small">Last touch: ' + esc(r.lastTouch || 'never') + '.</p>' +
        (r.notes ? '<p class="muted small">' + esc(r.notes) + '</p>' : '') +
        '<div class="row wrap">' +
          '<select data-temp="' + r.id + '">' + TEMPS.map((t) => '<option value="' + t + '"' + (t === r.temperature ? ' selected' : '') + '>' + TEMP_LABEL[t] + '</option>').join('') + '</select>' +
          '<button class="ghost" data-touch="' + r.id + '">Mark touch</button>' +
          '<button class="ghost" data-draft="' + r.id + '">Draft email</button>' +
          '<button class="ghost" data-del="' + r.id + '">Delete</button>' +
        '</div>' +
      '</div>';
    }).join('');
    box.querySelectorAll('[data-temp]').forEach((s) => s.addEventListener('change', async () => {
      await saveContact(Number(s.dataset.temp), { temperature: s.value });
      renderList(el);
    }));
    box.querySelectorAll('[data-touch]').forEach((b) => b.addEventListener('click', async () => {
      await touch(Number(b.dataset.touch));
      renderList(el);
      renderLimits(el);
    }));
    box.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
      if (!confirm('Delete this contact?')) return;
      await removeContact(Number(b.dataset.del));
      renderList(el);
    }));
    box.querySelectorAll('[data-draft]').forEach((b) => b.addEventListener('click', async () => {
      const status = el.querySelector('[data-x="dstatus"]');
      const out = el.querySelector('[data-x="draft"]');
      status.textContent = 'Drafting\u2026';
      const r = await draftFollowUp(Number(b.dataset.draft), el.querySelector('[data-x="dgoal"]').value);
      if (!r.ok) { status.textContent = r.error; return; }
      out.value = (r.data.subject || '') + '\n\n' + (r.data.body || '');
      status.textContent = 'Draft ready. Copy it into your own mail app.';
      renderLimits(el);
    }));
  }

  function render(el) {
    el.innerHTML =
      '<div class="panel narrow">' +
        '<h2>Contacts</h2>' +
        '<div class="row between"><p class="muted small" data-x="limits"></p>' +
        '<button class="ghost" data-x="upgrade">Upgrade to Pro ($19.99)</button></div>' +
      '</div>' +
      '<div class="panel narrow add-form">' +
        '<h3>Add contact</h3>' +
        '<div class="grid2">' +
          '<label><span>Name</span><input data-x="name" placeholder="Sam Lee" /></label>' +
          '<label><span>Email</span><input data-x="email" placeholder="sam@example.com" /></label>' +
        '</div>' +
        '<div class="grid2">' +
          '<label><span>Company</span><input data-x="company" placeholder="Acme" /></label>' +
          '<label><span>Temperature</span><select data-x="temperature">' + TEMPS.map((t) => '<option>' + t + '</option>').join('') + '</select></label>' +
        '</div>' +
        '<label><span>Notes</span><textarea data-x="notes" rows="2" placeholder="How you know them, last topic, next step"></textarea></label>' +
        '<div class="row"><button class="primary" data-x="add">Add</button>' +
        '<button class="ghost" data-x="export">Export CSV</button></div>' +
        '<p class="muted small" data-x="status"></p>' +
      '</div>' +
      '<div class="panel narrow add-form">' +
        '<h3>Import contacts</h3>' +
        '<label class="file"><span>CSV file</span><input data-x="csv" type="file" accept=".csv,text/csv" /></label>' +
        '<p class="muted small">Columns: name, email, company, temperature, lastTouch, notes (name required).</p>' +
        '<p class="muted small" data-x="istatus"></p>' +
      '</div>' +
      '<div class="panel narrow add-form">' +
        '<h3>Draft a follow-up email</h3>' +
        '<div class="grid2">' +
          '<label><span>Goal (optional)</span><input data-x="dgoal" placeholder="Reconnect, ask for a call, share an update" /></label>' +
        '</div>' +
        '<p class="muted small">Pick a contact, then Draft email. Your own key writes the draft; nothing is uploaded to us.</p>' +
        '<textarea data-x="draft" rows="5" placeholder="Your draft appears here."></textarea>' +
        '<p class="muted small" data-x="dstatus"></p>' +
      '</div>' +
      '<div class="panel narrow"><h3>Contacts</h3><div data-x="list"></div></div>';

    const q = (x) => el.querySelector('[data-x="' + x + '"]');
    const upgradeBtn = el.querySelector('[data-x="upgrade"]');
    if (upgradeBtn) upgradeBtn.addEventListener('click', () => ctx.pro && ctx.pro.openCheckout());

    q('add').addEventListener('click', async () => {
      const status = q('status');
      const res = await addContact({
        name: q('name').value,
        email: q('email').value,
        company: q('company').value,
        temperature: q('temperature').value,
        notes: q('notes').value
      });
      if (!res.ok) { status.textContent = res.error; return; }
      q('name').value = ''; q('email').value = ''; q('company').value = ''; q('notes').value = '';
      status.textContent = 'Contact added.';
      renderLimits(el);
      renderList(el);
    });

    q('export').addEventListener('click', async () => {
      const n = await exportCsv();
      q('status').textContent = n ? ('Exported ' + n + ' contact' + (n === 1 ? '' : 's') + '.') : 'No contacts to export.';
    });

    q('csv').addEventListener('change', async () => {
      const file = q('csv').files[0];
      q('istatus').textContent = 'Reading CSV\u2026';
      const r = await importCsv(await file.text());
      q('istatus').textContent = r.ok ? ('Imported ' + r.added + ' contact' + (r.added === 1 ? '' : 's') + (r.skipped ? ' (' + r.skipped + ' skipped)' : '') + '.') : r.error;
      renderLimits(el);
      renderList(el);
      q('csv').value = '';
    });

    renderLimits(el);
    renderList(el);
  }

  return { list, addContact, saveContact, removeContact, touch, exportCsv, importCsv, draftFollowUp, renderLimits, renderList, render };
}
