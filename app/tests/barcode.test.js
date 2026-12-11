// اختبارات نظام الباركود: التوليد والتحقق والتكرار والتعديل والبحث ورسم Code 128 والملصقات.
const assert = require('assert');
const { build } = require('./harness.js');
let pass = 0; const fails = [];
function t(name, fn) { try { fn(); pass++; console.log('PASS', name); } catch (e) { fails.push(name); console.log('FAIL', name, '\n   ', e.message); } }
function fresh() { const h = build(); h.run('seedData()'); return h; }
// يبني ST.items بقيم معروفة دون المرور بالواجهة
function setItems(h, obj) { h.run('ST.items = ' + JSON.stringify(obj)); }

t('EAN-13 check digit matches the published example 4006381333931', () => {
  const h = fresh();
  assert.strictEqual(h.run("bcCheckDigit('400638133393')"), '1');
});

t('auto barcode is 13 digits with a valid check digit and unused', () => {
  const h = fresh();
  const v = h.run('bcNext()');
  assert.match(v, /^200\d{10}$/);
  assert.strictEqual(h.run(`bcCheckDigit(${JSON.stringify(v.slice(0, 12))})`), v.slice(12));
});

t('auto barcodes are unique across many items (req 1, 3)', () => {
  const h = fresh();
  h.run("for (var i = 0; i < 300; i++) ST.items['T' + i] = { code: 'T' + i, name: 'صنف ' + i, barcode: '' }");
  const n = h.run('bcAssignMissing()');
  assert.strictEqual(n, 300);
  const codes = h.run('Object.keys(ST.items).map(function (k) { return ST.items[k].barcode; })');
  assert.strictEqual(new Set(codes).size, codes.length, 'duplicate barcodes generated');
});

t('generator skips a manually entered barcode that looks like its next value', () => {
  const h = fresh();
  const first = h.run('bcNext()');
  const d12 = first.slice(0, 12);
  // نُدخل يدوياً الباركود الذي كان سيُولَّد تالياً
  const next = '200' + String(Number(first.slice(3, 12)) + 1).padStart(9, '0');
  const nextFull = next + h.run(`bcCheckDigit(${JSON.stringify(next)})`);
  setItems(h, { M: { code: 'M', name: 'يدوي', barcode: nextFull } });
  const v = h.run('bcNext()');
  assert.notStrictEqual(v, nextFull, 'generator reused a taken barcode');
  assert.ok(d12.length === 12);
});

t('validation rejects bad characters and overlong values (req 2)', () => {
  const h = fresh();
  assert.throws(() => h.run("bcValidate('12 34', '')"), /أرقاماً وحروفاً/);
  assert.throws(() => h.run("bcValidate('ب123', '')"), /أرقاماً وحروفاً/);
  assert.throws(() => h.run("bcValidate('1'.repeat(33), '')"), /32/);
  assert.strictEqual(h.run("bcValidate('AB-12', '')"), 'AB-12');
  assert.strictEqual(h.run("bcValidate('', '')"), '');
});

t('duplicate barcode is refused for another item but allowed for the same item (req 3)', () => {
  const h = fresh();
  assert.throws(() => h.run("bcValidate('6281000000011', 'B')"), /مستخدم لصنف آخر \(A\)/);
  assert.strictEqual(h.run("bcValidate('6281000000011', 'A')"), '6281000000011');
});

t('bcSet edits a barcode, returns the old one, and clears when empty (req 2)', () => {
  const h = fresh();
  assert.strictEqual(h.run("bcSet('A', 'NEW-001')"), '6281000000011');
  assert.strictEqual(h.run("ST.items.A.barcode"), 'NEW-001');
  assert.strictEqual(h.run("bcSet('A', '')"), 'NEW-001');
  assert.strictEqual(h.run("ST.items.A.barcode"), '');
  assert.throws(() => h.run("bcSet('A', '6281000000028')"), /مستخدم لصنف آخر \(B\)/);
  assert.throws(() => h.run("bcSet('ZZZ', '1')"), /غير موجود/);
});

