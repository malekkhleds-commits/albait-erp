// وحدات الكميات: إعداد عام من الإعدادات، وتخصيص للصنف يتقدم عليه، والشراء بأي وحدة معرّفة، وإزالة زر طباعة الصفحة.
'use strict';
const assert = require('assert');
const { build } = require('./harness.js');
let pass = 0; const fails = [];
function t(name, fn) { try { fn(); pass++; console.log('PASS', name); } catch (e) { fails.push(name); console.log('FAIL', name, '\n    ', e.message); } }
function fresh() { const h = build(); h.run('seedData()'); h.run("ST.me = 'u1'"); return h; }
const stock = (h, k) => h.run(`ST.stock[${JSON.stringify(k)}] ? ST.stock[${JSON.stringify(k)}].qty : 0`);

t('default settings define شدة and كرتون with no count yet, and حبة is always the base', () => {
  const h = fresh();
  assert.strictEqual(h.run('JSON.stringify(unitList())'), '["حبة","شدة","كرتون"]');
  assert.strictEqual(h.run("unitFactor('A','كرتون')"), 0, 'not set = refused');
});


t('dozen is always 12 and shadda/carton require item-specific factors', () => {
  const h = fresh();
  assert.strictEqual(h.run("unitFactor('A','درزن')"), 12);
  h.run("addUnit({ n: { value: 'درزن' }, v: { value: '10' } })");
  assert.strictEqual(h.run("unitFactor('A','درزن')"), 12, 'dozen cannot be redefined');
  assert.strictEqual(h.run("unitFactor('A','شدة')"), 0);
  h.run("setUnit({ n: { value: 'شدة' }, v: { value: '8' } })");
  assert.strictEqual(h.run("unitFactor('A','شدة')"), 0, 'global shadda factor is not used');
  h.run("ST.items.A.packs={شدة:7,كرتون:18}");
  assert.strictEqual(h.run("unitFactor('A','شدة')"), 7);
  assert.strictEqual(h.run("unitFactor('A','كرتون')"), 18);
});

t('owner adds a new unit (علبة = 6) and it is available everywhere', () => {
  const h = fresh();
  h.run("addUnit({ n: { value: 'علبة' }, v: { value: '6' } })");
  assert.ok(h.run('unitList()').includes('علبة'));
  assert.strictEqual(h.run("unitFactor('B','علبة')"), 6, 'global applies to items without override');
  assert.ok(h.run('unitOpts()').includes('<option>علبة</option>'), 'appears in unit selectors');
});

t('item override wins over the global unit count', () => {
  const h = fresh();
  h.run("setUnit({ n: { value: 'شدة' }, v: { value: '4' } })");
  h.run("ST.items.A.packs = { شدة: 8 }");
  assert.strictEqual(h.run("unitFactor('A','شدة')"), 8);
  assert.strictEqual(h.run("unitFactor('B','شدة')"), 0, 'each item must have its own shadda factor');
  h.run("ST.items.B.packs={شدة:4}");
  assert.strictEqual(h.run("unitFactor('B','شدة')"), 4);
});

t('purchase in a new unit adds pieces to stock', () => {
  const h = fresh();
  h.run("addUnit({ n: { value: 'علبة' }, v: { value: '6' } })");
  const before = stock(h, 'B');
  h.run("readPurchLines = function () { return [{ item: 'B', unit: 'علبة', qty: 3, unitPrice: '60' }]; }");
  assert.notStrictEqual(h.run("addPurchase({ c: { value: 'SAR' }, p: { value: 'مورد' }, d: { value: '2026-12-01' }, dis: { value: '0' }, ex: { value: '0' }, pd: { value: '0' } })"), false);
  assert.strictEqual(stock(h, 'B') - before, 18, '3 علبة × 6 حبات');
});

t('unit with no count is refused with a clear message, nothing changes', () => {
  const h = fresh();
  const before = stock(h, 'A');
  h.run("readPurchLines = function () { return [{ item: 'A', unit: 'كرتون', qty: 1, unitPrice: '120' }]; }");
  assert.strictEqual(h.run("addPurchase({ c: { value: 'SAR' }, p: { value: 'مورد' }, d: { value: '2026-12-01' }, dis: { value: '0' }, ex: { value: '0' }, pd: { value: '0' } })"), false);
  assert.strictEqual(stock(h, 'A'), before);
  assert.ok(h.run("ST.audit.some(function (a) { return String(a.status).indexOf('لم يُحدَّد عدد الحبات') >= 0; })"));
});

t('deleting a unit keeps the item overrides untouched', () => {
  const h = fresh();
  h.run("addUnit({ n: { value: 'علبة' }, v: { value: '6' } })");
  h.run("ST.items.B.packs = { علبة: 12 }");
  h.run("confirm = function () { return true; }; delUnit('علبة')");
  assert.ok(!h.run('unitList()').includes('علبة'));
  assert.strictEqual(h.run('ST.items.B.packs.علبة'), 12, 'item override stays');
});

t('invalid counts are refused (must be a whole number above 1)', () => {
  const h = fresh();
  h.run("addUnit({ n: { value: 'علبة' }, v: { value: '1' } })");
  assert.ok(!h.run('unitList()').includes('علبة'));
  h.run("addUnit({ n: { value: 'حبة' }, v: { value: '5' } })");
  assert.strictEqual(h.run("unitList().filter(function (u) { return u === 'حبة'; }).length"), 1);
});

t('only the owner can change unit settings; others see a read-only list', () => {
  const h = fresh();
  h.run("ST.me = 'u3'");
  assert.strictEqual(h.run("setUnit({ n: { value: 'شدة' }, v: { value: '9' } })"), false);
  assert.strictEqual(h.run('shopInfo().units.شدة'), 0);
  assert.ok(!h.run('unitsCard()').includes('name="v"'));
});

t('the full-page print button is gone from every page', () => {
  const h = fresh();
  for (const v of ['vDash', 'vItems', 'vPurchases', 'vSales', 'vCash', 'vExpenses', 'vReports']) {
    assert.ok(!h.run(v + '()').includes('طباعة هذه الصفحة'), v);
  }
});

console.log(`\n${pass} passed, ${fails.length} failed`);
if (fails.length) process.exit(1);
