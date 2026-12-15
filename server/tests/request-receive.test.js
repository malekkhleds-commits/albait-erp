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
OPS['request.dispatch'].fn(S, { id: 'REQ-0001' }, mgr);

const r = OPS['request.receive'].fn(S, { id: 'REQ-0001', receivedQty: 1 }, mgr);
assert.equal(r.status, 'received');
assert.equal(r.shortage, 1);
const q = S.warehouseRequests[0];
assert.equal(q.status, 'received');
assert.equal(q.receivedQty, 1);
assert.equal(q.history.at(-1).status, 'received');
assert.match(q.history.at(-1).note, /نقص: 1/);
assert.deepEqual(S.warehouseStocks.east.Z1, { qty: 1, value: 100 });
assert.equal(S.transfers.find((t) => t.requestId === 'REQ-0001').status, 'received');

assert.throws(() => OPS['request.receive'].fn(S, { id: 'REQ-0001', receivedQty: 1 }, mgr), /لا يمكن استلام/);

OPS['request.supply'].fn(S, { item: 'Z1', qty: 1, from: 'main', to: 'east' }, owner);
OPS['request.approve'].fn(S, { id: 'REQ-0002' }, mgr);
OPS['request.dispatch'].fn(S, { id: 'REQ-0002' }, mgr);
assert.throws(() => OPS['request.receive'].fn(S, { id: 'REQ-0002', receivedQty: 2 }, mgr), /لا يمكن أن تتجاوز/);
assert.throws(() => OPS['request.receive'].fn(S, { id: 'REQ-0002', receivedQty: -1 }, mgr), /عدداً صحيحاً غير سالب/);
assert.equal(S.warehouseRequests[1].status, 'dispatched');

OPS['request.receive'].fn(S, { id: 'REQ-0002', receivedQty: 1 }, mgr);
assert.equal(S.warehouseRequests[1].history.at(-1).note, '');

db.close();
console.log('REQUEST RECEIVE CHECKS PASSED');
