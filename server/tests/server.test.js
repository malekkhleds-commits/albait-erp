'use strict';
// اختبارات الخادم والقاعدة: تشغّل الخادم الحقيقي على منفذ محلي، وتختبر عبر HTTP فقط، ثم تتحقق من القاعدة مباشرة.
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawnSync } = require('child_process');
const db = require('../db.js');
const { createApp } = require('../app.js');
const { loadState } = require('../store.js');
const ERP = require('../../core/lib/erp-core.js');

const CLI = path.join(__dirname, '..', 'cli.js');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'albait-srv-'));
const file = path.join(dir, 'test.sqlite');
const OWNER_PW = 'owner-pass-12345';
const ACC_PW = 'accountant-pass-1';
const MGR_PW = 'manager-pass-1';

let n = 0;
async function check(name, fn) { await fn(); n++; console.log('PASS ' + name); }

async function api(base, method, p, { cookie, body, raw } = {}) {
  const headers = {};
  if (cookie) headers.cookie = cookie;
  let payload;
  if (raw !== undefined) { headers['content-type'] = 'text/plain'; payload = raw; }
  else if (body !== undefined) { headers['content-type'] = 'application/json'; payload = JSON.stringify(body); }
  const r = await fetch(base + p, { method, headers, body: payload });
  const text = await r.text();
  let json = null;
  try { json = JSON.parse(text); } catch (_) { /* ليس JSON */ }
  return { status: r.status, json, setCookie: r.headers.get('set-cookie') || '', headers: r.headers };
}
function cookieFrom(setCookie) { return setCookie.split(';')[0]; }

