'use strict';
// اختبارات النسخ الاحتياطي والاستعادة عبر HTTP على خادم حقيقي وقاعدة ملف حقيقية.
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const db = require('../db.js');
const { createApp } = require('../app.js');

const CLI = path.join(__dirname, '..', 'cli.js');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'albait-bak-'));
const file = path.join(dir, 'albait.sqlite');
const OWNER_PW = 'owner-pass-12345';
const MGR_PW = 'manager-pass-1';

let n = 0;
async function check(name, fn) { await fn(); n++; console.log('PASS ' + name); }

async function api(base, method, p, { cookie, body, raw } = {}) {
  const headers = {};
  if (cookie) headers.cookie = cookie;
  let payload;
  if (raw !== undefined) { headers['content-type'] = 'application/json'; payload = raw; }
  else if (body !== undefined) { headers['content-type'] = 'application/json'; payload = JSON.stringify(body); }
  const r = await fetch(base + p, { method, headers, body: payload });
  const text = await r.text();
  let json = null;
  try { json = JSON.parse(text); } catch (_) { /* ليس JSON */ }
  return { status: r.status, json, setCookie: r.headers.get('set-cookie') || '', headers: r.headers };
}
const cookieFrom = (sc) => sc.split(';')[0];
const clone = (o) => JSON.parse(JSON.stringify(o));
function recomputeChecksum(b) {
  b.checksum = crypto.createHash('sha256').update(JSON.stringify(b.tables)).digest('hex');
  return b;
}

