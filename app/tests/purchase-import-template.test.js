// التحقق من أن قالب الشراء الخارجي يُقرأ فعلياً بمحرك XLSX المدمج.
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { build } = require('./harness.js');

(async () => {
  const h = build(); h.run('seedData()'); h.run("ST.me='u1'");
  const bytes = fs.readFileSync(path.join(__dirname, 'fixtures_purchase_import.xlsx'));
  const book = await h.ctx.xlsxRead(bytes);
  assert.strictEqual(book.sheetName, 'أصناف الشراء');
  const parsed = h.run("purchaseImportParseGrid(" + JSON.stringify(book.grid) + ", 'YER', '2026-12-05')");
  assert.strictEqual(parsed.rows.length, 1);
  const row = parsed.rows[0];
  assert.strictEqual(row.errors.length, 0);
  assert.strictEqual(row.f.code, 'SKU-TEST');
  assert.strictEqual(row.f.unit, 'شدة');
  assert.strictEqual(row.f.factor, '6');
  assert.strictEqual(row.prepared.qty, 12);
  assert.strictEqual(row.prepared.bonusQty, 6);
  assert.strictEqual(row.prepared.unitPrice, '10');
  assert.strictEqual(row.f.warehouse, '');
  h.run('purchaseImportTemplate()');
  assert.strictEqual(h.downloads.length, 1);
  const generated = await h.ctx.xlsxRead(h.downloads[0].parts[0]);
  assert.strictEqual(JSON.stringify(generated.grid[0]), JSON.stringify(book.grid[0]));
  await assert.rejects(h.ctx.xlsxRead(new Uint8Array([0,1,2])));
  assert.throws(() => h.run("purchaseImportParseGrid([['اسم الصنف','الكمية']], 'YER','2026-12-05')"), /أعمدة إلزامية ناقصة/);
  console.log('PASS external XLSX fixture, generated official template, corrupt file, and missing columns checks');
})().catch((e) => { console.error(e); process.exit(1); });
