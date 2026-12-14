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

OPS['request.supply'].fn(S, { item: 'Z1', qty: 2, from: 'main', to: 'east' }, owner);
OPS['request.approve'].fn(S, { id: 'REQ-0001' }, mgr);
const r = OPS['request.dispatch'].fn(S, { id: 'REQ-0001' }, mgr);
assert.equal(r.status, 'dispatched');
assert.equal('costBase' in r, false, 'التكلفة لا تُعاد في الاستجابة');
assert.deepEqual(S.warehouseStocks.main.Z1, { qty: 3, value: 300 });
const q = S.warehouseRequests[0];
assert.equal(q.status, 'dispatched');
assert.equal(q.costBase, 200);
assert.equal(q.history.length, 3);
assert.equal(q.history[2].status, 'dispatched');
const t = S.transfers[0];
assert.equal(t.requestId, 'REQ-0001');
assert.equal(t.status, 'in_transit');
assert.equal(t.costBase, 200);
assert.equal(t.qty, 2);

assert.throws(() => OPS['request.dispatch'].fn(S, { id: 'REQ-0001' }, mgr), /لا يمكن صرف/);

OPS['request.supply'].fn(S, { item: 'Z1', qty: 10, from: 'main', to: 'east' }, owner);
OPS['request.approve'].fn(S, { id: 'REQ-0002' }, mgr);
assert.throws(() => OPS['request.dispatch'].fn(S, { id: 'REQ-0002' }, mgr), /الكمية غير متوفرة/);
assert.deepEqual(S.warehouseStocks.main.Z1, { qty: 3, value: 300 });
assert.equal(S.warehouseRequests[1].status, 'approved');

db.close();
console.log('REQUEST DISPATCH CHECKS PASSED');
