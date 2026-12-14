'use strict';
const assert = require('node:assert/strict');
const D = require('../db.js');
const { loadState } = require('../store.js');
const { OPS } = require('../ops.js');

const db = D.open(':memory:');
D.migrate(db);
const S = loadState(db);
const user = { id: 'owner', name: 'المالك', role: 'owner' };

const r = OPS['warehouse.add'].fn(S, { code: 'east', name: 'مستودع الشرق', location: 'الفرع' }, user);
assert.equal(r.id, 'east');
const w = S.warehouses.find((x) => x.id === 'east');
assert.equal(w.active, true);
assert.equal(w.createdBy, 'المالك');
assert.ok(w.createdAt);
assert.deepEqual(S.warehouseStocks.east, {});

assert.throws(() => OPS['warehouse.add'].fn(S, { code: 'east', name: 'مكرر' }, user), /الرمز مستخدم/);
assert.throws(() => OPS['warehouse.add'].fn(S, { code: 'west', name: '   ' }, user), /اسم المستودع مطلوب/);

db.close();
console.log('WAREHOUSE ADD CHECKS PASSED');
