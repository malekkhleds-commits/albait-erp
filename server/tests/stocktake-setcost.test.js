'use strict';
const assert = require('node:assert/strict');
const D = require('../db.js');
const { loadState } = require('../store.js');
const { OPS } = require('../ops.js');

const db = D.open(':memory:');
D.migrate(db);
const S = loadState(db);
const owner = { id: 'owner', name: 'المالك', role: 'owner' };
const acc = { id: 'a1', name: 'المحاسب', role: 'accountant' };
S.items.Z2 = { code: 'Z2', name: 'صنف 2', barcode: '' };
S.items.Z4 = { code: 'Z4', name: 'صنف 4', barcode: '' };
const c = OPS['stocktake.create'].fn(S, { warehouse: 'main', lines: [{ item: 'Z2', counted: 1 }, { item: 'Z4', counted: 1 }] }, acc);
assert.equal(c.status, 'review');

const r = OPS['stocktake.setCost'].fn(S, { id: c.id, item: 'Z2', unitCost: 700 }, acc);
assert.equal(r.status, 'review');
assert.equal('unitCost' in r, false, 'التكلفة لا تُعاد في الاستجابة');
assert.equal(S.stocktakes.find((x) => x.id === c.id).lines[0].unitCost, 700);
assert.equal(S.stocktakes.find((x) => x.id === c.id).status, 'review', 'الإدخال لا يعتمد الجرد');

assert.throws(() => OPS['stocktake.setCost'].fn(S, { id: c.id, item: 'Z2', unitCost: 900 }, acc), /سبق إدخالها/);
assert.throws(() => OPS['stocktake.setCost'].fn(S, { id: c.id, item: 'Z4', unitCost: 0 }, acc), /لا يمكن أن تكون صفراً/);
assert.throws(() => OPS['stocktake.setCost'].fn(S, { id: c.id, item: 'Z4', unitCost: -5 }, acc), /عدداً صحيحاً غير سالب/);

S.items.Z3 = { code: 'Z3', name: 'صنف 3', barcode: '' };
assert.throws(() => OPS['stocktake.setCost'].fn(S, { id: c.id, item: 'Z3', unitCost: 100 }, acc), /ليس من أصناف المراجعة/);
assert.throws(() => OPS['stocktake.setCost'].fn(S, { id: 'STK-9999', item: 'Z2', unitCost: 100 }, acc), /غير موجود/);

const c2 = OPS['stocktake.create'].fn(S, { warehouse: 'main', lines: [{ item: 'Z2', counted: 1 }] }, acc);
S.stocktakes.find((x) => x.id === c2.id).status = 'pending';
assert.throws(() => OPS['stocktake.setCost'].fn(S, { id: c2.id, item: 'Z2', unitCost: 100 }, acc), /تُدخل التكلفة فقط/);

db.close();
console.log('STOCKTAKE SETCOST CHECKS PASSED');
