'use strict';
const assert = require('assert');
const ERP = require('../lib/erp-core.js');
const ctx = { book: ERP.createBook(), stock: ERP.createStock(), ledger: { moves: [] }, rates: [],
  warehouseStocks: { main: {}, branch: {} } };
ERP.purchase(ctx, { id:'WP1', date:'2026-12-01', party:'Supplier', currency:'YER', warehouse:'main',
  lines:[{item:'A',qty:10,unitPrice:'100'}], paid:'0' });
// نقل خمس قطع مع قيمتها الدفترية كما تفعل واجهة التحويل.
const a = ctx.warehouseStocks.main.A, cost = Math.round(a.value * 5 / a.qty);
a.qty -= 5; a.value -= cost;
ctx.warehouseStocks.branch.A = { qty:5, value:cost };
const d = ERP.sale(ctx, { id:'WS1', date:'2026-12-02', party:'Customer', currency:'YER', saleType:'cash',
  lines:[{item:'A',qty:2,unitPrice:'200',warehouse:'main'},{item:'A',qty:3,unitPrice:'200',warehouse:'branch'}] });
assert.strictEqual(d.lines.length, 2);
assert.deepStrictEqual(d.lines.map(x=>x.warehouse), ['main','branch']);
assert.strictEqual(ctx.warehouseStocks.main.A.qty, 3);
assert.strictEqual(ctx.warehouseStocks.branch.A.qty, 2);
assert.strictEqual(ctx.stock.A.qty, 5);
assert.strictEqual(ctx.stock.A.value, ctx.warehouseStocks.main.A.value + ctx.warehouseStocks.branch.A.value);
// المرتجع يعيد كل صنف إلى المستودع الأصلي.
ERP.saleReturn(ctx, { id:'WSR1', origin:'WS1', date:'2026-12-03', lines:[
  {item:'A',qty:1,warehouse:'main'},{item:'A',qty:1,warehouse:'branch'}], refund:'400' });
assert.strictEqual(ctx.warehouseStocks.main.A.qty, 4);
assert.strictEqual(ctx.warehouseStocks.branch.A.qty, 3);
assert.strictEqual(ctx.stock.A.qty, 7);
assert.strictEqual(ERP.trialBalance(ctx.book).balanced, true);
console.log('PASS multi-warehouse sale, per-warehouse weighted cost, aggregate stock and return routing');
// مرتجع المشتريات يخرج من المستودع الذي استقبل الفاتورة.
const c2 = { book: ERP.createBook(), stock: ERP.createStock(), ledger: { moves: [] }, rates: [],
  warehouseStocks: { main: {}, branch: {} } };
ERP.purchase(c2, { id:'WP2', date:'2026-12-01', party:'Supplier2', currency:'YER', warehouse:'branch',
  lines:[{item:'B',qty:4,unitPrice:'50'}], paid:'0' });
ERP.purchaseReturn(c2, { id:'WPR1', origin:'WP2', date:'2026-12-02', lines:[{item:'B',qty:1,warehouse:'branch'}], refund:'0' });
assert.strictEqual(c2.warehouseStocks.branch.B.qty, 3);
assert.strictEqual(c2.stock.B.qty, 3);
assert.strictEqual(c2.warehouseStocks.main.B, undefined);
assert.strictEqual(ERP.trialBalance(c2.book).balanced, true);
console.log('PASS purchase return reduces the receiving warehouse only');

// فاتورة شراء واحدة تستقبل أسطرها في مستودعات مختلفة، مع حفظ المستودع على كل سطر.
const c3 = { book: ERP.createBook(), stock: ERP.createStock(), ledger: { moves: [] }, rates: [],
  warehouseStocks: { main: {}, branch: {} } };
const multiPurchase = ERP.purchase(c3, { id:'WP-MULTI', date:'2026-12-01', party:'Supplier3', currency:'YER', warehouse:'main',
  lines:[{item:'C',qty:3,unitPrice:'100',warehouse:'main'},{item:'D',qty:2,unitPrice:'200',warehouse:'branch'}], paid:'0' });
assert.deepStrictEqual(multiPurchase.lines.map(x=>x.warehouse), ['main','branch']);
assert.strictEqual(c3.warehouseStocks.main.C.qty, 3);
assert.strictEqual(c3.warehouseStocks.branch.D.qty, 2);
assert.strictEqual(c3.stock.C.qty, 3);
assert.strictEqual(c3.stock.D.qty, 2);
assert.strictEqual(ERP.trialBalance(c3.book).balanced, true);
assert.throws(() => ERP.purchase(c3, { id:'WP-BAD-WH', date:'2026-12-01', party:'Supplier3', currency:'YER', warehouse:'main',
  lines:[{item:'E',qty:1,unitPrice:'10',warehouse:'missing'}], paid:'0' }), /المستودع المحدد غير موجود/);
assert.strictEqual(c3.stock.E, undefined);
console.log('PASS multi-warehouse purchase invoice and unknown warehouse atomic rejection');

// المرتجع الجزئي لصنف واحد في فاتورة متعددة المستودعات يجب أن يخصم من المستودع المختار.
const c4 = { book: ERP.createBook(), stock: ERP.createStock(), ledger: { moves: [] }, rates: [],
  warehouseStocks: { main: {}, branch: {} } };
ERP.purchase(c4, { id:'WP-RET-MULTI', date:'2026-12-01', party:'Supplier4', currency:'YER', warehouse:'main',
  lines:[{item:'F',qty:2,unitPrice:'100',warehouse:'main'},{item:'F',qty:3,unitPrice:'100',warehouse:'branch'}], paid:'0' });
ERP.purchaseReturn(c4, { id:'WPR-MULTI', origin:'WP-RET-MULTI', date:'2026-12-02',
  lines:[{item:'F',qty:2,warehouse:'branch'}], refund:'0' });
assert.strictEqual(c4.warehouseStocks.main.F.qty, 2);
assert.strictEqual(c4.warehouseStocks.branch.F.qty, 1);
assert.strictEqual(c4.stock.F.qty, 3);
assert.strictEqual(ERP.trialBalance(c4.book).balanced, true);
console.log('PASS purchase return from one of multiple receiving warehouses is routed correctly');