t('bcAssignMissing never changes existing barcodes (req 9)', () => {
  const h = fresh();
  setItems(h, {
    A: { code: 'A', name: 'زيت', barcode: '6281000000011' },
    B: { code: 'B', name: 'سكر', barcode: '' },
    C: { code: 'C', name: 'ملح', barcode: 'SALT-7' }
  });
  assert.strictEqual(h.run('bcAssignMissing()'), 1);
  assert.strictEqual(h.run('ST.items.A.barcode'), '6281000000011');
  assert.strictEqual(h.run('ST.items.C.barcode'), 'SALT-7');
  assert.match(h.run('ST.items.B.barcode'), /^200\d{10}$/);
  assert.strictEqual(h.run('bcAssignMissing()'), 0);
});

t('addItem auto-generates when barcode is blank and the option is checked (req 1)', () => {
  const h = fresh();
  h.run("addItem({ c: { value: 'NEW1' }, n: { value: 'صنف جديد' }, b: { value: '' }, auto: { checked: true } })");
  assert.match(h.run('ST.items.NEW1.barcode'), /^200\d{10}$/);
});

t('addItem keeps the barcode empty when auto is unchecked', () => {
  const h = fresh();
  h.run("addItem({ c: { value: 'NEW2' }, n: { value: 'بدون باركود' }, b: { value: '' }, auto: { checked: false } })");
  assert.strictEqual(h.run("ST.items.NEW2.barcode"), '');
});

t('addItem refuses a duplicate or malformed manual barcode (req 3)', () => {
  const h = fresh();
  const before = h.run('Object.keys(ST.items).length');
  h.run("addItem({ c: { value: 'DUP' }, n: { value: 'x' }, b: { value: '6281000000011' }, auto: { checked: true } })");
  h.run("addItem({ c: { value: 'BAD' }, n: { value: 'x' }, b: { value: 'a b' }, auto: { checked: true } })");
  assert.strictEqual(h.run('Object.keys(ST.items).length'), before);
});

t('saveItemBarcode updates the selected item through run() and is audited', () => {
  const h = fresh();
  h.run("BCUI.sel = 'B'");
  h.run("saveItemBarcode({ bc: { value: ' 6281000000099 ' } })");
  assert.strictEqual(h.run('ST.items.B.barcode'), '6281000000099');
  const last = h.run('ST.audit[ST.audit.length - 1]');
  assert.ok(String(last.action || last.what || JSON.stringify(last)).indexOf('باركود') >= 0, 'not audited');
});

t('bcFindItems: exact barcode, then code, then name substring, empty query → none', () => {
  const h = fresh();
  assert.strictEqual(JSON.stringify(h.run("bcFindItems('6281000000028')")), '["B"]');
  assert.strictEqual(JSON.stringify(h.run("bcFindItems('a')")), '["A"]');
  assert.strictEqual(JSON.stringify(h.run("bcFindItems('زي')")), '["A"]');
  assert.strictEqual(JSON.stringify(h.run("bcFindItems('   ')")), '[]');
});

t('Code 128 encoder: start B, checksum and stop are correct for a known string', () => {
  const h = fresh();
  // "A": قيمة B = 65-32 = 33 ؛ المجموع = 104 + 33*1 = 137 ؛ 137 mod 103 = 34
  const expect = h.run("C128[104]") + h.run("C128[33]") + h.run("C128[34]") + h.run("C128[106]");
  assert.strictEqual(h.run("code128Pattern('A')"), expect);
  assert.strictEqual(h.run("C128[106]"), '2331112');
});

t('Code 128 patterns decode back to the original text (round trip)', () => {
  const h = fresh();
  const samples = ['6281000000011', 'OIL-1', 'Hello 123 ~!', '200000000017'];
  for (const s of samples) {
    const pat = h.run(`code128Pattern(${JSON.stringify(s)})`);
    const table = h.run('C128');
    assert.strictEqual(pat.length % 6, 1, 'length should be 6k + 7 stop');
    const syms = [];
    let i = 0;
    while (i < pat.length - 7) { const p = pat.substr(i, 6); syms.push(table.indexOf(p)); i += 6; }
    assert.strictEqual(pat.substr(pat.length - 7), table[106]);
    assert.strictEqual(syms[0], 104, 'start code B');
    const data = syms.slice(1);          // بيانات + رمز التحقق (بدون Start)
    const check = data.pop();
    let sum = 104; data.forEach((v, idx) => { sum += v * (idx + 1); });
    assert.strictEqual(check, sum % 103, 'checksum mismatch for ' + s);
    assert.strictEqual(data.map(v => String.fromCharCode(v + 32)).join(''), s);
  }
});

