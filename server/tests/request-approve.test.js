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
OPS['request.supply'].fn(S, { item: 'Z1', qty: 2, from: 'main', to: 'east' }, owner);

OPS['request.approve'].fn(S, { id: 'REQ-0001' }, mgr);
const q = S.warehouseRequests[0];
assert.equal(q.status, 'approved');
assert.equal(q.approvedBy, 'المدير');
assert.equal(q.history.length, 2);
assert.equal(q.history[0].status, 'pending');
assert.equal(q.history[1].status, 'approved');

assert.throws(() => OPS['request.approve'].fn(S, { id: 'REQ-0001' }, mgr), /لا يمكن اعتماد/);
assert.throws(() => OPS['request.approve'].fn(S, { id: 'REQ-9999' }, mgr), /غير موجود/);

db.close();
console.log('REQUEST APPROVE CHECKS PASSED');
