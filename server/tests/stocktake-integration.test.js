'use strict';
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawnSync } = require('child_process');
const db = require('../db.js');
const { createApp } = require('../app.js');

const CLI = path.join(__dirname, '..', 'cli.js');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'albait-stk-'));
const file = path.join(dir, 'stk.sqlite');
const OWNER_PW = 'owner-pass-12345';
const MGR_PW = 'manager-pass-1';
const ACC_PW = 'accountant-pass-1';

async function api(base, method, p, { cookie, body } = {}) {
  const headers = {};
  if (cookie) headers.cookie = cookie;
  let payload;
  if (body !== undefined) { headers['content-type'] = 'application/json'; payload = JSON.stringify(body); }
  const r = await fetch(base + p, { method, headers, body: payload });
  const text = await r.text();
  let json = null;
  try { json = JSON.parse(text); } catch (_) {}
  return { status: r.status, json, setCookie: r.headers.get('set-cookie') || '' };
}
const cookieFrom = (sc) => sc.split(';')[0];

(async () => {
  const init = spawnSync(process.execPath, [CLI, 'init', '--db', file], {
    env: { ...process.env, ALBAIT_OWNER_PASSWORD: OWNER_PW }, encoding: 'utf8',
  });
  assert.strictEqual(init.status, 0, init.stderr + init.stdout);

  const D = db.open(file);
  const srv = createApp({ db: D, iters: 2000 });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;

  const owner = cookieFrom((await api(base, 'POST', '/api/login', { body: { id: 'owner', password: OWNER_PW } })).setCookie);

  const mk = await api(base, 'POST', '/api/users', { cookie: owner, body: { name: 'المدير', role: 'manager', password: MGR_PW } });
  assert.strictEqual(mk.status, 200, 'إنشاء المدير: ' + mk.status);
  const mgrId = mk.json.result.id;
  const mgr = cookieFrom((await api(base, 'POST', '/api/login', { body: { id: mgrId, password: MGR_PW } })).setCookie);

  const ak = await api(base, 'POST', '/api/users', { cookie: owner, body: { name: 'المحاسب', role: 'accountant', password: ACC_PW } });
  assert.strictEqual(ak.status, 200, 'إنشاء المحاسب: ' + ak.status);
  const accId = ak.json.result.id;
  const acc = cookieFrom((await api(base, 'POST', '/api/login', { body: { id: accId, password: ACC_PW } })).setCookie);

  await api(base, 'POST', '/api/op/warehouse.add', { cookie: owner, body: { code: 'main2', name: 'مستودع' } });
  await api(base, 'POST', '/api/op/item.add', { cookie: owner, body: { code: 'Z1', name: 'صنف', barcode: '' } });
  D.prepare("INSERT INTO warehouse_stock (warehouse_id, item, qty, value) VALUES ('main','Z1',5,500)").run();

  // 1) المدير ينشئ الجرد عبر الخادم
  const c = await api(base, 'POST', '/api/op/stocktake.create', { cookie: mgr, body: { warehouse: 'main', lines: [{ item: 'Z1', counted: 5 }] } });
  assert.strictEqual(c.status, 200, 'المدير ينشئ الجرد: ' + c.status + ' ' + JSON.stringify(c.json));
  const stkId = c.json.result.id;

  // 2) المدير لا يعتمد الجرد
  const a1 = await api(base, 'POST', '/api/op/stocktake.approve', { cookie: mgr, body: { id: stkId } });
  assert.strictEqual(a1.status, 403, 'المدير لا يعتمد الجرد: ' + a1.status);

  // 3) المحاسب يعتمد الجرد
  const a2 = await api(base, 'POST', '/api/op/stocktake.approve', { cookie: acc, body: { id: stkId } });
  assert.strictEqual(a2.status, 200, 'المحاسب يعتمد الجرد: ' + a2.status + ' ' + JSON.stringify(a2.json));

  // 4) المالك يسحب صلاحية الجرد من المدير، فيُرفض الإنشاء ويُسجَّل الرفض
  const rv = await api(base, 'POST', '/api/roles', { cookie: owner, body: { role: 'manager', perm: 'stocktake', on: false } });
  assert.strictEqual(rv.status, 200, 'سحب الصلاحية: ' + rv.status + ' ' + JSON.stringify(rv.json));
  const c2 = await api(base, 'POST', '/api/op/stocktake.create', { cookie: mgr, body: { warehouse: 'main', lines: [{ item: 'Z1', counted: 3 }] } });
  assert.strictEqual(c2.status, 403, 'بعد السحب يُرفض الإنشاء: ' + c2.status);
  const logRows = D.prepare("SELECT status FROM audit_log WHERE action = 'stocktake.create' ORDER BY seq DESC LIMIT 1").get();
  assert.match(logRows.status, /مرفوضة/, 'الرفض يُسجَّل في التدقيق');

  // 5) الصلاحية المقفلة لا تُمنح للمدير
  const lk = await api(base, 'POST', '/api/roles', { cookie: owner, body: { role: 'manager', perm: 'roles', on: true } });
  assert.strictEqual(lk.status, 422, 'الصلاحية المقفلة لا تُمنح');

  srv.close();
  D.close();
  console.log('STOCKTAKE INTEGRATION CHECKS PASSED');
})().catch((e) => { console.error(e); process.exit(1); });
