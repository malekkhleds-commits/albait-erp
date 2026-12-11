// البيع بالريال اليمني دائماً، ومعادل SAR في السجل ونسخة الإدارة فقط، والطباعة بعملة المستند.
'use strict';
const assert = require('assert');
const { build } = require('./harness.js');
let pass = 0; const fails = [];
function t(name, fn) { try { fn(); pass++; console.log('PASS', name); } catch (e) { fails.push(name); console.log('FAIL', name, '\n    ', e.message); } }
function fresh() {
  const h = build(); h.run('seedData()');
  h.run("ST.me = 'u1'; ST.rates.push({ currency: 'SAR', date: '2026-12-05', rate: '410', source: 'T' })");
  h.run("ERP.sale(ctx(), { id: 'SAL-T1', date: '2026-12-05', party: 'زبون', currency: 'YER', saleType: 'credit', lines: [{ item: 'A', qty: 1, unitPrice: '41000' }], paid: '0', by: 'T' })");
  return h;
}
t('sale document is recorded in YER', () => {
  const h = fresh();
  assert.strictEqual(h.run("ST.book.docs.filter(function (d) { return d.id === 'SAL-T1'; })[0].currency"), 'YER');
});
t('register shows the SAR equivalent at that day\'s rate, not the YER amount', () => {
  const h = fresh();
  const html = h.run('vSales()');
  assert.ok(html.includes('المعادل SAR (تقريبي)'), 'column header');
  assert.ok(html.includes('100.00'), '41000 YER / 410 = 100.00 SAR');
});
t('customer copy of a sale has no SAR column', () => {
  const h = fresh();
  h.run("PV = { open: true, kind: 'invoice', docId: 'SAL-T1', internal: false }");
  const html = h.run('pvInvoiceSheet()');
  assert.ok(!html.includes('SAR (تقريبي)'));
  assert.ok(!html.includes('المعادل بالريال السعودي'));
});
t('internal copy adds the SAR column and total', () => {
  const h = fresh();
  h.run("PV = { open: true, kind: 'invoice', docId: 'SAL-T1', internal: true }");
  const html = h.run('pvInvoiceSheet()');
  assert.ok(html.includes('المعادل SAR (تقريبي)'));
  assert.ok(html.includes('100.00 SAR'));
  assert.ok(html.includes('نسخة داخلية'));
});
t('a SAR purchase prints in SAR only, without a YER equivalent row', () => {
  const h = fresh();
  h.run("ERP.purchase(ctx(), { id: 'PUR-T1', date: '2026-12-05', party: 'مورد', currency: 'SAR', lines: [{ item: 'B', qty: 2, unitPrice: '10' }], by: 'T' })");
  h.run("PV = { open: true, kind: 'invoice', docId: 'PUR-T1', internal: true }");
  const html = h.run('pvInvoiceSheet()');
  assert.ok(!html.includes('الإجمالي يمني'), 'no YER equivalent row');
  assert.ok(!html.includes('SAR (تقريبي)'), 'SAR column only for sales');
  assert.ok(!h.run("pvTools()").includes('نسخة داخلية'), 'internal toggle only for sales');
});
t('sale price prefill: SAR item priced at the latest SAR rate, in YER', () => {
  const h = fresh();
  h.run("ST.items.B.sale = { cur: 'SAR', minor: 1500 }");
  // أحدث سعر صرف سعودي في البيانات 410 (بتاريخ 2026-12-05): 15 × 410 = 6150 يمني. الريال اليمني بلا كسور
  assert.strictEqual(h.run('itemYerPrice(ST.items.B)'), 6150);
});
t('item with no price in any known rate has no YER price', () => {
  const h = fresh();
  h.run("ST.items.B.sale = { cur: 'USD', minor: 500 }");
  assert.strictEqual(h.run('itemYerPrice(ST.items.B)'), null);
});
console.log(`\n${pass} passed, ${fails.length} failed`);
if (fails.length) process.exit(1);
