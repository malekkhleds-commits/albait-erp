'use strict';
const assert = require('node:assert/strict');
const D = require('../db.js');
const { loadState, persist } = require('../store.js');

const db = D.open(':memory:');
D.migrate(db);
const S0 = loadState(db);
S0.items.Z1 = { code: 'Z1', name: 'صنف', barcode: '' };
db.prepare("INSERT INTO items (code, name, barcode) VALUES ('Z1','صنف','')").run();
const S1 = loadState(db);
S1.items.Z1 = { code: 'Z1', name: 'صنف', barcode: '' };
S1.stocktakes.push({ id: 'ST-1', date: '2026-12-14', warehouse: 'main', note: '', status: 'review', by: 'owner',
  createdAt: '2026-12-14T00:00:00Z', approvedBy: '', approvedAt: '', entry: null, gainBase: 0, lossBase: 0,
  lines: [{ item: 'Z1', expected: 0, counted: 2, unitCost: null }] });
persist(db, S0, S1);

const S2 = loadState(db);
assert.equal(S2.stocktakes[0].lines[0].unitCost, null);

const S3 = loadState(db);
S3.stocktakes[0].lines[0].unitCost = 500;
persist(db, S2, S3);
const S4 = loadState(db);
assert.equal(S4.stocktakes[0].lines[0].unitCost, 500, 'التكلفة الأولى تُحفظ');

const S5 = loadState(db);
S5.stocktakes[0].lines[0].unitCost = 900;
assert.throws(() => persist(db, S4, S5), /لا يمكن تعديل تفاصيل جرد محفوظ/, 'تغيير التكلفة بعد حفظها يُرفض');

db.close();
console.log('FIRST COST CHECKS PASSED');
