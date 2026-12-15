'use strict';
const assert = require('node:assert/strict');
const D = require('../db.js');
const { loadState } = require('../store.js');
const { OPS } = require('../ops.js');

const db = D.open(':memory:');
D.migrate(db);
const S = loadState(db);
const user = { id: 'owner', name: 'المالك', role: 'owner' };
S.items.Z1 = { code: 'Z1', name: 'صنف تجريبي', barcode: '' };
OPS['warehouse.add'].fn(S, { code: 'east', name: 'مستودع الشرق' }, user);

const r = OPS['request.supply'].fn(S, { item: 'Z1', qty: 2, from: 'main', to: 'east' }, user);
assert.equal(r.id, 'REQ-0001');
const q = S.warehouseRequests[0];
assert.equal(q.status, 'pending');
assert.equal(q.history.length, 1);
assert.equal(q.history[0].status, 'pending');

assert.throws(() => OPS['request.supply'].fn(S, { item: 'Z1', qty: 1, from: 'main', to: 'main' }, user), /واحداً/);
assert.throws(() => OPS['request.supply'].fn(S, { item: 'Z1', qty: 0, from: 'main', to: 'east' }, user), /عدداً صحيحاً/);
assert.throws(() => OPS['request.supply'].fn(S, { item: 'NOPE', qty: 1, from: 'main', to: 'east' }, user), /الصنف غير موجود/);
assert.throws(() => OPS['request.supply'].fn(S, { item: 'Z1', qty: 1, from: 'main', to: 'ghost' }, user), /غير موجود/);

db.close();
console.log('REQUEST SUPPLY CHECKS PASSED');
