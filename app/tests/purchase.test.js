// اختبارات فواتير الشراء: وحدات كرتون/شدة/حبة، التحويل إلى حبات، تبويب «بالحبة»، استيراد Excel، والترحيل الذري.
'use strict';
const assert = require('assert');
const { build } = require('./harness.js');

let pass = 0; const fails = [];
async function t(name, fn) {
  try { await fn(); pass++; console.log('PASS', name); }
  catch (e) { fails.push(name); console.log('FAIL', name, '\n    ', e.message); }
}
const toAB = (u8) => { const b = Buffer.from(u8); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
function xlsx(h, rows, sheet = 'الفواتير') {
  return toAB(h.run(`xlsxWrite([{ name: ${JSON.stringify(sheet)}, rows: ${JSON.stringify(rows)}, header: true }])`));
}
const PH = ['رقم الفاتورة*', 'المورد*', 'التاريخ*', 'العملة*', 'الصنف*', 'الوحدة', 'الكمية*', 'سعر الوحدة*', 'الخصم', 'مصاريف إضافية', 'المدفوع الآن'];
function fresh() {
  const h = build(); h.run('seedData()');
  // A: كرتون = 12 حبة، شدة = 4 حبات. B: شدة = 4 حبات فقط (لا كرتون)
  h.run("ST.items.A.packs = { كرتون: 12, شدة: 4 }; ST.items.B.packs = { شدة: 4 }");
  return h;
}
// يحاكي نموذج الشراء: الأسطر تأتي من readPurchLines
function formFor(h, lines, extra = {}) {
  h.run('readPurchLines = function () { return ' + JSON.stringify(lines) + '; }');
  return Object.assign({ c: { value: 'SAR' }, p: { value: 'مورد اختبار' }, d: { value: '2026-12-01' },
    dis: { value: '0' }, ex: { value: '0' }, pd: { value: '0' } }, extra);
}
const stock = (h, k) => h.run(`ST.stock[${JSON.stringify(k)}] ? ST.stock[${JSON.stringify(k)}].qty : 0`);
const docs = (h) => h.run("ST.book.docs.filter(function (d) { return d.type === 'purchase'; }).length");
const rejected = (h) => h.run("ST.audit.filter(function (a) { return String(a.status).indexOf('مرفوضة') === 0; }).length");

(async () => {
  await t('carton price converts to pieces: 2 cartons of 12 at 120 SAR = 24 pieces at 10 SAR', async () => {
    const h = fresh();
    const out = h.run("purchPrepare([{ item: 'A', unit: 'كرتون', qty: 2, unitPrice: '120' }], 'SAR')");
    assert.strictEqual(out[0].qty, 24); assert.strictEqual(out[0].unitPrice, '10.00');
  });

  await t('addPurchase in carton unit increases stock by pieces and records the exact total', async () => {
    const h = fresh(); const before = stock(h, 'A');
    const f = formFor(h, [{ item: 'A', unit: 'كرتون', qty: 2, unitPrice: '120' }]);
    assert.notStrictEqual(h.run('addPurchase')(f), undefined);
    assert.strictEqual(stock(h, 'A') - before, 24);
    const doc = h.run("ST.book.docs.filter(function (d) { return d.type === 'purchase'; }).slice(-1)[0]");
    assert.strictEqual(doc.netMinor, 24000, 'total 240.00 SAR = 24000 minor');
    assert.strictEqual(doc.lines[0].qty, 24);
  });

  await t('piece tab: quantity and price are taken as pieces', async () => {
    const h = fresh(); const before = stock(h, 'A');
    const f = formFor(h, [{ item: 'A', unit: 'حبة', qty: 5, unitPrice: '10' }]);
    h.run('addPurchase')(f);
    assert.strictEqual(stock(h, 'A') - before, 5);
  });

  await t('unit without a pack count is refused and changes nothing', async () => {
    const h = fresh(); const before = stock(h, 'B'), d0 = docs(h), r0 = rejected(h);
    const f = formFor(h, [{ item: 'B', unit: 'كرتون', qty: 1, unitPrice: '50' }]);
    assert.strictEqual(h.run('addPurchase')(f), false);
    assert.strictEqual(stock(h, 'B'), before); assert.strictEqual(docs(h), d0);
    assert.strictEqual(rejected(h), r0 + 1, 'refusal must be audited');
  });

  await t('price that does not divide exactly into pieces is refused (no silent rounding)', async () => {
    const h = fresh(); const before = stock(h, 'A');
    assert.throws(() => h.run("purchPrepare([{ item: 'A', unit: 'كرتون', qty: 1, unitPrice: '100' }], 'SAR')"), /لا يُقسم/);
    const f = formFor(h, [{ item: 'A', unit: 'كرتون', qty: 1, unitPrice: '100' }]);
    assert.strictEqual(h.run('addPurchase')(f), false);
    assert.strictEqual(stock(h, 'A'), before);
  });

  await t('pack counts are saved from item details and validated', async () => {
    const h = fresh();
    h.run("BCUI.sel = 'B'");
    h.run("saveItemPacks({ p0: { value: '6' }, p1: { value: '' } })");
    assert.strictEqual(h.run('JSON.stringify(ST.items.B.packs)'), '{"شدة":6}');
    h.run("saveItemPacks({ p0: { value: '1' }, p1: { value: '' } })");
    assert.strictEqual(h.run('JSON.stringify(ST.items.B.packs)'), '{"شدة":6}', 'invalid count must not overwrite');
  });

  await t('Excel: rows with the same invoice number form one invoice; preview is valid', async () => {
    const h = fresh();
    const buf = xlsx(h, [PH,
      ['INV1', 'مورد أ', '2026-12-01', 'SAR', 'A', 'كرتون', '2', '120', '0', '0', '0'],
      ['INV1', 'مورد أ', '2026-12-01', 'SAR', '6281000000028', 'حبة', '5', '10', '0', '0', '0'],
      ['INV2', 'مورد ب', '2026-12-01', 'SAR', 'سكر', 'شدة', '1', '40', '0', '0', '0']]);
    const P = await h.ctx.pxLoadBuffer(buf, 'p.xlsx');
    assert.strictEqual(P.groups.length, 2, 'two invoices');
    assert.strictEqual(P.ok, true, JSON.stringify(P.rows.map(r => r.errors)));
    assert.strictEqual(P.groups[0].rows.length, 2);
    assert.strictEqual(P.groups[0].doc.netMinor, 24000 + 5000, 'INV1 = 240 + 50 SAR');
  });

  await t('Excel commit: both invoices post, stock updated in pieces, one audited import', async () => {
    const h = fresh();
    const a0 = stock(h, 'A'), b0 = stock(h, 'B'), d0 = docs(h);
    h.ctx.pxLoadBuffer(xlsx(h, [PH,
      ['INV1', 'مورد أ', '2026-12-01', 'SAR', 'A', 'كرتون', '2', '120', '0', '0', '0'],
      ['INV1', 'مورد أ', '2026-12-01', 'SAR', '6281000000028', 'حبة', '5', '10', '0', '0', '0'],
      ['INV2', 'مورد ب', '2026-12-01', 'SAR', 'سكر', 'شدة', '1', '40', '0', '0', '0']]), 'p.xlsx');
    await new Promise(r => setTimeout(r, 0));
    h.run('pxCommit()');
    assert.strictEqual(stock(h, 'A') - a0, 24); assert.strictEqual(stock(h, 'B') - b0, 5 + 4);
    assert.strictEqual(docs(h), d0 + 2);
    assert.ok(h.run("ST.audit.some(function (a) { return a.action === 'استيراد فواتير شراء من Excel' && a.status === 'معتمدة'; })"));
  });

  await t('Excel with an unknown item: preview is refused and commit changes nothing', async () => {
    const h = fresh();
    const a0 = stock(h, 'A'), d0 = docs(h);
    const P = await h.ctx.pxLoadBuffer(xlsx(h, [PH,
      ['INV1', 'مورد أ', '2026-12-01', 'SAR', 'A', 'حبة', '3', '10', '0', '0', '0'],
      ['INV1', 'مورد أ', '2026-12-01', 'SAR', 'غير موجود', 'حبة', '1', '10', '0', '0', '0']]), 'p.xlsx');
    assert.strictEqual(P.ok, false);
    assert.match(JSON.stringify(P.rows.map(r => r.errors)), /الصنف غير موجود/);
    h.run('pxCommit()');
    assert.strictEqual(stock(h, 'A'), a0); assert.strictEqual(docs(h), d0);
  });

  await t('Excel: a supplier that differs within one invoice is refused', async () => {
    const h = fresh();
    const P = await h.ctx.pxLoadBuffer(xlsx(h, [PH,
      ['INV1', 'مورد أ', '2026-12-01', 'SAR', 'A', 'حبة', '1', '10', '0', '0', '0'],
      ['INV1', 'مورد آخر', '2026-12-01', 'SAR', 'A', 'حبة', '1', '10', '0', '0', '0']]), 'p.xlsx');
    assert.strictEqual(P.ok, false);
    assert.match(JSON.stringify(P.rows.map(r => r.errors)), /تتطابق/);
  });

  await t('Excel: a failed invoice in the middle rolls back the whole import (all-or-nothing)', async () => {
    const h = fresh();
    const a0 = stock(h, 'A'), d0 = docs(h);
    const P = await h.ctx.pxLoadBuffer(xlsx(h, [PH,
      ['INV1', 'مورد أ', '2026-12-01', 'SAR', 'A', 'حبة', '4', '10', '0', '0', '0'],
      ['INV2', 'مورد ب', '2026-12-01', 'SAR', 'A', 'حبة', '2', '10', '0', '0', '0']]), 'p.xlsx');
    assert.strictEqual(P.ok, true);
    // نُفسد الفاتورة الثانية عمداً بعد الفحص، فيفشل الترحيل في منتصفه
    h.run('PXI.groups[1].rows[0].perPiece = "-1"');
    h.run('confirm = function () { return true; }');
    h.run('pxCommit()');
    assert.strictEqual(stock(h, 'A'), a0, 'first invoice must be rolled back');
    assert.strictEqual(docs(h), d0, 'no purchase document may remain');
    assert.ok(h.run("ST.audit.some(function (a) { return a.action === 'استيراد فواتير شراء من Excel' && String(a.status).indexOf('مرفوضة') === 0; })"));
  });

  await t('Excel dates: text and Excel serial numbers are both accepted, impossible dates refused', async () => {
    const h = fresh();
    assert.strictEqual(h.run("pxDate('2026-12-01')"), '2026-12-01');
    const serial = h.run("(Date.UTC(2026,11,1) - Date.UTC(1899,11,30)) / 86400000");
    assert.strictEqual(h.run(`pxDate('${serial}')`), '2026-12-01');
    assert.strictEqual(h.run("pxDate('2026-02-30')"), '');
  });

  console.log(`\n${pass} passed, ${fails.length} failed`);
  if (fails.length) process.exit(1);
})();
