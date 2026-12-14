'use strict';
const assert = require('node:assert/strict');
const D = require('../db.js');
const { loadState } = require('../store.js');
const { OPS } = require('../ops.js');

const db = D.open(':memory:');
D.migrate(db);
const S = loadState(db);
const owner = { id: 'owner', name: 'المالك', role: 'owner' };
const mgr = { id: 'm1', name: 'المدير', role: 'manager' };
S.items.Z1 = { code: 'Z1', name: 'صنف تجريبي', barcode: '' };
OPS['warehouse.add'].fn(S, { code: 'east', name: 'مستودع الشرق' }, owner);
S.warehouseStocks.main.Z1 = { qty: 5, value: 500 };

const r = OPS['transfer.direct'].fn(S, { item: 'Z1', qty: 2, from: 'main', to: 'east' }, mgr);
assert.equal(r.status, 'received');
assert.equal('costBase' in r, false, 'التكلفة لا تُعاد في الاستجابة');
assert.deepEqual(S.warehouseStocks.main.Z1, { qty: 3, value: 300 });
assert.deepEqual(S.warehouseStocks.east.Z1, { qty: 2, value: 200 });
const t = S.transfers[0];
assert.equal(t.requestId, null);
assert.equal(t.status, 'received');
assert.equal(t.costBase, 200);

assert.throws(() => OPS['transfer.direct'].fn(S, { item: 'Z1', qty: 1, from: 'east', to: 'east' }, mgr), /واحداً/);
assert.throws(() => OPS['transfer.direct'].fn(S, { item: 'Z1', qty: 0, from: 'main', to: 'east' }, mgr), /عدداً صحيحاً/);
assert.throws(() => OPS['transfer.direct'].fn(S, { item: 'NOPE', qty: 1, from: 'main', to: 'east' }, mgr), /الصنف غير موجود/);
assert.throws(() => OPS['transfer.direct'].fn(S, { item: 'Z1', qty: 1, from: 'main', to: 'ghost' }, mgr), /غير موجود/);
assert.throws(() => OPS['transfer.direct'].fn(S, { item: 'Z1', qty: 99, from: 'main', to: 'east' }, mgr), /الكمية غير متوفرة/);
assert.deepEqual(S.warehouseStocks.main.Z1, { qty: 3, value: 300 });
assert.equal(S.transfers.length, 1, 'الرفض لا يُنشئ تحويلاً');

db.close();
console.log('TRANSFER DIRECT CHECKS PASSED');
