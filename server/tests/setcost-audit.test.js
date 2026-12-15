'use strict';
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawnSync } = require('child_process');
const db = require('../db.js');
const { createApp } = require('../app.js');

const CLI = path.join(__dirname, '..', 'cli.js');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'albait-sc-'));
const file = path.join(dir, 'sc.sqlite');
const OWNER_PW = 'owner-pass-12345';
const ACC_PW = 'accountant-pass-1';
const MGR_PW = 'manager-pass-1';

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
  const ak = await api(base, 'POST', '/api/users', { cookie: owner, body: { name: 'المحاسب', role: 'accountant', password: ACC_PW } });
  assert.strictEqual(ak.status, 200);
  const acc = cookieFrom((await api(base, 'POST', '/api/login', { body: { id: ak.json.result.id, password: ACC_PW } })).setCookie);
  const mk = await api(base, 'POST', '/api/users', { cookie: owner, body: { name: 'المدير', role: 'manager', password: MGR_PW } });
  assert.strictEqual(mk.status, 200);
  const mgr = cookieFrom((await api(base, 'POST', '/api/login', { body: { id: mk.json.result.id, password: MGR_PW } })).setCookie);

  await api(base, 'POST', '/api/op/item.add', { cookie: owner, body: { code: 'Z9', name: 'صنف', barcode: '' } });
  const c = await api(base, 'POST', '/api/op/stocktake.create', { cookie: acc, body: { warehouse: 'main', lines: [{ item: 'Z9', counted: 2 }] } });
  assert.strictEqual(c.status, 200, 'إنشاء الجرد: ' + c.status + ' ' + JSON.stringify(c.json));
  const stkId = c.json.result.id;
  assert.strictEqual(c.json.result.status, 'review', 'الزيادة لصنف رصيده صفر تُحال للمراجعة');

  const s1 = await api(base, 'POST', '/api/op/stocktake.setCost', { cookie: acc, body: { id: stkId, item: 'Z9', unitCost: 700 } });
  assert.strictEqual(s1.status, 200, 'إدخال التكلفة: ' + s1.status + ' ' + JSON.stringify(s1.json));
  assert.strictEqual('unitCost' in s1.json.result, false, 'التكلفة لا تُعاد في الاستجابة');

  const s2 = await api(base, 'POST', '/api/op/stocktake.setCost', { cookie: acc, body: { id: stkId, item: 'Z9', unitCost: 900 } });
  assert.ok(s2.status === 409 || s2.status === 422, 'التعديل بعد الحفظ يُرفض: ' + s2.status);

  const logOk = D.prepare("SELECT status FROM audit_log WHERE action = 'stocktake.setCost' AND status = 'معتمدة' ORDER BY seq DESC LIMIT 1").get();
  assert.ok(logOk, 'إدخال التكلفة الناجح يُسجَّل معتمداً في التدقيق');
  const logBad = D.prepare("SELECT status FROM audit_log WHERE action = 'stocktake.setCost' AND status LIKE 'مرفوضة%' ORDER BY seq DESC LIMIT 1").get();
  assert.ok(logBad, 'التعديل المرفوض يُسجَّل مرفوضاً في التدقيق');

  const ms = await api(base, 'GET', '/api/state', { cookie: mgr });
  assert.strictEqual(ms.status, 200);
  assert.ok(!JSON.stringify(ms.json).includes('"unitCost"'), 'المدير لا يرى unitCost');

  srv.close();
  D.close();
  console.log('SETCOST AUDIT CHECKS PASSED');
})().catch((e) => { console.error(e); process.exit(1); });
