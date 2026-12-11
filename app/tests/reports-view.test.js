// عرض التقارير بالسعودي تقريبي: الدفاتر تبقى بالريال اليمني، والتحويل بأحدث سعر صرف لا يتجاوز اليوم.
'use strict';
const assert = require('assert');
const { build } = require('./harness.js');
let pass = 0; const fails = [];
function t(name, fn) { try { fn(); pass++; console.log('PASS', name); } catch (e) { fails.push(name); console.log('FAIL', name, '\n    ', e.message); } }
function fresh() { const h = build(); h.run('seedData()'); h.run("ST.me = 'u1'"); return h; }

t('default view is YER: labels and amounts are unchanged', () => {
  const h = fresh();
  assert.strictEqual(h.run("REP.view"), undefined);
  assert.strictEqual(h.run('fmtR(100000)'), h.run("fmt(100000, 'YER')"));
  assert.strictEqual(h.run('rU()'), 'يمني');
});

t('SAR view converts at the latest rate on or before today (410 in seed)', () => {
  const h = fresh();
  h.run("REP.view = 'SAR'");
  // 4,100,000 يمني (الريال اليمني بلا كسور) ÷ 410 = 10,000.00 ريال سعودي
  assert.strictEqual(h.run('fmtR(4100000)'), '10,000.00');
});

t('SAR view labels say approximate Saudi, and the reports render', () => {
  const h = fresh();
  h.run("REP.view = 'SAR'");
  assert.strictEqual(h.run('rU()'), 'سعودي (تقريبي)');
  assert.ok(h.run('vReports()').includes('سعودي (تقريبي)'));
  assert.ok(h.run('vDash()').includes('سعودي (تقريبي)'));
  assert.ok(h.run('vReports()').includes('بالريال السعودي (تقريبي)'), 'selector shows the option');
});

t('without any SAR rate the SAR view shows a dash, not a wrong number', () => {
  const h = fresh();
  h.run("ST.rates = ST.rates.filter(function (r) { return r.currency !== 'SAR'; }); REP.view = 'SAR'");
  assert.strictEqual(h.run('fmtR(100000)'), '—');
});

t('switching the view never changes the books', () => {
  const h = fresh();
  const before = h.run('JSON.stringify(ST.book)');
  h.run("REP.view = 'SAR'"); h.run('vReports(); vDash(); ');
  h.run("REP.view = 'YER'"); h.run('vReports()');
  assert.strictEqual(h.run('JSON.stringify(ST.book)'), before);
  assert.ok(h.run('ERP.trialBalance(ST.book).balanced'));
});

console.log(`\n${pass} passed, ${fails.length} failed`);
if (fails.length) process.exit(1);
