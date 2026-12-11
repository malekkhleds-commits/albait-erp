// العملة الافتراضية للمستندات: الافتراضي SAR، يغيّرها المالك فقط، وتنتقل إلى كل النماذج والنسخ الاحتياطية.
'use strict';
const assert = require('assert');
const { build } = require('./harness.js');
let pass = 0; const fails = [];
function t(name, fn) { try { fn(); pass++; console.log('PASS', name); } catch (e) { fails.push(name); console.log('FAIL', name, '\n    ', e.message); } }
const selectedIn = (html) => (html.match(/<option selected>([A-Z]+)<\/option>/) || [])[1];
function fresh() { const h = build(); h.run('seedData()'); return h; }

t('default document currency is SAR when nothing is configured', () => {
  const h = fresh();
  assert.strictEqual(h.run('defaultCur()'), 'SAR');
  assert.strictEqual(selectedIn(h.run('vPurchases()')), 'SAR');
});

t('owner changes the default; every document form follows it', () => {
  const h = fresh();
  h.run("ST.me = 'u1'");
  assert.strictEqual(h.run("saveDefaultCur({ c: { value: 'USD' } })"), false);
  assert.strictEqual(h.run('defaultCur()'), 'USD');
  assert.strictEqual(selectedIn(h.run('vPurchases()')), 'USD', 'purchase form');
  assert.ok(h.run('vSales()').includes('name="c" value="YER"'), 'sale form is fixed to YER');
  assert.strictEqual(selectedIn(h.run('vExpenses()')), 'USD', 'expense form');
  assert.strictEqual(h.run("ST.audit[ST.audit.length - 1].action"), 'تغيير العملة الافتراضية');
});

t('the setting survives a backup round-trip', () => {
  const h = fresh();
  h.run("ST.me = 'u1'; saveDefaultCur({ c: { value: 'OMR' } })");
  h.run("var txt = bkStringify(ST); ST = bkParse(txt)");
  assert.strictEqual(h.run('defaultCur()'), 'OMR');
});

t('non-owner cannot change the default; the card only shows it', () => {
  const h = fresh();
  h.run("ST.me = 'u3'");   // المحاسب
  assert.strictEqual(h.run("saveDefaultCur({ c: { value: 'AED' } })"), false);
  assert.strictEqual(h.run('defaultCur()'), 'SAR');
  assert.ok(!h.run('defaultCurCard()').includes('name="c"'), 'no select for non-owner');
});

t('invalid currency code is refused and changes nothing', () => {
  const h = fresh();
  h.run("ST.me = 'u1'");
  h.run("saveDefaultCur({ c: { value: 'XYZ' } })");
  assert.strictEqual(h.run('defaultCur()'), 'SAR');
});

t('base currency for the books stays YER', () => {
  const h = fresh();
  h.run("ST.me = 'u1'; saveDefaultCur({ c: { value: 'SAR' } })");
  assert.strictEqual(h.run('ERP.BASE'), 'YER');
});

console.log(`\n${pass} passed, ${fails.length} failed`);
if (fails.length) process.exit(1);
