// اختبارات تحسينات نقاط البيع والمشتريات واستيراد الشراء المدمج.
'use strict';
const assert = require('assert');
const { build } = require('./harness.js');
let pass = 0; const fails = [];
function t(name, fn) {
  try { const r = fn(); if (r && typeof r.then === 'function') throw new Error('استخدم await لاختبار async'); pass++; console.log('PASS', name); }
  catch (e) { fails.push(name); console.log('FAIL', name, '\n    ', e.stack || e.message); }
}
function fresh() {
  const h = build(); h.run('seedData()'); h.run("ST.me='u1'");
  h.run("ST.items.A.packs={كرتون:12,شدة:10}; ST.items.B.packs={شدة:4}");
  return h;
}
function importGrid(rows) { return rows; }
function importForm(extra = {}) {
  return Object.assign({
    p:{value:'مورد استيراد'}, vendorInvoice:{value:'SUP-778'}, d:{value:'2026-12-05'}, c:{value:'YER'}, warehouse:{value:'main'}, approveNewItems:{checked:true},
    pm:{value:'credit'}, dis:{value:'0'}, ex:{value:'0'}, pd:{value:'0'}, total:{value:'200'}
  }, extra);
}

(async () => {
  t('POS line converts carton quantity and carton sale price to core pieces without changing total', () => {
    const h = fresh();
    const line = h.run("salePrepareLine('A', 2, 'كرتون', '120')");
    assert.strictEqual(line.qty, 24);
    assert.strictEqual(line.unitPrice, '10');
    assert.strictEqual(line.qty * Number(line.unitPrice), 240);
  });

  t('POS rejects a YER pack price that cannot be divided into base-piece minor units', () => {
    const h = fresh();
    const line = h.run("salePrepareLine('A', 1, 'كرتون', '100')");
    assert.strictEqual(line.priceError, true);
    assert.strictEqual(line.unitPrice, '');
  });

  t('POS automatic SAR sale price is converted at the dated rate and scaled to selected pack', () => {
    const h = fresh();
    h.run("ST.items.B.sale={cur:'SAR',minor:1500}; ST.rates.push({currency:'SAR',date:'2026-12-05',rate:'410',source:'اختبار'})");
    const info = h.run("saleUnitPriceInfo('B','شدة','2026-12-05')");
    assert.strictEqual(info.minor, 24600); // 15 SAR × 410 × 4 pieces
    assert.match(info.message, /410/);
  });

  t('POS keeps unit choice tied to each item factor and refuses undefined unit factor', () => {
    const h = fresh();
    assert.strictEqual(h.run("unitFactor('A','كرتون')"), 12);
    h.run("ST.items.A.packs={}");
    assert.strictEqual(h.run("salePrepareLine('A',1,'كرتون','120').priceError"), true);
  });

  t('POS overselling remains blocked by the accounting core without a negative-stock bypass', () => {
    const h = fresh();
    assert.throws(() => h.run("ERP.sale(ctx(),{id:'SAL-OVER',date:'2026-12-05',party:'زبون',currency:'YER',saleType:'credit',lines:[{item:'A',qty:999,unitPrice:'1'}],paid:'0'})"), /غير متوفرة/);
    assert.ok(!h.run("ST.book.docs.some(d=>d.id==='SAL-OVER')"));
  });

  t('purchase preparation converts bonus packs into base pieces and leaves paid quantity separate', () => {
    const h = fresh();
    const p = h.run("purchPrepare([{item:'A',unit:'كرتون',qty:2,bonusQty:1,unitPrice:'120'}],'YER')")[0];
    assert.strictEqual(p.qty, 24);
    assert.strictEqual(p.bonusQty, 12);
    assert.strictEqual(p.unitPrice, '10');
  });

  t('manual purchase posts bonus units as free stock without increasing supplier invoice amount', () => {
    const h = fresh();
    const before = h.run("ST.stock.A.qty");
    h.run("readPurchLines=function(){return [{item:'A',unit:'كرتون',qty:1,bonusQty:1,unitPrice:'120'}]}");
    const form = { c:{value:'SAR'}, p:{value:'مورد البونص'}, d:{value:'2026-12-05'}, dis:{value:'0'}, ex:{value:'0'}, pd:{value:'0'} };
    assert.strictEqual(h.run('addPurchase')(form), true);
    const doc = h.run("ST.book.docs.filter(d=>d.type==='purchase').slice(-1)[0]");
    assert.strictEqual(doc.netMinor, 12000);
    assert.strictEqual(doc.lines[0].qty, 12);
    assert.strictEqual(h.run('ST.stock.A.qty - ' + before), 24);
    assert.strictEqual(h.run("ST.book.docs.filter(d=>d.type==='purchase').slice(-1)[0].supplierInvoiceNo"), '');
  });

  t('purchase sale-price proposal uses the posted weighted-average cost and explicit margin', () => {
    const h = fresh();
    const before = h.run('ST.stock.A.qty');
    h.run("readPurchLines=function(){return [{item:'A',unit:'حبة',qty:1,bonusQty:0,unitPrice:'1000'}]}");
    const form = { c:{value:'YER'}, p:{value:'مورد التسعير'}, d:{value:'2026-12-05'}, dis:{value:'0'}, ex:{value:'0'}, pd:{value:'0'}, pm:{value:'credit'}, updateSale:{checked:true}, margin:{value:'25'} };
    assert.strictEqual(h.run('addPurchase')(form), true);
    const expected = h.run('Math.ceil(ST.stock.A.value / ST.stock.A.qty / 0.75)');
    assert.strictEqual(h.run("ST.items.A.sale.cur"), 'YER');
    assert.strictEqual(h.run("ST.items.A.sale.minor"), expected);
    assert.ok(h.run('ST.stock.A.qty') > before);
  });

  t('sale-price proposal rejects invalid margin without partially posting a purchase', () => {
    const h = fresh();
    h.run("readPurchLines=function(){return [{item:'A',unit:'حبة',qty:1,bonusQty:0,unitPrice:'1000'}]}");
    const docs = h.run('ST.book.docs.length');
    const form = { c:{value:'YER'}, p:{value:'مورد هامش'}, d:{value:'2026-12-05'}, dis:{value:'0'}, ex:{value:'0'}, pd:{value:'0'}, pm:{value:'credit'}, updateSale:{checked:true}, margin:{value:'700'} };
    assert.strictEqual(h.run('addPurchase')(form), false);
    assert.strictEqual(h.run('ST.book.docs.length'), docs);
  });

  t('purchase quick vendor persists and appears in supplier suggestions', () => {
    const h = fresh();
    assert.strictEqual(h.run("addVendorFromPurchase('مورد جديد')"), true);
    assert.ok(h.run("partyList('AP').includes('مورد جديد')"));
    assert.ok(h.run("JSON.parse(localStorage.getItem('albait-erp-TEST-v1')).vendors.some(v=>v.name==='مورد جديد')"));
  });

  t('supplier balance is shown separately by currency', () => {
    const h = fresh();
    h.run("ST.ledger.moves.push({key:'AP:مورد الحساب',party:'مورد الحساب',currency:'SAR',amount:2500,base:1025000,date:'2026-12-05',ref:'T'})");
    assert.strictEqual(h.run("supplierBalanceText('مورد الحساب')"), 'SAR 25.00');
  });

  t('CSV parser handles UTF-8 BOM, quoted commas and embedded line breaks', () => {
    const h = fresh();
    const grid = h.run("purchaseCsvGrid('\\uFEFFname,code,qty,cost\\r\\n\"طبق, مزخرف\",X1,2,5\\r\\n\"صنف\\nمركب\",X2,1,7')");
    assert.strictEqual(grid.length, 3);
    assert.strictEqual(grid[1][0], 'طبق, مزخرف');
    assert.strictEqual(grid[2][0], 'صنف\nمركب');
  });

  t('integrated purchase import matches an existing item by barcode', () => {
    const h = fresh();
    const P = h.run("purchaseImportParseGrid([['اسم الصنف','الباركود','الكمية','الوحدة','سعر الشراء'],['سكر','6281000000028','2','حبة','20']], 'YER','2026-12-05')");
    assert.strictEqual(P.rows[0].code, 'B');
    assert.strictEqual(P.rows[0].isNew, false);
    assert.match(P.rows[0].warnings.join(' '), /الباركود/);
  });

  t('integrated purchase import matches existing item by unique name when barcode/code are blank', () => {
    const h = fresh();
    const P = h.run("purchaseImportParseGrid([['اسم الصنف','الكمية','سعر الشراء'],['زيت','1','25']], 'YER','2026-12-05')");
    assert.strictEqual(P.rows[0].code, 'A');
    assert.strictEqual(P.rows[0].isNew, false);
  });

  t('integrated import flags rows with wrong currency, invalid quantity and ambiguous name', () => {
    const h = fresh();
    h.run("ST.items.D={code:'D',name:'زيت',barcode:'OTHER'}");
    const P = h.run("purchaseImportParseGrid([['اسم الصنف','الرمز','الكمية','سعر الشراء','عملة الشراء'],['زيت','NEW','1','3','SAR'],['مجهول','X3','1.5','3','YER']], 'YER','2026-12-05')");
    assert.ok(P.rows[0].errors.some(e=>e.includes('أكثر من صنف')));
    assert.ok(P.rows[0].errors.some(e=>e.includes('تختلف عن عملة الفاتورة')));
    assert.ok(P.rows[1].errors.some(e=>e.includes('الكمية')));
  });

  t('integrated import preview allows correcting a bad cell and revalidates its row', () => {
    const h = fresh();
    h.run("purchaseImportLoadGrid([['اسم الصنف','الرمز','الكمية','سعر الشراء'],['صنف تصحيح','FIX-1','0','15']], 'fix.csv','YER','2026-12-05')");
    assert.ok(h.run('PUI.rows[0].errors.length > 0'));
    assert.strictEqual(h.run("purchaseImportEditCell(2,'qty','3')"), true);
    assert.strictEqual(h.run('PUI.rows[0].errors.length'), 0);
    assert.strictEqual(h.run('PUI.rows[0].prepared.qty'), 3);
  });

  t('integrated import match-mode change preserves selected supplier context', () => {
    const h = fresh();
    h.run("purchaseImportLoadGrid([['اسم الصنف','الرمز','الكمية','سعر الشراء'],['صنف','CTX-1','1','10']], 'ctx.csv','YER','2026-12-05')");
    h.run("PUI.supplier='مورد محدد'; PUI.vendorInvoice='INV-1'; render=function(){}");
    h.run("purchaseImportSetMatchMode('code')");
    assert.strictEqual(h.run('PUI.supplier'), 'مورد محدد');
    assert.strictEqual(h.run('PUI.vendorInvoice'), 'INV-1');
  });

  t('integrated import rejects changing supplier after file preview', () => {
    const h = fresh();
    h.run("purchaseImportLoadGrid([['اسم الصنف','الرمز','الكمية','سعر الشراء'],['صنف جديد','SUP-CTX','1','5']], 'supplier.csv','YER','2026-12-05')");
    h.run("PUI.supplier='المورد الأول'");
    const before = h.run('Object.keys(ST.items).length');
    const form = importForm({p:{value:'المورد الثاني'}});
    assert.strictEqual(h.run('purchaseImportCommit')(form), false);
    assert.strictEqual(h.run('Object.keys(ST.items).length'), before);
    assert.ok(h.run("PUI !== null"));
  });

  t('integrated import commits a purchase, supplier balance, stock and free bonus atomically', () => {
    const h = fresh();
    const before = h.run("ST.stock.A.qty");
    h.run("purchaseImportLoadGrid([['اسم الصنف','الرمز','الكمية','البونص','الوحدة','سعر الشراء','عملة الشراء','سعر البيع','عملة البيع'],['مقلاة جديدة','NEW-PAN','2','1','حبة','100','YER','150','YER']], 'pan.csv','YER','2026-12-05')");
    const form = importForm();
    assert.strictEqual(h.run('purchaseImportCommit')(form), true);
    assert.ok(h.run("ST.items['NEW-PAN'] && ST.items['NEW-PAN'].name==='مقلاة جديدة'"));
    assert.strictEqual(h.run("ST.stock['NEW-PAN'].qty"), 3);
    const doc = h.run("ST.book.docs.filter(d=>d.type==='purchase').slice(-1)[0]");
    assert.strictEqual(doc.supplierInvoiceNo, 'SUP-778');
    assert.strictEqual(doc.importFile, 'pan.csv');
    assert.strictEqual(doc.netMinor, 200);
    assert.ok(h.run("ST.ledger.moves.some(m=>m.key==='AP:مورد استيراد')"));
    assert.strictEqual(h.run("PUI"), null);
    assert.strictEqual(h.run('ST.stock.A.qty'), before);
  });

  t('integrated import can suggest YER prices from weighted average for rows without a sale price', () => {
    const h = fresh();
    h.run("purchaseImportLoadGrid([['اسم الصنف','الرمز','الكمية','سعر الشراء','سعر البيع'],['صنف بلا سعر','SUG-1','2','500','']], 'suggest.csv','YER','2026-12-05')");
    const form = importForm({updateSale:{checked:true}, margin:{value:'30'}, total:{value:'1000'}});
    assert.strictEqual(h.run('purchaseImportCommit')(form), true);
    const expected = h.run("Math.ceil(ST.stock['SUG-1'].value / ST.stock['SUG-1'].qty / 0.7)");
    assert.strictEqual(h.run("ST.items['SUG-1'].sale.cur"), 'YER');
    assert.strictEqual(h.run("ST.items['SUG-1'].sale.minor"), expected);
  });

  t('integrated import refuses any row errors and does not create stock or items', () => {
    const h = fresh();
    h.run("purchaseImportLoadGrid([['اسم الصنف','الرمز','الكمية','سعر الشراء','عملة الشراء'],['صنف خاطئ','BAD-1','1','5','SAR']], 'bad.csv','YER','2026-12-05')");
    const before = h.run('Object.keys(ST.items).length');
    assert.strictEqual(h.run('purchaseImportCommit')(importForm()), false);
    assert.strictEqual(h.run('Object.keys(ST.items).length'), before);
    assert.ok(h.run('PUI.rows[0].errors.length > 0'));
  });

  t('integrated import rolls back items, stock, documents and ledger when core rejects a closed period', () => {
    const h = fresh();
    h.run("purchaseImportLoadGrid([['اسم الصنف','الرمز','الكمية','سعر الشراء'],['صنف جديد','ROLL-1','1','5']], 'roll.csv','YER','2026-12-05')");
    h.run("ST.book.closedThrough='2026-12-05'");
    const items = h.run('Object.keys(ST.items).length'), docs = h.run('ST.book.docs.length'), moves = h.run('ST.ledger.moves.length');
    assert.strictEqual(h.run('purchaseImportCommit')(importForm({total:{value:'5'}})), false);
    assert.strictEqual(h.run('Object.keys(ST.items).length'), items);
    assert.strictEqual(h.run('ST.book.docs.length'), docs);
    assert.strictEqual(h.run('ST.ledger.moves.length'), moves);
    assert.ok(h.run('PUI !== null'));
  });

  t('purchase and integrated import screens render responsive workflow elements', () => {
    const h = fresh();
    const manual = h.run('vPurchases()');
    assert.match(manual, /إضافة مورد/);
    assert.match(manual, /باركود \/ كود الصنف/);
    assert.match(manual, /بونص مجاني/);
    assert.match(manual, /استعادة مسودة/);
    assert.match(manual, /تحديث سعر البيع بعد الاعتماد/);
    assert.match(manual, /هامش الربح المقترح/);
    h.run("PUR_TAB='items'");
    const imp = h.run('vPurchases()');
    assert.match(imp, /استيراد أصناف ضمن فاتورة شراء/);
    assert.match(imp, /\.xlsx/);
    assert.match(imp, /\.csv/);
    assert.match(imp, /تصدير الصفوف الخاطئة/);
    assert.match(imp, /المستودع الافتراضي/);
    assert.match(imp, /تحميل نموذج Excel الرسمي/);
  });

  t('POS screen displays unit selector and keyboard shortcuts help', () => {
    const h = fresh();
    const html = h.run('vSales()');
    assert.match(html, /saleBc/);
    assert.match(h.run('lineRow(true)'), /class="un"/);
    assert.match(h.run('posHotkeys.toString()'), /F2/);
    assert.match(h.run('posHotkeys.toString()'), /F4/);
    assert.match(html, /Ctrl\+Shift\+P/);
  });


  t('purchase import posts lines to different warehouses inside one real invoice', () => {
    const h = fresh();
    h.run("ST.warehouses.push({id:'branch',name:'الفرع',active:true}); ST.warehouseStocks.branch={}");
    h.run("purchaseImportLoadGrid([['اسم الصنف','الرمز الداخلي','الكمية','الوحدة','سعر الشراء','المستودع'],['زيت','A','2','حبة','100','main'],['سكر','B','3','حبة','200','الفرع']], 'multi.xlsx','YER','2026-12-05')");
    h.run("PUI.supplier='مورد استيراد'; PUI.vendorInvoice='MULTI-01'; PUI.defaultWarehouse='main'");
    const form = importForm({vendorInvoice:{value:'MULTI-01'}, total:{value:'800'}});
    assert.strictEqual(h.run('purchaseImportCommit')(form), true);
    const doc = h.run("ST.book.docs.filter(d=>d.type==='purchase').slice(-1)[0]");
    assert.deepStrictEqual(h.run("JSON.stringify(ST.book.docs.filter(d=>d.type==='purchase').slice(-1)[0].lines.map(l=>l.warehouse))"), '["main","branch"]');
    assert.strictEqual(h.run("ST.warehouseStocks.main.A.qty > 0"), true);
    assert.strictEqual(h.run("ST.warehouseStocks.branch.B.qty"), 3);
    assert.strictEqual(h.run('ERP.trialBalance(ST.book).balanced'), true);
    const register = h.run('vPurchases()');
    assert.match(register, /المستودعات/);
    assert.match(register, /الفرع/);
  });

  t('new item requires explicit approval and explicit pack factor, then bonus enters same warehouse free', () => {
    const h = fresh();
    h.run("ST.warehouses.push({id:'branch',name:'الفرع',active:true}); ST.warehouseStocks.branch={}");
    h.run("purchaseImportLoadGrid([['اسم الصنف','الرمز الداخلي','الكمية','وحدة الشراء','البونص المجاني','سعر الشراء','المستودع','معامل التحويل للصنف الجديد'],['صنف جديد','NEW-SH','2','شدة','1','60','branch','6']], 'new.xlsx','YER','2026-12-05')");
    h.run("PUI.supplier='مورد استيراد'; PUI.vendorInvoice='NEW-01'; PUI.defaultWarehouse='main'");
    const before = h.run('ST.book.docs.length');
    const noApproval = importForm({approveNewItems:{checked:false}});
    assert.strictEqual(h.run('purchaseImportCommit')(noApproval), false);
    assert.strictEqual(h.run("!!ST.items['NEW-SH']"), false);
    assert.strictEqual(h.run('ST.book.docs.length'), before);
    assert.strictEqual(h.run('purchaseImportCommit')(importForm({vendorInvoice:{value:'NEW-01'}, total:{value:'120'}})), true);
    assert.strictEqual(h.run("ST.items['NEW-SH'].packs.شدة"), 6);
    assert.strictEqual(h.run("ST.warehouseStocks.branch['NEW-SH'].qty"), 18);
    assert.strictEqual(h.run("ST.stock['NEW-SH'].qty"), 18);
    const doc = h.run("ST.book.docs.filter(d=>d.type==='purchase').slice(-1)[0]");
    assert.strictEqual(doc.lines[0].qty, 12, 'paid qty is two shaddas');
    assert.strictEqual(doc.netMinor, 120, 'bonus is not part of supplier invoice value');
  });

  t('dozen conversion is fixed at twelve and item-specific carton/shadda factors stay independent', () => {
    const h = fresh();
    const p = h.run("purchaseImportParseGrid([['اسم الصنف','الرمز','الكمية','الوحدة','سعر الشراء'],['زيت','A','2','كرتون','1200'],['سكر','B','3','شدة','40'],['زيت','A','1','درزن','1200']], 'YER','2026-12-05')");
    assert.strictEqual(p.rows[0].prepared.qty, 24);
    assert.strictEqual(p.rows[1].prepared.qty, 12);
    assert.strictEqual(p.rows[2].prepared.qty, 12);
    assert.strictEqual(p.rows[0].prepared.unitPrice, '100');
    assert.strictEqual(p.rows[1].prepared.unitPrice, '10');
  });

  t('unknown warehouse, undefined item unit and total mismatch block approval without changes', () => {
    const h = fresh();
    h.run("purchaseImportLoadGrid([['اسم الصنف','الرمز','الكمية','الوحدة','سعر الشراء','المستودع'],['زيت','A','1','كرتون','120','missing']], 'badwh.xlsx','YER','2026-12-05')");
    assert.ok(h.run('PUI.rows[0].errors.some(e=>e.includes("المستودع غير موجود"))'));
    h.run("purchaseImportLoadGrid([['اسم الصنف','الرمز','الكمية','الوحدة','سعر الشراء'],['سكر','B','1','كرتون','120']], 'badunit.xlsx','YER','2026-12-05')");
    assert.ok(h.run('PUI.rows[0].errors.some(e=>e.includes("معامل تحويل معروف"))'));
    h.run("purchaseImportLoadGrid([['اسم الصنف','الرمز','الكمية','سعر الشراء'],['زيت','A','1','100']], 'total.xlsx','YER','2026-12-05')");
    h.run("PUI.supplier='مورد استيراد'; PUI.vendorInvoice='TOTAL-01'");
    const before = h.run('ST.book.docs.length');
    assert.strictEqual(h.run('purchaseImportCommit')(importForm({total:{value:'999'}})), false);
    assert.strictEqual(h.run('ST.book.docs.length'), before);
  });

  t('supplier invoice number and supplier prevent duplicate posting on repeated upload', () => {
    const h = fresh();
    const grid = [['اسم الصنف','الرمز','الكمية','سعر الشراء'],['زيت','A','1','100']];
    h.run('purchaseImportLoadGrid(' + JSON.stringify(grid) + ", 'dup.xlsx','YER','2026-12-05')");
    h.run("PUI.supplier='مورد استيراد'; PUI.vendorInvoice='DUP-SUP-01'");
    assert.strictEqual(h.run('purchaseImportCommit')(importForm({vendorInvoice:{value:'DUP-SUP-01'}, total:{value:'100'}})), true);
    h.run('purchaseImportLoadGrid(' + JSON.stringify(grid) + ", 'dup.xlsx','YER','2026-12-05')");
    h.run("PUI.supplier='مورد استيراد'; PUI.vendorInvoice='DUP-SUP-01'");
    const docs = h.run("ST.book.docs.filter(d=>d.type==='purchase').length");
    assert.strictEqual(h.run('purchaseImportCommit')(importForm({vendorInvoice:{value:'DUP-SUP-01'}, total:{value:'100'}})), false);
    assert.strictEqual(h.run("ST.book.docs.filter(d=>d.type==='purchase').length"), docs);
  });

  t('all five supported invoice currencies require the exact dated rate and post through ERP.purchase', () => {
    for (const cur of ['YER','SAR','USD','OMR','AED']) {
      const h = fresh();
      if (cur !== 'YER') h.run("ST.rates.push({currency:'" + cur + "',date:'2026-12-05',rate:'400',source:'TEST'})");
      h.run("purchaseImportLoadGrid([['اسم الصنف','الرمز','الكمية','سعر الشراء','عملة الشراء'],['زيت','A','1','10','" + cur + "']], 'cur.xlsx','" + cur + "','2026-12-05')");
      h.run("PUI.supplier='مورد استيراد'; PUI.vendorInvoice='CUR-" + cur + "'");
      assert.strictEqual(h.run('purchaseImportCommit')(importForm({c:{value:cur},vendorInvoice:{value:'CUR-' + cur},total:{value:'10'}})), true, cur);
      assert.strictEqual(h.run("ST.book.docs.filter(d=>d.type==='purchase').slice(-1)[0].currency"), cur);
    }
    const h = fresh();
    h.run('ST.rates=[]');
    h.run("purchaseImportLoadGrid([['اسم الصنف','الرمز','الكمية','سعر الشراء'],['زيت','A','1','10']], 'no-rate.xlsx','SAR','2026-12-05')");
    h.run("PUI.supplier='مورد استيراد'; PUI.vendorInvoice='NO-RATE'");
    assert.strictEqual(h.run('purchaseImportCommit')(importForm({c:{value:'SAR'},vendorInvoice:{value:'NO-RATE'},total:{value:'10'}})), false);
  });


  t('cash and partial purchase payment use the core cash/AP paths correctly', () => {
    const h = fresh();
    h.run("ERP.countCash(ctx(),{id:'INIT-CASH',date:'2026-12-04',currency:'YER',counted:'100000',by:'TEST'})");
    h.run("purchaseImportLoadGrid([['اسم الصنف','الرمز','الكمية','سعر الشراء'],['زيت','A','1','100']], 'cash.xlsx','YER','2026-12-05')");
    h.run("PUI.supplier='مورد استيراد'; PUI.vendorInvoice='CASH-01'");
    const cashBefore = h.run("ERP.cashBal(ST.book,'YER')");
    assert.strictEqual(h.run('purchaseImportCommit')(importForm({pm:{value:'cash'},total:{value:'100'},vendorInvoice:{value:'CASH-01'}})), true);
    const cashDoc = h.run("ST.book.docs.filter(d=>d.type==='purchase').slice(-1)[0]");
    assert.strictEqual(cashDoc.paidMinor, 100);
    assert.strictEqual(cashDoc.restMinor, 0);
    assert.strictEqual(h.run("ERP.cashBal(ST.book,'YER')"), cashBefore - 100);
    assert.strictEqual(h.run("ST.ledger.moves.filter(m=>m.key==='AP:مورد استيراد').length"), 0);
    h.run("purchaseImportLoadGrid([['اسم الصنف','الرمز','الكمية','سعر الشراء'],['سكر','B','1','50']], 'partial.xlsx','YER','2026-12-05')");
    h.run("PUI.supplier='مورد استيراد'; PUI.vendorInvoice='PART-01'");
    const partialBefore = h.run("ERP.cashBal(ST.book,'YER')");
    assert.strictEqual(h.run('purchaseImportCommit')(importForm({pm:{value:'partial'},pd:{value:'20'},total:{value:'50'},vendorInvoice:{value:'PART-01'}})), true);
    const partialDoc = h.run("ST.book.docs.filter(d=>d.type==='purchase').slice(-1)[0]");
    assert.strictEqual(partialDoc.paidMinor, 20);
    assert.strictEqual(partialDoc.restMinor, 30);
    assert.strictEqual(h.run("ERP.cashBal(ST.book,'YER')"), partialBefore - 20);
    assert.strictEqual(h.run("ST.ledger.moves.some(m=>m.key==='AP:مورد استيراد' && m.amount===30)"), true);
  });

  t('barcode ambiguity is refused and an unknown barcode can identify a reviewed new item', () => {
    const h = fresh();
    h.run("ST.items.C={code:'C',name:'زيت آخر',barcode:ST.items.A.barcode};");
    let p = h.run("purchaseImportParseGrid([['اسم الصنف','الباركود','الكمية','سعر الشراء'],['زيت مجهول',ST.items.A.barcode,'1','10']], 'YER','2026-12-05')");
    assert.ok(p.rows[0].errors.some(e=>e.includes('أكثر من صنف')));
    p = h.run("purchaseImportParseGrid([['اسم الصنف','الرمز','الباركود','الكمية','سعر الشراء'],['صنف جديد','BAR-NEW','6281999999999','1','10']], 'YER','2026-12-05')");
    assert.strictEqual(p.rows[0].isNew, true);
    assert.strictEqual(p.rows[0].errors.length, 0);
  });

  t('preview parsing and cancellation do not change items, stock, documents, or journal', () => {
    const h = fresh();
    const before = h.run("JSON.stringify({items:Object.keys(ST.items).length,stock:ST.stock.A.qty,docs:ST.book.docs.length,entries:ST.book.entries.length,ledger:ST.ledger.moves.length})");
    h.run("purchaseImportLoadGrid([['اسم الصنف','الرمز','الكمية','سعر الشراء'],['صنف معاينة','PREVIEW-1','1','10']], 'preview.xlsx','YER','2026-12-05')");
    const during = h.run("JSON.stringify({items:Object.keys(ST.items).length,stock:ST.stock.A.qty,docs:ST.book.docs.length,entries:ST.book.entries.length,ledger:ST.ledger.moves.length})");
    assert.strictEqual(during, before);
    h.run('PUI=null');
    const after = h.run("JSON.stringify({items:Object.keys(ST.items).length,stock:ST.stock.A.qty,docs:ST.book.docs.length,entries:ST.book.entries.length,ledger:ST.ledger.moves.length})");
    assert.strictEqual(after, before);
  });


  t('a new item code cannot be duplicated across warehouses in the same import', () => {
    const h = fresh();
    h.run("ST.warehouses.push({id:'branch',name:'الفرع',active:true}); ST.warehouseStocks.branch={}");
    const p = h.run("purchaseImportParseGrid([['اسم الصنف','الرمز','الكمية','سعر الشراء','المستودع'],['صنف جديد','NEW-DUP','1','10','main'],['صنف جديد','NEW-DUP','1','10','branch']], 'YER','2026-12-05')");
    assert.ok(p.rows.every(r=>r.errors.some(e=>e.includes('الصنف الجديد مكرر'))));
  });

  console.log(`\n${pass} passed, ${fails.length} failed`);
  if (fails.length) process.exit(1);
})();
