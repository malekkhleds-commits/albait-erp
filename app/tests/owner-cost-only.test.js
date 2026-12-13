// الأرباح والتكاليف للمالك فقط في الواجهة: الإعدادات الظاهرة، التقارير المالية، ميزان المراجعة، القيود، تقرير المخزون.
'use strict';
const assert = require('assert');
const { build } = require('./harness.js');
let pass = 0; const fails = [];
function t(name, fn) { try { fn(); pass++; console.log('PASS', name); } catch (e) { fails.push(name); console.log('FAIL', name, '\n   ', e.message); } }
function seeded() { const h = build(); h.run('seedData()'); return h; }
const asUser = (h, id) => h.run('ST.me = ' + JSON.stringify(id));

t('canSeeCost: owner yes; manager and accountant no (even though they hold reports permission)', () => {
  const h = seeded();
  asUser(h, 'u1'); assert.strictEqual(h.run('canSeeCost()'), true);
  asUser(h, 'u2'); assert.strictEqual(h.run('can("reports")'), true, 'manager should still hold reports');
  assert.strictEqual(h.run('canSeeCost()'), false);
  asUser(h, 'u3'); assert.strictEqual(h.run('canSeeCost()'), false);
});

t('cost reports are denied to non-owners and open for the owner', () => {
  const h = seeded();
  for (const k of ['pl', 'cogs', 'warehouse', 'insights', 'partners']) {
    h.run('REP.kind = ' + JSON.stringify(k));
    asUser(h, 'u2'); assert.strictEqual(h.run('repKind()'), '__denied', k + ' not denied to manager');
    asUser(h, 'u3'); assert.strictEqual(h.run('repKind()'), '__denied', k + ' not denied to accountant');
    asUser(h, 'u1'); assert.strictEqual(h.run('repKind()'), k, k + ' should be open to owner');
  }
});

t('non-cost reports stay open to managers', () => {
  const h = seeded();
  asUser(h, 'u2');
  for (const k of ['sal', 'pur', 'ar', 'ap', 'capital', 'cashmove']) {
    h.run('REP.kind = ' + JSON.stringify(k));
    assert.strictEqual(h.run('repKind()'), k, k + ' wrongly blocked');
  }
});

t('stock report shows quantities only to non-owners; value and average cost stay with the owner', () => {
  const h = seeded();
  asUser(h, 'u2'); const mgr = h.run('stockReport()');
  assert.ok(mgr.indexOf('متوسط التكلفة') < 0, 'manager sees average cost');
  asUser(h, 'u1'); const own = h.run('stockReport()');
  assert.ok(own.indexOf('متوسط التكلفة') >= 0, 'owner lost the cost columns');
});

t('trial balance and journal: owner sees cost accounts; non-owners do not', () => {
  const h = seeded();
  asUser(h, 'u1');
  const label = h.run('accLabel("cogs")');
  assert.ok(h.run('journalReport()').indexOf(label) >= 0, 'precondition: owner should see COGS lines in the journal');
  asUser(h, 'u3');
  assert.ok(h.run('journalReport()').indexOf(label) < 0, 'accountant sees COGS lines in the journal');
  asUser(h, 'u2');
  assert.ok(h.run('journalReport()').indexOf(label) < 0, 'manager sees COGS lines in the journal');
});

t('sale-line cost and profit indicators are gated by the owner rule', () => {
  const h = seeded();
  h.run("localStorage.setItem('albait-cost-visibility','1')");
  asUser(h, 'u2');
  assert.strictEqual(h.run('costsShown()'), false, 'manager gets cost display even with the flag set');
  asUser(h, 'u1');
  assert.strictEqual(h.run('costsShown()'), true, 'owner with the flag set does not see cost display');
});

t('trial balance table on the reports page hides cost accounts from non-owners', () => {
  const h = seeded();
  // صف الميزان يعرض رمز الحساب داخل خلية جدول. قائمة اختيار التقارير لا تعرضه بهذا الشكل.
  const hasRow = (html) => /<td[^>]*>cogs<\/td>/.test(html);
  asUser(h, 'u1'); assert.ok(hasRow(h.run('vReports()')), 'precondition: owner trial balance should show the cogs row');
  asUser(h, 'u2'); assert.ok(!hasRow(h.run('vReports()')), 'manager trial balance exposes the cogs row');
  asUser(h, 'u3'); assert.ok(!hasRow(h.run('vReports()')), 'accountant trial balance exposes the cogs row');
});

console.log(`\n${pass} passed, ${fails.length} failed`);
if (fails.length) { console.log('FAILED: ' + fails.join(' | ')); process.exit(1); }
