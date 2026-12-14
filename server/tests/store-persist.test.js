'use strict';
const assert = require('node:assert/strict');
const D = require('../db.js');
const { loadState, persist } = require('../store.js');

const db = D.open(':memory:');
D.migrate(db);
const S0 = loadState(db);
const main = S0.warehouses.find((w) => w.id === 'main');
assert.ok(main, 'المستودع الرئيسي يجب أن يوجد بعد migrate');

const hist = [
  { status: 'pending', by: 'owner', at: '2026-12-14T08:00:00Z', note: '' },
  { status: 'approved', by: 'manager', at: '2026-12-14T09:00:00Z', note: 'موافق' },
  { status: 'dispatched', by: 'accountant', at: '2026-12-14T10:00:00Z', note: '' },
  { status: 'received', by: 'manager', at: '2026-12-14T11:00:00Z', note: '' },
];

const S1 = {
  book: { entries: [], refs: new Set(), docs: [], closures: [], closedThrough: null },
  ledger: { moves: [] },
  stock: { Z1: { qty: 5, value: 500 } },
  items: {
    Z1: { code: 'Z1', name: 'صنف تجريبي 1', barcode: '' },
    Z2: { code: 'Z2', name: 'صنف تجريبي 2', barcode: '' },
  },
  rates: [],
  contracts: [],
  expCats: [],
  warehouses: [main, { id: 'east', name: 'مستودع الشرق', location: 'الفرع', active: true, createdAt: '2026-12-14T07:00:00Z', createdBy: 'owner' }],
  warehouseStocks: { main: { Z1: { qty: 3, value: 300 } }, east: { Z1: { qty: 2, value: 200 } } },
  warehouseRequests: [{
    id: 'REQ-1', date: '2026-12-14', item: 'Z1', qty: 2, from: 'main', to: 'east', status: 'received',
    requestedBy: 'owner', requestedAt: '2026-12-14T08:00:00Z',
    approvedBy: 'manager', approvedAt: '2026-12-14T09:00:00Z',
    dispatchedBy: 'accountant', dispatchedAt: '2026-12-14T10:00:00Z',
    receivedBy: 'manager', receivedAt: '2026-12-14T11:00:00Z',
    receivedQty: 2, costBase: 200, history: hist,
  }],
  transfers: [
    { id: 'TR-1', requestId: null, date: '2026-12-14', item: 'Z2', qty: 1, from: 'main', to: 'east', costBase: 100, status: 'received', by: 'owner', at: '2026-12-14T12:00:00Z' },
    { id: 'TR-2', requestId: 'REQ-1', date: '2026-12-14', item: 'Z1', qty: 2, from: 'main', to: 'east', costBase: 200, by: 'manager', at: '2026-12-14T11:00:00Z' },
  ],
  stocktakes: [{
    id: 'ST-1', date: '2026-12-14', warehouse: 'east', note: 'جرد تجريبي', status: 'pending', by: 'owner',
    createdAt: '2026-12-14T13:00:00Z', approvedBy: '', approvedAt: '', entry: null, gainBase: 0, lossBase: 0,
    lines: [{ item: 'Z1', expected: 2, counted: 3 }, { item: 'Z2', expected: 0, counted: 1 }],
  }],
};

persist(db, S0, S1);
const S2 = loadState(db);

// 1) الحفظ ثم إعادة التحميل
assert.equal(S2.warehouses.length, 2);
assert.equal(S2.warehouseStocks.main.Z1.qty, 3);
assert.equal(S2.warehouseStocks.east.Z1.qty, 2);
assert.equal(S2.warehouseRequests.length, 1);
assert.equal(S2.warehouseRequests[0].status, 'received');
assert.equal(S2.warehouseRequests[0].history.length, 4);
assert.equal(S2.transfers.length, 2);
assert.equal(S2.transfers.find((t) => t.id === 'TR-2').status, 'in_transit');
assert.equal(S2.stocktakes.length, 1);
assert.equal(S2.stocktakes[0].lines.length, 2);

// 2) إعادة الحفظ دون تغيير لا تكرر الصفوف
persist(db, S2, S2);
const count = (sql) => db.prepare(sql).get().n;
assert.equal(count('SELECT COUNT(*) n FROM warehouse_request_history'), 4);
assert.equal(count('SELECT COUNT(*) n FROM warehouse_transfers'), 2);
assert.equal(count('SELECT COUNT(*) n FROM stocktake_lines'), 2);
assert.equal(count('SELECT COUNT(*) n FROM warehouses'), 2);

// 3a) تعديل حدث سابق في التاريخ يُرفض
const S3 = loadState(db);
S3.warehouseRequests[0].history[0].note = 'تعديل';
assert.throws(() => persist(db, S2, S3), /لا يمكن تعديل حدث سابق/);

// 3b) تعديل سطر جرد محفوظ يُرفض
const S4 = loadState(db);
S4.stocktakes[0].lines[0].counted = 99;
assert.throws(() => persist(db, S2, S4), /لا يمكن تعديل تفاصيل جرد محفوظ/);

// 4) ترتيب أسطر الجرد المختلف لا يُعتبر تغييراً
const S5 = loadState(db);
S5.stocktakes[0].lines.reverse();
persist(db, S2, S5);

db.close();
console.log('STORE PERSIST CHECKS PASSED');