async function main() {
  const init = spawnSync(process.execPath, [CLI, 'init', '--db', file], {
    env: { ...process.env, ALBAIT_OWNER_PASSWORD: OWNER_PW }, encoding: 'utf8',
  });
  assert.strictEqual(init.status, 0, init.stderr + init.stdout);

  const D = db.open(file);
  db.migrate(D);
  const srv = createApp({ db: D, dbPath: file, iters: 2000 });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;

  const login = await api(base, 'POST', '/api/login', { body: { id: 'owner', password: OWNER_PW } });
  assert.strictEqual(login.status, 200);
  const ownerCookie = cookieFrom(login.setCookie);
  const op = (name, body) => api(base, 'POST', '/api/op/' + name, { cookie: ownerCookie, body });

  // بيانات حقيقية عبر العمليات نفسها
  assert.strictEqual((await op('rate.add', { currency: 'SAR', date: '2026-12-01', rate: '400', source: 'اختبار' })).status, 200);
  assert.strictEqual((await op('item.add', { code: 'A', name: 'زيت', barcode: '6281000000011' })).status, 200);
  assert.strictEqual((await op('item.add', { code: 'B', name: 'سكر', barcode: '6281000000028' })).status, 200);
  assert.strictEqual((await op('inject', { date: '2026-12-01', amount: '100000', currency: 'SAR' })).status, 200);
  const pur = await op('purchase', { date: '2026-12-01', party: 'مورد تجريبي', currency: 'SAR',
    lines: [{ item: 'A', qty: 5, unitPrice: '10.00' }, { item: 'B', qty: 3, unitPrice: '5.00' }], paid: '10.00' });
  assert.strictEqual(pur.status, 200, JSON.stringify(pur.json));

  // ---- التصدير ----
  let backupA;
  await check('export returns a downloadable backup with checksum and counts', async () => {
    const r = await api(base, 'GET', '/api/backup', { cookie: ownerCookie });
    assert.strictEqual(r.status, 200);
    assert.ok(/attachment; filename="albait-backup-.*\.json"/.test(r.headers.get('content-disposition') || ''));
    backupA = r.json;
    assert.strictEqual(backupA.format, 'albait-erp-backup');
    assert.strictEqual(backupA.formatVersion, 1);
    assert.ok(backupA.counts.journal_entries >= 1);
    assert.ok(backupA.counts.documents >= 1);
    assert.ok(/^[0-9a-f]{64}$/.test(backupA.checksum));
  });
  await check('export never contains the signing secret or sessions', async () => {
    assert.ok(!backupA.tables.meta.some((x) => x.k === 'secret'));
    assert.strictEqual(backupA.tables.sessions, undefined);
  });
  await check('export includes users, settings and audit trail', async () => {
    assert.ok(backupA.tables.users.some((u) => u.id === 'owner'));
    assert.ok(backupA.tables.role_perms.length > 0);
    assert.ok(backupA.tables.audit_log.length > 0);
    assert.ok(backupA.tables.stock.length > 0);
  });

  // ---- التحقق ----
  await check('verify accepts a valid backup and shows details', async () => {
    const r = await api(base, 'POST', '/api/backup/verify', { cookie: ownerCookie, body: backupA });
    assert.strictEqual(r.status, 200, JSON.stringify(r.json));
    assert.strictEqual(r.json.summary.purchases, 1);
    assert.strictEqual(r.json.summary.items, 2);
    assert.strictEqual(r.json.summary.totalDebitBase, r.json.summary.totalCreditBase);
    assert.ok(r.json.summary.createdAt);
  });
  await check('verification summary includes per-currency cash and party balances', async () => {
    const r = await api(base, 'POST', '/api/backup/verify', { cookie: ownerCookie, body: backupA });
    assert.strictEqual(r.status, 200);
    assert.ok(Array.isArray(r.json.summary.cashBalances));
    assert.ok(r.json.summary.cashBalances.some((x) => x.account === 'cash.SAR' && x.amountMinor > 0));
    assert.ok(Array.isArray(r.json.summary.ledgerBalances));
    assert.ok(r.json.summary.ledgerBalances.some((x) => x.key === 'AP:مورد تجريبي' && x.currency === 'SAR' && x.amountMinor > 0));
  });
  await check('verify rejects missing metadata and incomplete table columns', async () => {
    const a = clone(backupA); delete a.createdAt;
    assert.strictEqual((await api(base, 'POST', '/api/backup/verify', { cookie: ownerCookie, body: a })).status, 422);
    const b = clone(backupA); delete b.tables.items[0].barcode;
    assert.strictEqual((await api(base, 'POST', '/api/backup/verify', { cookie: ownerCookie, body: recomputeChecksum(b) })).status, 422);
  });
  await check('verify rejects missing tables and unexpected count keys', async () => {
    const a = clone(backupA); delete a.tables.stock;
    assert.strictEqual((await api(base, 'POST', '/api/backup/verify', { cookie: ownerCookie, body: recomputeChecksum(a) })).status, 422);
    const b = clone(backupA); b.counts.unexpected = 0;
    assert.strictEqual((await api(base, 'POST', '/api/backup/verify', { cookie: ownerCookie, body: recomputeChecksum(b) })).status, 422);
  });
  await check('verify rejects a file whose content was changed (checksum)', async () => {
    const t = clone(backupA);
    t.tables.journal_lines[0].amount_minor += 1;
    const r = await api(base, 'POST', '/api/backup/verify', { cookie: ownerCookie, body: t });
    assert.strictEqual(r.status, 422);
    assert.ok(/البصمة|تالف/.test(r.json.error));
  });
  await check('verify rejects an unbalanced entry even with a fresh checksum', async () => {
    const t = recomputeChecksum(clone(backupA));
    t.tables.journal_lines[0].base_minor += 7;
    const r = await api(base, 'POST', '/api/backup/verify', { cookie: ownerCookie, body: recomputeChecksum(t) });
    assert.strictEqual(r.status, 422, JSON.stringify(r.json));
  });
  await check('verify rejects unsupported format version', async () => {
    const t = clone(backupA); t.formatVersion = 99;
    assert.strictEqual((await api(base, 'POST', '/api/backup/verify', { cookie: ownerCookie, body: t })).status, 422);
  });
  await check('verify rejects a file that is not a backup', async () => {
    const r = await api(base, 'POST', '/api/backup/verify', { cookie: ownerCookie, body: { hello: 1 } });
    assert.strictEqual(r.status, 422);
  });
  await check('verify rejects unknown tables and unknown fields', async () => {
    const t = clone(backupA); t.tables.evil = [];
    assert.strictEqual((await api(base, 'POST', '/api/backup/verify', { cookie: ownerCookie, body: recomputeChecksum(t) })).status, 422);
    const u = clone(backupA); u.tables.items[0].injected = 'x';
    assert.strictEqual((await api(base, 'POST', '/api/backup/verify', { cookie: ownerCookie, body: recomputeChecksum(u) })).status, 422);
  });
  await check('verify rejects a backup carrying a signing secret', async () => {
    const t = clone(backupA); t.tables.meta.push({ k: 'secret', v: 'x' }); t.counts.meta += 1;
    assert.strictEqual((await api(base, 'POST', '/api/backup/verify', { cookie: ownerCookie, body: recomputeChecksum(t) })).status, 422);
  });

  // ---- الصلاحيات ----
  await check('a manager cannot export or restore backups', async () => {
    const created = await api(base, 'POST', '/api/users', { cookie: ownerCookie, body: { name: 'مدير', role: 'manager', password: MGR_PW } });
    assert.strictEqual(created.status, 200, JSON.stringify(created.json));
    const ml = await api(base, 'POST', '/api/login', { body: { id: created.json.result.id, password: MGR_PW } });
    const mc = cookieFrom(ml.setCookie);
    assert.strictEqual((await api(base, 'GET', '/api/backup', { cookie: mc })).status, 403);
    assert.strictEqual((await api(base, 'POST', '/api/backup/restore?confirm=REPLACE', { cookie: mc, body: backupA })).status, 403);
  });

  // ---- الاستعادة: التأكيد أولاً ----
  await check('restore without explicit confirmation is refused', async () => {
    const r = await api(base, 'POST', '/api/backup/restore', { cookie: ownerCookie, body: backupA });
    assert.strictEqual(r.status, 422);
    const w = await api(base, 'POST', '/api/backup/restore?confirm=yes', { cookie: ownerCookie, body: backupA });
    assert.strictEqual(w.status, 422);
  });

  // بيانات جديدة بعد النسخة، يجب أن تختفي بعد الاستعادة
  assert.strictEqual((await op('rate.add', { currency: 'SAR', date: '2026-12-05', rate: '410', source: 'اختبار' })).status, 200);
  const sale = await op('sale', { date: '2026-12-05', party: 'زبون بعد النسخة', currency: 'SAR',
    lines: [{ item: 'A', qty: 1, unitPrice: '30.00' }], paid: '0' });
  assert.strictEqual(sale.status, 200, JSON.stringify(sale.json));
  const docsAfter = (await api(base, 'GET', '/api/state', { cookie: ownerCookie })).json.entries.length;

  // ---- الاستعادة الفعلية ----
  let restored;
  await check('restore replaces data with the backup and reports the outcome', async () => {
    const r = await api(base, 'POST', '/api/backup/restore?confirm=REPLACE', { cookie: ownerCookie, body: backupA });
    assert.strictEqual(r.status, 200, JSON.stringify(r.json));
    restored = r.json.result;
    assert.strictEqual(restored.summary.purchases, 1);
    assert.strictEqual(restored.summary.sales, 0);
    assert.ok(restored.previousFile.indexOf('before-restore-') > 0);
  });
  await check('the sale made after the backup is gone', async () => {
    const st = await api(base, 'GET', '/api/state', { cookie: ownerCookie });
    assert.strictEqual(st.status, 401); // الجلسات أُلغيت، وهذا متوقع
    const re = await api(base, 'POST', '/api/login', { body: { id: 'owner', password: OWNER_PW } });
    assert.strictEqual(re.status, 200);
    const st2 = await api(base, 'GET', '/api/state', { cookie: cookieFrom(re.setCookie) });
    assert.strictEqual(st2.json.entries.length, backupA.counts.journal_entries);
    assert.ok(st2.json.entries.length < docsAfter);
    assert.strictEqual(st2.json.trial.balanced, true);
  });
  await check('restored database passes its own integrity checks', async () => {
    const re = await api(base, 'POST', '/api/login', { body: { id: 'owner', password: OWNER_PW } });
    const exp = await api(base, 'GET', '/api/backup', { cookie: cookieFrom(re.setCookie) });
    const v = await api(base, 'POST', '/api/backup/verify', { cookie: cookieFrom(re.setCookie), body: exp.json });
    assert.strictEqual(v.status, 200, JSON.stringify(v.json));
  });
  await check('the restore itself is recorded in the audit log', async () => {
    const re = await api(base, 'POST', '/api/login', { body: { id: 'owner', password: OWNER_PW } });
    const au = await api(base, 'GET', '/api/audit', { cookie: cookieFrom(re.setCookie) });
    assert.ok(au.json.rows.some((x) => x.action === 'استعادة نسخة' && x.status === 'معتمدة'));
  });
  await check('the previous database file is kept, not deleted', async () => {
    const kept = path.join(dir, restored.previousFile);
    assert.ok(fs.existsSync(kept));
    const old = db.open(kept);
    assert.strictEqual(old.prepare("SELECT COUNT(*) AS n FROM documents WHERE type='sale'").get().n, 1);
    old.close();
  });
  await check('no temporary restore file is left behind', async () => {
    assert.ok(!fs.existsSync(file + '.restore-tmp'));
  });

  await check('failed verification leaves live data untouched', async () => {
    const re = await api(base, 'POST', '/api/login', { body: { id: 'owner', password: OWNER_PW } });
    const c = cookieFrom(re.setCookie);
    const before = (await api(base, 'GET', '/api/state', { cookie: c })).json.entries.length;
    const t = clone(backupA); t.tables.journal_lines[0].amount_minor += 1;
    const r = await api(base, 'POST', '/api/backup/restore?confirm=REPLACE', { cookie: c, body: t });
    assert.strictEqual(r.status, 422);
    assert.strictEqual((await api(base, 'GET', '/api/state', { cookie: c })).json.entries.length, before);
    assert.ok(!fs.existsSync(file + '.restore-tmp'));
  });

  await check('restore is refused when the server does not know its database path', async () => {
    const D3 = db.open(file); // المقبض الأول أُغلق بالاستعادة، والملف نفسه سليم
    const s2 = createApp({ db: D3, iters: 2000 }); // بلا dbPath
    await new Promise((r) => s2.listen(0, '127.0.0.1', r));
    const b2 = 'http://127.0.0.1:' + s2.address().port;
    const l2 = await api(b2, 'POST', '/api/login', { body: { id: 'owner', password: OWNER_PW } });
    assert.strictEqual(l2.status, 200);
    const r = await api(b2, 'POST', '/api/backup/restore?confirm=REPLACE', { cookie: cookieFrom(l2.setCookie), body: backupA });
    assert.strictEqual(r.status, 503);
    s2.close(); D3.close();
  });

  srv.close();
  console.log(`\n${n} backup checks passed`);
}

main().catch((e) => { console.error('FAIL', e); process.exit(1); });