t('code128 rejects characters outside printable ASCII', () => {
  const h = fresh();
  assert.throws(() => h.run("code128Pattern('ه')"), /محرف غير مدعوم/);
});

t('bcSvg draws every bar and matches the module count (13 digits = 178 modules)', () => {
  const h = fresh();
  const html = h.run("bcSvg('6281000000011', 'x')");
  const rects = (html.match(/<rect /g) || []).length;
  const pat = h.run("code128Pattern('6281000000011')");
  const bars = pat.split('').filter((_, i) => i % 2 === 0).length;
  assert.strictEqual(rects, bars);
  assert.match(html, /viewBox="0 0 198 60"/);
});

t('label sheet prints only items with barcodes and repeats copies (req 5, 8)', () => {
  const h = fresh();
  setItems(h, {
    A: { code: 'A', name: 'زيت', barcode: '6281000000011', sale: { cur: 'SAR', minor: 1500 } },
    B: { code: 'B', name: 'سكر', barcode: '' },
    C: { code: 'C', name: '<b>غير آمن</b>', barcode: 'C-9' }
  });
  h.run("LBL.copies = 2; LBL.price = true; LBL.size = 'm50'; PV = { open: true, kind: 'labels', lblItems: ['A', 'B', 'C'] }");
  const html = h.run('pvLabelsSheet()');
  assert.strictEqual((html.match(/class="lbl"/g) || []).length, 4, 'two items x 2 copies');
  assert.ok(!html.includes('<b>غير آمن</b>'), 'item name must be escaped');
  assert.ok(html.includes('&lt;b&gt;'));
  assert.ok(html.includes('lbl-roll'), 'roll size should use one label per page');
  // أحدث سعر صرف في seedData هو 410: 15 ريال × 410 = 6,150 يمني
  assert.ok(html.includes('6,150 YER'), 'label price is shown in YER');
});

t('label price can be hidden and A4 sheet uses the grid layout', () => {
  const h = fresh();
  h.run("LBL.price = false; LBL.size = 'a4'; PV = { open: true, kind: 'labels', lblItems: ['A'] }");
  const html = h.run('pvLabelsSheet()');
  assert.ok(!html.includes('lbl-p'));
  assert.ok(!html.includes('lbl-roll'));
  assert.ok(h.run('lblPageCss()').indexOf('A4') >= 0);
});

t('printLabels ignores items without a barcode and opens the preview', () => {
  const h = fresh();
  setItems(h, { A: { code: 'A', name: 'زيت', barcode: '' } });
  h.run("printLabels(['A'])");
  assert.strictEqual(h.run('PV.open'), false, 'should not open for empty list');
});

t('item table search matches name, code and barcode', () => {
  const h = fresh();
  h.run("BCUI.q = 'سكر'");
  assert.ok(h.run('itemTableHtml()').includes('سكر'));
  assert.ok(!h.run('itemTableHtml()').includes('>زيت<'));
  h.run("BCUI.q = '6281000000028'");
  assert.ok(h.run('itemTableHtml()').includes('سكر'));
  h.run("BCUI.q = 'nothing-here'");
  assert.ok(h.run('itemTableHtml()').includes('لا أصناف مطابقة'));
});

t('item detail shows the barcode and an edit form only for master permission', () => {
  const h = fresh();
  const html = h.run("itemDetail('A')");
  assert.ok(html.includes('<svg'), 'barcode drawn in details');
  assert.ok(html.includes('6281000000011'));
  assert.ok(html.includes('تعديل الباركود'), 'owner sees edit form');
});

console.log(`\n${pass} passed, ${fails.length} failed`);
if (fails.length) process.exit(1);
