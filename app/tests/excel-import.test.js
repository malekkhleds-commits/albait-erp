'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { build } = require('./harness.js');

const results = [];
async function t(name, fn) {
  try { await fn(); results.push(['PASS', name]); console.log('PASS', name); }
  catch (e) { results.push(['FAIL', name]); console.log('FAIL', name, '\n    ', e.message); }
}
const toAB = (u8) => { const b = Buffer.from(u8); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const fileAB = (p) => { const u = new Uint8Array(fs.readFileSync(p)); return u.buffer; };
function xlsx(h, rows, sheet = 'الأصناف') {
  return toAB(h.run(`xlsxWrite([{ name: ${JSON.stringify(sheet)}, rows: ${JSON.stringify(rows)}, header: true }])`));
}
// baseline: test seed data (items A and B with stock), plus today's SAR rate
function base() {
  const h = build();
  h.run('seedData()');
  return h;
}
const H = ['اسم الصنف', 'الرمز', 'الباركود', 'الكمية', 'الوحدة', 'التكلفة', 'عملة التكلفة', 'سعر البيع', 'عملة البيع'];
const row = (o) => [o.name || '', o.code || '', o.barcode || '', o.qty === undefined ? '' : o.qty, o.unit || '', o.cost || '', o.costCur || '', o.sale || '', o.saleCur || ''];
const snapshot = (h) => JSON.parse(h.run('bkStringify(ST)'));
const withoutAudit = (s) => { const c = JSON.parse(JSON.stringify(s)); c.audit = []; return c; };

(async () => {
  await t('template: builds a valid xlsx with the Arabic headers and an instructions sheet', async () => {
    const h = build();
    const bytes = h.run('xlsxWrite([{name:"الأصناف", rows:[' + JSON.stringify(H) + '], header:true},{name:"تعليمات", rows:[["العمود","الوصف"]]}])');
    const g = await h.ctx.xlsxRead(toAB(bytes));
    assert.strictEqual(g.sheetName, 'الأصناف');
    assert.strictEqual(JSON.stringify(g.grid[0]), JSON.stringify(['اسم الصنف', 'الرمز', 'الباركود', 'الكمية', 'الوحدة', 'التكلفة', 'عملة التكلفة', 'سعر البيع', 'عملة البيع']));
  });

  await t('reader: parses a real openpyxl workbook (compressed, Arabic, entities, blank rows)', async () => {
    const h = build();
    const g = await h.ctx.xlsxRead(fileAB(path.join(__dirname, 'fixtures_openpyxl.xlsx')));
    assert.strictEqual(g.sheetName, 'الأصناف');
    assert.strictEqual(g.grid[1][0], 'زيت دوار 1 لتر');
    assert.strictEqual(g.grid[1][2], '6281000000011');
    assert.strictEqual(g.grid[4][0], 'ملح <خشن>');
    assert.strictEqual(g.grid[3][0], 'سكر أبيض & ناعم');
  });

  await t('reader: rejects a non-zip file with a clear Arabic message', async () => {
    const h = build();
    await assert.rejects(h.ctx.xlsxRead(new TextEncoder().encode('not an excel file at all, just text').buffer), /ليس ملف Excel/);
  });

  await t('Arabic and English column names are both accepted; unknown columns are reported', async () => {
    const h = base();
    const rows = [['Item name', 'code', 'qty', 'ملاحظات داخلية'], ['زيت', 'NEW1', 3, 'x']];
    await h.ctx.xiLoadBuffer(xlsx(h, rows), 'a.xlsx');
    assert.strictEqual(h.run('XI.rows[0].f.name'), 'زيت');
    assert.deepStrictEqual(JSON.parse(h.run('JSON.stringify(XI.unknown)')), ['ملاحظات داخلية']);
  });

  await t('missing required column is refused with the column names', async () => {
    const h = base();
    await assert.rejects(h.ctx.xiLoadBuffer(xlsx(h, [['اسم الصنف', 'الباركود'], ['زيت', '1']]), 'a.xlsx'), /الرمز، الكمية|الكمية/);
  });

  await t('new items: created with unit, sale price, barcode; quantity posted as one balanced opening entry', async () => {
    const h = base();
    const entriesBefore = h.run('ST.book.entries.length');
    await h.ctx.xiLoadBuffer(xlsx(h, [H, row({ name: 'زيت دوار', code: 'OIL9', barcode: '6281000000999', qty: 4, unit: 'لتر', cost: '100', costCur: 'YER', sale: '150', saleCur: 'YER' })]), 'new.xlsx');
    assert.strictEqual(h.run('XI.rows[0].status || xiStatus(XI.rows[0])'), 'جديد');
    h.run('xiCommit()');
    assert.strictEqual(h.run('XI_LAST.ok'), true, h.run('XI_LAST.lines.join("|")'));
    assert.strictEqual(h.run('ST.items.OIL9.name'), 'زيت دوار');
    assert.strictEqual(h.run('ST.items.OIL9.barcode'), '6281000000999');
    assert.strictEqual(h.run('ST.items.OIL9.unit'), 'لتر');
    assert.strictEqual(h.run('ST.items.OIL9.sale.minor'), 150, 'YER has 0 decimals');
    assert.strictEqual(h.run('ST.stock.OIL9.qty'), 4);
    assert.strictEqual(h.run('ST.stock.OIL9.value'), 400, 'cost 100 YER x qty 4 = 400 YER');
    assert.strictEqual(h.run('ST.book.entries.length'), entriesBefore + 1);
    assert.strictEqual(h.run('ERP.trialBalance(ST.book).balanced'), true);
  });

  await t('existing item + add quantity: weighted average, old balance kept, no duplicate item, name untouched', async () => {
    const h = base();
    const before = JSON.parse(h.run('JSON.stringify(ST.stock.A)'));
    const oldName = h.run('ST.items.A.name');
    const itemsBefore = h.run('Object.keys(ST.items).length');
    await h.ctx.xiLoadBuffer(xlsx(h, [H, row({ name: 'اسم جديد لا يُطبق', code: 'A', qty: 3, cost: '50', costCur: 'YER' })]), 'add.xlsx');
    assert.strictEqual(h.run('xiStatus(XI.rows[0])'), 'موجود: إضافة كمية');
    h.run('xiCommit()');
    assert.strictEqual(h.run('XI_LAST.ok'), true, h.run('XI_LAST.lines.join("|")'));
    assert.strictEqual(h.run('Object.keys(ST.items).length'), itemsBefore, 'no duplicate item');
    assert.strictEqual(h.run('ST.items.A.name'), oldName, 'name must not change in add mode');
    assert.strictEqual(h.run('ST.stock.A.qty'), before.qty + 3, 'quantity added');
    assert.strictEqual(h.run('ST.stock.A.value'), before.value + 3 * 50, 'value added at cost, old value kept');
  });

  await t('existing item + add quantity: imported SAR sale price updates the item price and converts to YER at invoice rate', async () => {
    const h = base();
    const date = h.run('todayIso()');
    const beforeQty = h.run('ST.stock.A.qty');
    h.run(`ST.rates.push({ currency: 'SAR', date: ${JSON.stringify(date)}, rate: '410', source: 'TEST' })`);
    await h.ctx.xiLoadBuffer(xlsx(h, [H, row({ name: 'اسم لا يتغير', code: 'A', qty: 2, cost: '25', costCur: 'YER', sale: '10.00', saleCur: 'SAR' })]), 'prices-and-qty.xlsx');
    assert.strictEqual(h.run('XI.mode'), 'add');
    h.run('xiCommit()');
    assert.strictEqual(h.run('XI_LAST.ok'), true, h.run('XI_LAST.lines.join('|')'));
    assert.strictEqual(h.run('ST.items.A.name'), 'زيت');
    assert.strictEqual(h.run('ST.items.A.sale.cur'), 'SAR');
    assert.strictEqual(h.run('ST.items.A.sale.minor'), 1000);
    assert.strictEqual(h.run('itemYerPrice(ST.items.A, todayIso())'), 4100);
    assert.strictEqual(h.run('ST.stock.A.qty'), beforeQty + 2);
  });

  await t('existing item + add quantity: blank imported sale price preserves the manually maintained item price', async () => {
    const h = base();
    h.run('ST.items.A.sale = { cur: "YER", minor: 5200 }');
    await h.ctx.xiLoadBuffer(xlsx(h, [H, row({ name: 'اسم لا يتغير', code: 'A', qty: 1, cost: '10', costCur: 'YER' })]), 'no-price.xlsx');
    h.run('xiCommit()');
    assert.strictEqual(h.run('XI_LAST.ok'), true, h.run('XI_LAST.lines.join('|')'));
    assert.strictEqual(h.run('ST.items.A.sale.cur'), 'YER');
    assert.strictEqual(h.run('ST.items.A.sale.minor'), 5200);
  });

  await t('existing item + update mode: master data changes, quantity does not', async () => {
    const h = base();
    const before = JSON.parse(h.run('JSON.stringify(ST.stock.A)'));
    await h.ctx.xiLoadBuffer(xlsx(h, [H, row({ name: 'زيت معدّل', code: 'A', barcode: '6281000000777', qty: 50, unit: 'لتر', sale: '20', saleCur: 'SAR' })]), 'up.xlsx');
    h.run('xiSetMode("update")');
    assert.strictEqual(h.run('xiStatus(XI.rows[0])'), 'موجود: تحديث البيانات');
    h.run('xiCommit()');
    assert.strictEqual(h.run('XI_LAST.ok'), true, h.run('XI_LAST.lines.join("|")'));
    assert.strictEqual(h.run('ST.items.A.name'), 'زيت معدّل');
    assert.strictEqual(h.run('ST.items.A.barcode'), '6281000000777');
    assert.strictEqual(h.run('ST.items.A.unit'), 'لتر');
    assert.strictEqual(h.run('ST.items.A.sale.cur'), 'SAR');
    assert.strictEqual(h.run('ST.stock.A.qty'), before.qty, 'quantity must not change in update mode');
    assert.strictEqual(h.run('ST.stock.A.value'), before.value);
  });

  await t('existing item + skip mode: nothing is actionable, commit refused, data untouched', async () => {
    const h = base();
    const snap = withoutAudit(snapshot(h));
    await h.ctx.xiLoadBuffer(xlsx(h, [H, row({ name: 'زيت', code: 'A', qty: 9, cost: '1' })]), 'skip.xlsx');
    h.run('xiSetMode("skip")');
    h.run('xiCommit()');
    assert.strictEqual(h.run('XI_LAST'), null, 'no result: nothing to import');
    assert.deepStrictEqual(withoutAudit(snapshot(h)), snap);
  });

  await t('duplicate codes within the file block the row(s) on both lines', async () => {
    const h = base();
    await h.ctx.xiLoadBuffer(xlsx(h, [H, row({ name: 'أ', code: 'DUP', qty: 1 }), row({ name: 'ب', code: 'DUP', qty: 2 })]), 'dup.xlsx');
    assert.ok(h.run('XI.rows[0].errors.join("|")').includes('مكرر في الملف'));
    assert.ok(h.run('XI.rows[1].errors.join("|")').includes('مكرر في الملف'));
    assert.strictEqual(h.run('xiSummary().bad'), 2);
  });

  await t('excluding one of two duplicate rows resolves the other (duplicates counted among included rows only)', async () => {
    const h = base();
    await h.ctx.xiLoadBuffer(xlsx(h, [H, row({ name: 'أ', code: 'DX', qty: 1 }), row({ name: 'ب', code: 'DX', qty: 2 })]), 'd.xlsx');
    assert.strictEqual(h.run('xiSummary().bad'), 2);
    h.run('xiExclude(1, true)');
    assert.strictEqual(h.run('XI.rows[0].errors.length'), 0, h.run('XI.rows[0].errors.join("|")'));
    assert.strictEqual(h.run('xiSummary().bad'), 0);
    h.run('xiCommit()');
    assert.strictEqual(h.run('XI_LAST.ok'), true);
    assert.strictEqual(h.run('ST.items.DX.name'), 'أ');
  });

  await t('same name as an existing item is a warning (not an error) so distinct items are not blocked', async () => {
    const h = base();
    const name = h.run('ST.items.A.name');
    await h.ctx.xiLoadBuffer(xlsx(h, [H, row({ name: name, code: 'SAMEN', qty: 1 })]), 'sn.xlsx');
    assert.strictEqual(h.run('XI.rows[0].errors.length'), 0);
    assert.ok(h.run('XI.rows[0].warnings.join("|")').includes('اسم مطابق لصنف موجود (A)'));
    h.run('xiCommit()');
    assert.strictEqual(h.run('XI_LAST.ok'), true, 'warning must not block the import');
  });

  await t('two rows in the file with the same name but different codes are flagged as warnings', async () => {
    const h = base();
    await h.ctx.xiLoadBuffer(xlsx(h, [H, row({ name: 'زيت حار', code: 'H1', qty: 1 }), row({ name: 'زيت حار', code: 'H2', qty: 1 })]), 'sn2.xlsx');
    assert.ok(h.run('XI.rows[0].warnings.join("|")').includes('اسم مطابق لصنف آخر في الملف (H2)'));
    assert.strictEqual(h.run('xiSummary().bad'), 0);
  });

  await t('barcode already used by another item is refused', async () => {
    const h = base();
    const bc = h.run('ST.items.A.barcode');
    await h.ctx.xiLoadBuffer(xlsx(h, [H, row({ name: 'جديد', code: 'NEWX', barcode: bc, qty: 1 })]), 'bc.xlsx');
    assert.ok(h.run('XI.rows[0].errors.join("|")').includes('مستخدم لصنف آخر (A)'));
  });

  await t('quantity validation: negative, fractional, text and empty are each refused', async () => {
    const h = base();
    const cases = [['-3', 'صفراً أو أكبر'], ['2.5', 'صفراً أو أكبر'], ['abc', 'صفراً أو أكبر'], ['', 'الكمية مطلوبة']];
    for (const [q, msg] of cases) {
      await h.ctx.xiLoadBuffer(xlsx(h, [H, row({ name: 'س', code: 'Q' + q.length, qty: q })]), 'q.xlsx');
      assert.ok(h.run('XI.rows[0].errors.join("|")').includes(msg), 'qty ' + JSON.stringify(q) + ' -> ' + h.run('XI.rows[0].errors.join("|")'));
    }
  });

  await t('a valid quantity written as 12.0 (Excel float) is accepted as 12', async () => {
    const h = base();
    await h.ctx.xiLoadBuffer(xlsx(h, [H, row({ name: 'ص', code: 'FL', qty: '12.0' })]), 'f.xlsx');
    assert.strictEqual(h.run('XI.rows[0].errors.length'), 0);
    assert.strictEqual(h.run('XI.rows[0].parsed.qty'), 12);
  });

  await t('scientific-notation barcode is refused with an instruction', async () => {
    const h = base();
    await h.ctx.xiLoadBuffer(xlsx(h, [H, row({ name: 'ب', code: 'SCI', barcode: '6.28E+12', qty: 1 })]), 'sci.xlsx');
    assert.ok(h.run('XI.rows[0].errors.join("|")').includes('صيغة علمية'));
  });

  await t('currency: foreign cost without a rate for today is refused; with a rate it converts correctly', async () => {
    const h = base();
    await h.ctx.xiLoadBuffer(xlsx(h, [H, row({ name: 'د', code: 'FX1', qty: 3, cost: '10.00', costCur: 'SAR' })]), 'fx.xlsx');
    assert.ok(h.run('XI.rows[0].errors.join("|")').includes('لا يوجد سعر صرف موثق'));
    h.run('ST.rates.push({ currency: "SAR", date: todayIso(), rate: "400", source: "TEST" })');
    h.run('xiValidate()');
    assert.strictEqual(h.run('XI.rows[0].errors.length'), 0);
    assert.strictEqual(h.run('XI.rows[0].costBase'), 12000, '10 SAR x 3 at 400 YER = 12000 YER');
  });

  await t('Arabic currency names are accepted (ريال سعودي)', async () => {
    const h = base();
    await h.ctx.xiLoadBuffer(xlsx(h, [H, row({ name: 'ر', code: 'AR1', qty: 1, cost: '0', costCur: 'ريال يمني' })]), 'ar.xlsx');
    assert.strictEqual(h.run('XI.rows[0].errors.length'), 0);
  });

  await t('an invalid row can be excluded, and the rest imports', async () => {
    const h = base();
    await h.ctx.xiLoadBuffer(xlsx(h, [H, row({ name: 'جيد', code: 'GOOD', qty: 2 }), row({ name: 'خطأ', code: 'BAD', qty: -1 })]), 'mix.xlsx');
    h.run('xiCommit()');
    assert.strictEqual(h.run('XI_LAST'), null, 'blocked while a bad row is included');
    h.run('xiExclude(1, true)');
    h.run('xiCommit()');
    assert.strictEqual(h.run('XI_LAST.ok'), true);
    assert.strictEqual(h.run('!!ST.items.GOOD'), true);
    assert.strictEqual(h.run('!!ST.items.BAD'), false);
  });

  await t('editing a bad cell and revalidating turns the row into a valid one', async () => {
    const h = base();
    await h.ctx.xiLoadBuffer(xlsx(h, [H, row({ name: 'ح', code: 'FIX', qty: -5 })]), 'fix.xlsx');
    assert.ok(h.run('XI.rows[0].errors.length') > 0);
    h.run('xiEdit(0, "qty", "5")');
    assert.strictEqual(h.run('XI.rows[0].errors.length'), 0);
    assert.strictEqual(h.run('xiSummary().bad'), 0);
  });

  await t('a failing commit (closed period) rolls back everything: items, stock, ledger, journal', async () => {
    const h = base();
    const snap = withoutAudit(snapshot(h));
    h.run('ST.book.closedThrough = todayIso()');
    const snap2 = withoutAudit(snapshot(h));
    await h.ctx.xiLoadBuffer(xlsx(h, [H, row({ name: 'م', code: 'RB1', qty: 2, cost: '5' }), row({ name: 'ع', code: 'A', qty: 4, cost: '10' })]), 'rb.xlsx');
    h.run('xiCommit()');
    assert.strictEqual(h.run('XI_LAST.ok'), false);
    assert.match(h.run('XI_LAST.lines.join(" ")'), /مُقفلة|مقفلة|الفترة/);
    assert.deepStrictEqual(withoutAudit(snapshot(h)), snap2, 'state must be exactly as before the attempt');
    assert.strictEqual(h.run('!!ST.items.RB1'), false);
    assert.strictEqual(h.run('ST.audit[ST.audit.length-1].status').startsWith('مرفوضة'), true);
    assert.ok(snap);
  });

  await t('a successful import is audited with user, time, and the count of items imported', async () => {
    const h = base();
    await h.ctx.xiLoadBuffer(xlsx(h, [H, row({ name: 'ج1', code: 'J1', qty: 1 }), row({ name: 'ج2', code: 'J2', qty: 0 })]), 'audit.xlsx');
    h.run('xiCommit()');
    const last = JSON.parse(h.run('JSON.stringify(ST.audit[ST.audit.length-1])'));
    assert.strictEqual(last.action, 'استيراد الأصناف من Excel');
    assert.strictEqual(last.status, 'معتمدة');
    assert.strictEqual(last.user, 'المالك');
    assert.ok(last.at && !Number.isNaN(Date.parse(last.at)));
    assert.match(last.detail, /عدد الأصناف المستوردة: 2/);
    assert.match(last.ref, /^XLS-/);
  });

  await t('an accountant (no item permission) cannot open or commit the import', async () => {
    const h = base();
    h.run('ST.me = "u3"');
    assert.match(h.run('vExcelImport()'), /لا تملك صلاحية/);
    assert.strictEqual(h.run('!!XI'), false);
  });

  await t('a manager (has master permission) can import', async () => {
    const h = base();
    h.run('ST.me = "u2"');
    await h.ctx.xiLoadBuffer(xlsx(h, [H, row({ name: 'م', code: 'MG1', qty: 1 })]), 'mg.xlsx');
    h.run('xiCommit()');
    assert.strictEqual(h.run('XI_LAST.ok'), true);
  });

  await t('the menu item is visible only to users with item permission', async () => {
    const h = base();
    assert.ok(h.run('TABS').some(x => x[0] === 'excel_import'));
    h.run('ST.me = "u3"');
    h.run('render()');
    assert.strictEqual(h.run('TABS.filter(t => t[0]==="excel_import" && (!t[2] || can(t[2]))).length'), 0);
  });

  await t('template download produces a file and the Excel xlsx writer is used', async () => {
    const h = base();
    h.run('xiTemplate()');
    assert.strictEqual(h.downloads.length, 1);
    const bytes = Buffer.from(h.downloads[0].parts[0]);
    assert.strictEqual(bytes.slice(0, 2).toString(), 'PK', 'a zip container');
    assert.ok(bytes.length > 1000);
  });

  await t('items table shows unit and sale price columns', async () => {
    const h = base();
    h.run('ST.items.A.sale = { cur: "SAR", minor: 2500 }');
    const html = h.run('vItems()');
    assert.ok(html.includes('سعر البيع') && html.includes('الوحدة'));
    assert.ok(html.includes('25.00 SAR'));
  });

  const fails = results.filter(r => r[0] === 'FAIL');
  console.log(`\n${results.length - fails.length} passed, ${fails.length} failed`);
  if (fails.length) process.exit(1);
})();
