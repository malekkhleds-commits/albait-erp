'use strict';
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawnSync } = require('child_process');
const db = require('../db.js');
const { createApp } = require('../app.js');

const CLI = path.join(__dirname, '..', 'cli.js');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'albait-cost-'));
const file = path.join(dir, 'cost.sqlite');
const OWNER_PW = 'owner-pass-12345';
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

const COST_FIELDS = ['costBase', 'gainBase', 'lossBase'];
function findCostLeak(obj, where = '') {
  const leaks = [];
  if (Array.isArray(obj)) obj.forEach((x, i) => leaks.push(...findCostLeak(x, where + '[' + i + ']')));
  else if (obj && typeof obj === 'object') {
    for (const k of Object.keys(obj)) {
      if (COST_FIELDS.includes(k)) leaks.push(where + '.' + k);
      leaks.push(...findCostLeak(obj[k], where + '.' + k));
    }
  }
  return leaks;
}

(async () => {
  const init = spawnSync(process.execPath, [CLI, 'init', '--db', file], {
    env: { ...process.env, ALBAIT_OWNER_PASSWORD: OWNER_PW }, encoding: 'utf8',
  });
  assert.strictEqual(init.status, 0, init.stderr + init.stdout);

  const D = db.open(file);
  const srv = createApp({ db: D, iters: 2000 });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;

  const ownerCookie = cookieFrom((await api(base, 'POST', '/api/login', { body: { id: 'owner', password: OWNER_PW } })).setCookie);
  const mk = await api(base, 'POST', '/api/users', { cookie: ownerCookie, body: { id: 'mgr1', name: 'المدير', role: 'manager', password: MGR_PW } });
  assert.strictEqual(mk.status, 200, 'إنشاء المدير: ' + mk.status + ' ' + JSON.stringify(mk.json));
  const mgrId = mk.json.result.id;
  const ml = await api(base, 'POST', '/api/login', { body: { id: mgrId, password: MGR_PW } });
  assert.strictEqual(ml.status, 200, 'دخول المدير: ' + ml.status);
  const mgrCookie = cookieFrom(ml.setCookie);

  await api(base, 'POST', '/api/op/warehouse.add', { cookie: ownerCookie, body: { code: 'east', name: 'مستودع الشرق' } });
  await api(base, 'POST', '/api/op/item.add', { cookie: ownerCookie, body: { code: 'Z1', name: 'صنف', barcode: '' } });
  D.prepare("UPDATE warehouse_stock SET qty=qty WHERE 0").run();
  D.prepare("INSERT INTO warehouse_stock (warehouse_id, item, qty, value) VALUES ('main','Z1',5,500)").run();
  await api(base, 'POST', '/api/op/request.supply', { cookie: ownerCookie, body: { item: 'Z1', qty: 2, from: 'main', to: 'east' } });
  await api(base, 'POST', '/api/op/request.approve', { cookie: ownerCookie, body: { id: 'REQ-0001' } });
  await api(base, 'POST', '/api/op/request.dispatch', { cookie: ownerCookie, body: { id: 'REQ-0001' } });

  const ownerState = await api(base, 'GET', '/api/state', { cookie: ownerCookie });
  assert.ok(ownerState.json.transfers.length >= 1, 'المالك يجب أن يرى التحويل');
  assert.ok(findCostLeak(ownerState.json).length > 0, 'المالك يجب أن يرى التكاليف');

  const mgrState = await api(base, 'GET', '/api/state', { cookie: mgrCookie });
  const leaks = findCostLeak(mgrState.json);
  assert.deepStrictEqual(leaks, [], 'المدير لا يجب أن يرى أي تكلفة، وتسرّبت: ' + leaks.join(', '));
  assert.strictEqual(mgrState.json.costHidden, true);
  assert.ok(Array.isArray(mgrState.json.transfers), 'المدير يرى قائمة التحويلات بلا تكاليف');

  srv.close();
  D.close();
  console.log('COST HIDING CHECKS PASSED');
})().catch((e) => { console.error(e); process.exit(1); });