async function main() {
  // ---- التهيئة عبر سطر الأوامر الحقيقي ----
  const init = spawnSync(process.execPath, [CLI, 'init', '--db', file], {
    env: { ...process.env, ALBAIT_OWNER_PASSWORD: OWNER_PW }, encoding: 'utf8',
  });
  assert.strictEqual(init.status, 0, init.stderr + init.stdout);
  await check('init creates the database and the owner from the environment', async () => {
    const again = spawnSync(process.execPath, [CLI, 'init', '--db', file], { env: { ...process.env, ALBAIT_OWNER_PASSWORD: OWNER_PW }, encoding: 'utf8' });
    assert.notStrictEqual(again.status, 0);
  });
  await check('init refuses to run without a password in the environment', async () => {
    const f2 = path.join(dir, 'nopw.sqlite');
    const r = spawnSync(process.execPath, [CLI, 'init', '--db', f2], { env: { ...process.env, ALBAIT_OWNER_PASSWORD: '' }, encoding: 'utf8' });
    assert.notStrictEqual(r.status, 0);
  });

  let D = db.open(file);
  let srv = createApp({ db: D, iters: 2000 });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;

  // ---- الدخول ----
  await check('protected endpoints refuse anonymous requests', async () => {
    assert.strictEqual((await api(base, 'GET', '/api/state')).status, 401);
    assert.strictEqual((await api(base, 'POST', '/api/op/purchase', { body: {} })).status, 401);
  });
  await check('wrong password is refused without revealing which part was wrong', async () => {
    const r = await api(base, 'POST', '/api/login', { body: { id: 'owner', password: 'wrong-password-x' } });
    assert.strictEqual(r.status, 401);
    const r2 = await api(base, 'POST', '/api/login', { body: { id: 'nobody', password: 'wrong-password-x' } });
    assert.strictEqual(r2.json.error, r.json.error);
  });
  let OWNER;
  await check('owner login sets an HttpOnly, SameSite=Strict session cookie', async () => {
    const r = await api(base, 'POST', '/api/login', { body: { id: 'owner', password: OWNER_PW } });
    assert.strictEqual(r.status, 200);
    assert.match(r.setCookie, /HttpOnly/); assert.match(r.setCookie, /SameSite=Strict/);
    OWNER = cookieFrom(r.setCookie);
    assert.strictEqual((await api(base, 'GET', '/api/me', { cookie: OWNER })).json.user.role, 'owner');
  });
  await check('JSON write without the JSON content type is refused (CSRF-style simple requests)', async () => {
    const r = await api(base, 'POST', '/api/op/rate.add', { cookie: OWNER, raw: '{"currency":"SAR"}' });
    assert.strictEqual(r.status, 415);
  });

  // ---- إعداد وعمليات محاسبية ----
  await check('owner sets rate, item, deposit, purchase and sale through the API', async () => {
    let r = await api(base, 'POST', '/api/op/rate.add', { cookie: OWNER, body: { currency: 'SAR', date: '2026-12-01', rate: 400, source: 'owner' } });
    assert.strictEqual(r.status, 200, JSON.stringify(r.json));
    await api(base, 'POST', '/api/op/rate.add', { cookie: OWNER, body: { currency: 'SAR', date: '2026-12-05', rate: 410, source: 'owner' } });
    r = await api(base, 'POST', '/api/op/item.add', { cookie: OWNER, body: { code: 'A', name: 'زيت', barcode: '111' } });
    assert.strictEqual(r.status, 200);
    r = await api(base, 'POST', '/api/op/inject', { cookie: OWNER, body: { date: '2026-12-01', amount: '100000', currency: 'SAR' } });
    assert.strictEqual(r.status, 200, JSON.stringify(r.json));
    r = await api(base, 'POST', '/api/op/purchase', { cookie: OWNER, body: { party: 'مورد', date: '2026-12-01', currency: 'SAR', lines: [{ item: 'A', qty: 2, unitPrice: '10.00' }], paid: '20.00' } });
    assert.strictEqual(r.status, 200, JSON.stringify(r.json));
    assert.strictEqual(r.json.result.id, 'PUR-0001');
    r = await api(base, 'POST', '/api/op/sale', { cookie: OWNER, body: { party: 'زبون', date: '2026-12-05', currency: 'SAR', lines: [{ item: 'A', qty: 1, unitPrice: '30.00' }] } });
    assert.strictEqual(r.status, 200, JSON.stringify(r.json));
    const st = (await api(base, 'GET', '/api/state', { cookie: OWNER })).json;
    assert.strictEqual(st.trial.balanced, true);
    assert.deepStrictEqual(st.stock.A, { qty: 1, value: 4000 });
    assert.strictEqual(st.docs.find((d) => d.type === 'sale').cogsBase, 4000);
  });
  await check('a rejected operation changes nothing and is audited as refused', async () => {
    const before = (await api(base, 'GET', '/api/state', { cookie: OWNER })).json.entries.length;
    const r = await api(base, 'POST', '/api/op/expense', { cookie: OWNER, body: { date: '2026-12-05', category: 'نقل', amount: '99999999', currency: 'SAR', paidNow: true } });
    assert.strictEqual(r.status, 422);
    assert.match(r.json.error, /لا يكفي/);
    const after = (await api(base, 'GET', '/api/state', { cookie: OWNER })).json;
    assert.strictEqual(after.entries.length, before);
    const audit = (await api(base, 'GET', '/api/audit', { cookie: OWNER })).json.rows;
    assert.ok(audit.some((a) => a.action === 'expense' && a.status.indexOf('مرفوضة') === 0));
  });
  await check('overselling is refused by the server, not only by the form', async () => {
    const r = await api(base, 'POST', '/api/op/sale', { cookie: OWNER, body: { party: 'x', date: '2026-12-05', currency: 'SAR', lines: [{ item: 'A', qty: 5, unitPrice: '30' }] } });
    assert.strictEqual(r.status, 422); assert.match(r.json.error, /غير متوفرة/);
  });
  await check('duplicate barcode and duplicate rate are refused by the server', async () => {
    let r = await api(base, 'POST', '/api/op/item.add', { cookie: OWNER, body: { code: 'B', name: 'سكر', barcode: '111' } });
    assert.strictEqual(r.status, 422);
    r = await api(base, 'POST', '/api/op/rate.add', { cookie: OWNER, body: { currency: 'SAR', date: '2026-12-05', rate: 999, source: 'x' } });
    assert.strictEqual(r.status, 422);
  });

  // ---- الصلاحيات ----
  let ACC, MGR;
  await check('owner creates an accountant and a manager with their own passwords', async () => {
    let r = await api(base, 'POST', '/api/users', { cookie: OWNER, body: { name: 'المحاسب', role: 'accountant', password: ACC_PW } });
    assert.strictEqual(r.status, 200, JSON.stringify(r.json));
    const accId = r.json.result.id;
    r = await api(base, 'POST', '/api/users', { cookie: OWNER, body: { name: 'المدير', role: 'manager', password: MGR_PW } });
    const mgrId = r.json.result.id;
    ACC = cookieFrom((await api(base, 'POST', '/api/login', { body: { id: accId, password: ACC_PW } })).setCookie);
    MGR = cookieFrom((await api(base, 'POST', '/api/login', { body: { id: mgrId, password: MGR_PW } })).setCookie);
    assert.ok(ACC && MGR);
  });
  await check('accountant can post a purchase but cannot create partner contracts', async () => {
    let r = await api(base, 'POST', '/api/op/purchase', { cookie: ACC, body: { party: 'م2', date: '2026-12-01', currency: 'SAR', lines: [{ item: 'A', qty: 1, unitPrice: '10' }], paid: '0' } });
    assert.strictEqual(r.status, 200, JSON.stringify(r.json));
    r = await api(base, 'POST', '/api/op/contract.create', { cookie: ACC, body: { id: 'K1', partner: 'x', currency: 'YER', capital: '1000', profitPct: 10 } });
    assert.strictEqual(r.status, 403);
  });
  await check('manager cannot activate a partner contract; only the owner can', async () => {
    await api(base, 'POST', '/api/op/contract.create', { cookie: OWNER, body: { id: 'K1', partner: 'شريك', currency: 'YER', capital: '1000000', profitPct: 30, lossPolicy: 'share_by_pct', partnerLossPct: 40 } });
    let r = await api(base, 'POST', '/api/op/contract.activate', { cookie: MGR, body: { id: 'K1' } });
    assert.strictEqual(r.status, 403);
    r = await api(base, 'POST', '/api/op/contract.activate', { cookie: OWNER, body: { id: 'K1' } });
    assert.strictEqual(r.status, 200, JSON.stringify(r.json));
    assert.strictEqual((await api(base, 'GET', '/api/state', { cookie: OWNER })).json.contracts[0].status, 'active');
  });
  await check('accountant cannot change roles or permissions', async () => {
    const users = (await api(base, 'GET', '/api/users', { cookie: ACC })).json.users;
    const mgr = users.find((u) => u.role === 'manager');
    assert.strictEqual((await api(base, 'POST', `/api/users/${mgr.id}/role`, { cookie: ACC, body: { role: 'accountant' } })).status, 403);
    assert.strictEqual((await api(base, 'POST', '/api/roles', { cookie: ACC, body: { role: 'manager', perm: 'partner_money', on: true } })).status, 403);
  });
  await check('owner cannot grant locked permissions and cannot demote the owner', async () => {
    let r = await api(base, 'POST', '/api/roles', { cookie: OWNER, body: { role: 'manager', perm: 'roles', on: true } });
    assert.strictEqual(r.status, 422);
    r = await api(base, 'POST', '/api/roles', { cookie: OWNER, body: { role: 'owner', perm: 'purchase', on: true } });
    assert.strictEqual(r.status, 422);
    r = await api(base, 'POST', '/api/users/owner/role', { cookie: OWNER, body: { role: 'manager' } });
    assert.strictEqual(r.status, 422);
  });
  await check('owner can grant and withdraw a permission for a role, and it takes effect', async () => {
    let r = await api(base, 'POST', '/api/roles', { cookie: OWNER, body: { role: 'manager', perm: 'partner_money', on: true } });
    assert.strictEqual(r.status, 200);
    r = await api(base, 'POST', '/api/op/contribute', { cookie: MGR, body: { contract: 'K1', date: '2026-12-05', amount: '1000', currency: 'YER' } });
    assert.notStrictEqual(r.status, 403);
    await api(base, 'POST', '/api/roles', { cookie: OWNER, body: { role: 'manager', perm: 'partner_money', on: false } });
    r = await api(base, 'POST', '/api/op/contribute', { cookie: MGR, body: { contract: 'K1', date: '2026-12-05', amount: '1000', currency: 'YER' } });
    assert.strictEqual(r.status, 403);
  });
  await check('a manager without the audit permission cannot read the log, the owner can', async () => {
    assert.strictEqual((await api(base, 'GET', '/api/audit', { cookie: MGR })).status, 403);
    assert.strictEqual((await api(base, 'GET', '/api/audit', { cookie: OWNER })).status, 200);
  });

  // ---- الإقفال والجرد ----
  await check('closing needs a cash count; backdating into a closed period is refused', async () => {
    let r = await api(base, 'POST', '/api/op/close', { cookie: ACC, body: { through: '2026-12-05' } });
    assert.strictEqual(r.status, 422); assert.match(r.json.error, /لا يمكن الإقفال/);
    const bal = (await api(base, 'GET', '/api/state', { cookie: OWNER })).json;
    const sar = ERP.cashBal(loadState(D).book, 'SAR');
    r = await api(base, 'POST', '/api/op/count', { cookie: ACC, body: { date: '2026-12-05', currency: 'SAR', counted: String(sar / 100) } });
    assert.strictEqual(r.status, 200, JSON.stringify(r.json));
    const yer = ERP.cashBal(loadState(D).book, 'YER');
    r = await api(base, 'POST', '/api/op/count', { cookie: ACC, body: { date: '2026-12-05', currency: 'YER', counted: String(yer) } });
    assert.strictEqual(r.status, 200, JSON.stringify(r.json));
    r = await api(base, 'POST', '/api/op/close', { cookie: ACC, body: { through: '2026-12-05' } });
    assert.strictEqual(r.status, 200, JSON.stringify(r.json));
    r = await api(base, 'POST', '/api/op/expense', { cookie: ACC, body: { date: '2026-12-01', category: 'نقل', amount: '1', currency: 'SAR', paidNow: true } });
    assert.strictEqual(r.status, 422); assert.match(r.json.error, /مُقفلة/);
    assert.strictEqual(bal.closedThrough, null);
  });

  // ---- تزامن: طلبات متوازية لا تُكرّر أرقام المستندات ----
  await check('parallel sales get unique numbers and never oversell', async () => {
    await api(base, 'POST', '/api/op/rate.add', { cookie: OWNER, body: { currency: 'SAR', date: '2026-12-06', rate: 410, source: 'owner' } });
    const pr = await api(base, 'POST', '/api/op/purchase', { cookie: OWNER, body: { party: 'م3', date: '2026-12-06', currency: 'SAR', lines: [{ item: 'A', qty: 3, unitPrice: '10' }], paid: '0' } });
    assert.strictEqual(pr.status, 200, JSON.stringify(pr.json));
    const before = (await api(base, 'GET', '/api/state', { cookie: OWNER })).json.stock.A.qty;
    const reqs = [];
    for (let i = 0; i < 6; i++) {
      reqs.push(api(base, 'POST', '/api/op/sale', { cookie: OWNER, body: { party: 'ب' + i, date: '2026-12-06', currency: 'SAR', lines: [{ item: 'A', qty: 1, unitPrice: '30' }] } }));
    }
    const res = await Promise.all(reqs);
    const ok = res.filter((r) => r.status === 200).length;
    const st = (await api(base, 'GET', '/api/state', { cookie: OWNER })).json;
    assert.strictEqual(ok, Math.min(6, before));
    assert.strictEqual(new Set(st.docs.filter((d) => d.type === 'sale').map((d) => d.id)).size, st.docs.filter((d) => d.type === 'sale').length);
    assert.strictEqual(st.stock.A.qty, before - ok);
    assert.ok(st.trial.balanced);
  });

  // ---- حماية السجلات على مستوى القاعدة نفسها ----
  await check('financial rows cannot be updated or deleted, even with direct SQL', async () => {
    assert.throws(() => D.prepare('UPDATE journal_lines SET base_minor = 1').run(), /append-only/);
    assert.throws(() => D.prepare('DELETE FROM journal_entries').run(), /append-only/);
    assert.throws(() => D.prepare('DELETE FROM documents').run(), /الحذف ممنوع/);
    assert.throws(() => D.prepare('UPDATE audit_log SET status = ?').run('x'), /append-only/);
    assert.throws(() => D.prepare('DELETE FROM audit_log').run(), /append-only/);
    assert.throws(() => D.prepare('UPDATE rates SET rate = ?').run('1'), /append-only/);
  });
  await check('the database rejects negative stock and non-positive journal amounts', async () => {
    assert.throws(() => D.prepare("INSERT INTO stock (item, qty, value) VALUES ('A', -1, 0) ON CONFLICT(item) DO UPDATE SET qty=-1").run());
    assert.throws(() => D.prepare("INSERT INTO journal_lines (entry_id, idx, account, side, currency, amount_minor, base_minor, rate, rate_date, rate_source) VALUES ('JE000001', 99, 'x', 'dr', 'YER', 0, 0, 1, '2026-12-01', 'base')").run());
  });

  // ---- منع تكرار العملية عند إعادة الإرسال ----
  await check('a retried operation with the same client id is replayed, never executed twice', async () => {
    const before = (await api(base, 'GET', '/api/state', { cookie: OWNER })).json.docs.filter((d) => d.type === 'purchase').length;
    const body = { party: 'مورد-إعادة', date: '2026-12-30', currency: 'YER', lines: [{ item: 'A', qty: 2, unitPrice: '10' }], paid: '0', clientOpId: 'retry-op-000001' };
    const first = await api(base, 'POST', '/api/op/purchase', { cookie: OWNER, body });
    assert.strictEqual(first.status, 200, JSON.stringify(first.json));
    const again = await api(base, 'POST', '/api/op/purchase', { cookie: OWNER, body });
    assert.strictEqual(again.status, 200);
    assert.strictEqual(again.json.replayed, true);
    assert.strictEqual(again.json.result.id, first.json.result.id);
    const after = (await api(base, 'GET', '/api/state', { cookie: OWNER })).json.docs.filter((d) => d.type === 'purchase').length;
    assert.strictEqual(after, before + 1, 'الشراء نُفِّذ مرتين');
  });
  await check('a client id reused for a different operation is refused', async () => {
    const r = await api(base, 'POST', '/api/op/expense', { cookie: OWNER, body: { id: 'x', date: '2026-12-30', category: 'نقل', amount: '5', currency: 'YER', paidNow: true, clientOpId: 'retry-op-000001' } });
    assert.strictEqual(r.status, 409);
  });
  await check('a client id that is malformed is refused', async () => {
    const r = await api(base, 'POST', '/api/op/purchase', { cookie: OWNER, body: { party: 'x', date: '2026-12-30', currency: 'YER', lines: [{ item: 'A', qty: 1, unitPrice: '1' }], clientOpId: 'bad id!' } });
    assert.strictEqual(r.status, 422);
  });

  // ---- التواريخ يتحقق منها الخادم ----
  await check('impossible or malformed dates are refused on the server', async () => {
    for (const d of ['2026-02-30', '2026/12/30', '30-12-2026', 'yesterday']) {
      const r = await api(base, 'POST', '/api/op/expense', { cookie: OWNER, body: { id: 'd', date: d, category: 'نقل', amount: '5', currency: 'YER', paidNow: true } });
      assert.strictEqual(r.status, 422, 'قُبل التاريخ ' + d);
    }
  });

  // ---- التكلفة والأرباح للمالك فقط (قرار معتمد)، ولا تكفي صلاحية التقارير لكشفها ----
  await check('a user without the owner role never receives cost, profit or the trial balance', async () => {
    let r = await api(base, 'POST', '/api/roles', { cookie: OWNER, body: { role: 'manager', perm: 'reports', on: false } });
    assert.strictEqual(r.status, 200, JSON.stringify(r.json));
    const hidden = (await api(base, 'GET', '/api/state', { cookie: MGR })).json;
    assert.strictEqual(hidden.costHidden, true);
    assert.strictEqual(hidden.trial, null);
    for (const k of Object.keys(hidden.stock)) assert.deepStrictEqual(Object.keys(hidden.stock[k]), ['qty']);
    assert.ok(!hidden.docs.some((d) => 'costBase' in d || 'cogsBase' in d || 'grossProfitBase' in d));
    assert.ok(!hidden.docs.some((d) => (d.lines || []).some((l) => 'costBase' in l)));
    assert.ok(!hidden.entries.some((e) => e.lines.some((l) => l.account === 'inventory' || l.account === 'cogs')));
    assert.ok(!hidden.contracts.some((c) => 'profitPct' in c));
    // الأرصدة النقدية والذمم تبقى ظاهرة لأنها لا تكشف تكلفة
    assert.ok(hidden.entries.some((e) => e.lines.some((l) => l.account.startsWith('cash.'))));
    // المالك يرى كل شيء دائماً
    const full = (await api(base, 'GET', '/api/state', { cookie: OWNER })).json;
    assert.strictEqual(full.costHidden, undefined);
    assert.ok(full.trial && full.trial.balanced);
    r = await api(base, 'POST', '/api/roles', { cookie: OWNER, body: { role: 'manager', perm: 'reports', on: true } });
    assert.strictEqual(r.status, 200);
    // حتى مع صلاحية التقارير يبقى المدير بلا تكاليف: الملكية وحدها تكشفها
    const restored = (await api(base, 'GET', '/api/state', { cookie: MGR })).json;
    assert.strictEqual(restored.costHidden, true);
    assert.strictEqual(restored.trial, null);
  });

  // ---- تحويل الصندوق إلى المالك وذمم الطرف على الخادم ----
  await check('owner cash withdrawal is owner-only and cannot exceed the cash balance', async () => {
    let r = await api(base, 'POST', '/api/op/withdraw.owner', { cookie: ACC, body: { date: '2026-12-30', amount: '1', currency: 'YER' } });
    assert.strictEqual(r.status, 403);
    r = await api(base, 'POST', '/api/op/withdraw.owner', { cookie: OWNER, body: { date: '2026-12-30', amount: '999999999', currency: 'YER' } });
    assert.strictEqual(r.status, 422);
    assert.match(r.json.error, /الصندوق لا يكفي/);
  });
  await check('debt adjustment rejects an unknown adjustment type', async () => {
    const r = await api(base, 'POST', '/api/op/debt.adjust', { cookie: OWNER, body: { kind: 'AR', party: 'م', type: 'نوع-غير-موجود', date: '2026-12-30', currency: 'YER', amount: '5' } });
    assert.strictEqual(r.status, 422);
  });

  // ---- الخروج والإقفال بعد التوقف ----
  await check('account locks after five wrong passwords, even for the right password', async () => {
    const users = (await api(base, 'GET', '/api/users', { cookie: OWNER })).json.users;
    const acc = users.find((u) => u.role === 'accountant');
    for (let i = 0; i < 5; i++) await api(base, 'POST', '/api/login', { body: { id: acc.id, password: 'bad-password-xx' } });
    const r = await api(base, 'POST', '/api/login', { body: { id: acc.id, password: ACC_PW } });
    assert.strictEqual(r.status, 423);
    assert.ok(r.headers.get('retry-after'));
  });
  await check('logout revokes the session on the server', async () => {
    const r = await api(base, 'POST', '/api/login', { body: { id: 'owner', password: OWNER_PW } });
    const tok = cookieFrom(r.setCookie);
    assert.strictEqual((await api(base, 'GET', '/api/me', { cookie: tok })).status, 200);
    await api(base, 'POST', '/api/logout', { cookie: tok });
    assert.strictEqual((await api(base, 'GET', '/api/me', { cookie: tok })).status, 401);
    assert.strictEqual((await api(base, 'GET', '/api/me', { cookie: OWNER })).status, 200);
  });
  await check('security headers are present on API responses', async () => {
    const r = await api(base, 'GET', '/api/me', { cookie: OWNER });
    assert.strictEqual(r.headers.get('x-content-type-options'), 'nosniff');
    assert.strictEqual(r.headers.get('x-frame-options'), 'DENY');
    assert.match(r.headers.get('cache-control'), /no-store/);
  });

  // ---- بقاء البيانات بعد إعادة التشغيل ----
  const beforeRestart = loadState(D);
  const snap = {
    entries: beforeRestart.book.entries.length, docs: beforeRestart.book.docs.length,
    stockA: beforeRestart.stock.A, bal: ERP.cashBal(beforeRestart.book, 'SAR'), closed: beforeRestart.book.closedThrough,
  };
  await new Promise((r) => srv.close(r));
  D.close();
  D = db.open(file);
  srv = createApp({ db: D, iters: 2000 });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base2 = 'http://127.0.0.1:' + srv.address().port;
  await check('after restart the books, stock, documents and closures are identical', async () => {
    const after = loadState(D);
    assert.strictEqual(after.book.entries.length, snap.entries);
    assert.strictEqual(after.book.docs.length, snap.docs);
    assert.deepStrictEqual(after.stock.A, snap.stockA);
    assert.strictEqual(ERP.cashBal(after.book, 'SAR'), snap.bal);
    assert.strictEqual(after.book.closedThrough, snap.closed);
    assert.ok(ERP.trialBalance(after.book).balanced);
    const r = await api(base2, 'POST', '/api/login', { body: { id: 'owner', password: OWNER_PW } });
    assert.strictEqual(r.status, 200);
  });

  await new Promise((r) => srv.close(r));
  D.close();
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(`\nALL SERVER CHECKS PASSED (${n})`);
}

main().catch((e) => { console.error('FAILED:', e.message); process.exit(1); });
