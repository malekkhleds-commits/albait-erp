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
S.items.Z1 = { code: 'Z1', name: 'صنف 1', barcode: '' };
S.items.Z2 = { code: 'Z2', name: 'صنف 2', barcode: '' };
S.warehouseStocks.main.Z1 = { qty: 3, value: 300 };

const c1 = OPS['stocktake.create'].fn(S, { warehouse: 'main', lines: [{ item: 'Z1', counted: 3 }] }, acc);
assert.equal(c1.status, 'pending');
const s1 = S.stocktakes.find((x) => x.id === c1.id);
assert.equal(s1.lines[0].expected, 3, 'المتوقع يحسبه الخادم من الرصيد');
assert.equal(s1.gainBase, 0);
assert.equal(s1.lossBase, 0);
assert.equal(s1.entry, null);

const a1 = OPS['stocktake.approve'].fn(S, { id: c1.id }, acc);
assert.equal(a1.status, 'approved');
assert.equal(s1.approvedBy, 'المحاسب');
assert.throws(() => OPS['stocktake.approve'].fn(S, { id: c1.id }, acc), /لا يمكن اعتماد/);

const cd = OPS['stocktake.create'].fn(S, { warehouse: 'main', lines: [{ item: 'Z1', counted: 2 }] }, acc);
assert.throws(() => OPS['stocktake.approve'].fn(S, { id: cd.id }, acc), /1 سطراً به فرق/);
assert.equal(S.stocktakes.find((x) => x.id === cd.id).status, 'pending', 'الجرد ذو الفرق يبقى معلقاً');

const c2 = OPS['stocktake.create'].fn(S, { warehouse: 'main', lines: [{ item: 'Z2', counted: 1 }] }, acc);
assert.equal(c2.status, 'review');
assert.throws(() => OPS['stocktake.approve'].fn(S, { id: c2.id }, owner), /المحاسبية/);
assert.equal(S.stocktakes.find((x) => x.id === c2.id).status, 'review');
assert.deepEqual(S.stocktakes.find((x) => x.id === c2.id).reviewItems, ['Z2']);
assert.throws(() => OPS['stocktake.approve'].fn(S, { id: c2.id }, owner), /Z2/);

assert.throws(() => OPS['stocktake.create'].fn(S, { warehouse: 'main', lines: [{ item: 'Z1', counted: 1 }, { item: 'Z1', counted: 2 }] }, acc), /مكرر/);
assert.throws(() => OPS['stocktake.create'].fn(S, { warehouse: 'main', lines: [{ item: 'Z1', counted: -1 }] }, acc), /عدداً صحيحاً غير سالب/);
assert.throws(() => OPS['stocktake.create'].fn(S, { warehouse: 'ghost', lines: [{ item: 'Z1', counted: 1 }] }, acc), /المستودع غير موجود/);
assert.throws(() => OPS['stocktake.create'].fn(S, { warehouse: 'main', lines: [] }, acc), /سطراً واحداً/);

assert.deepEqual(S.warehouseStocks.main.Z1, { qty: 3, value: 300 }, 'الجرد لا يغيّر الأرصدة في هذه المرحلة');
assert.equal(S.stocktakes.length, 3, 'الرفض لا يُنشئ جرداً');

db.close();
console.log('STOCKTAKE CHECKS PASSED');
