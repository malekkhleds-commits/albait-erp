# اختبار المتصفح لفواتير الشراء: التبويبات، وحدة السطر، رفع ملف Excel حقيقي، المعاينة، الترحيل.
# يتطلب خادماً محلياً للمجلد app على المنفذ 8766.
import sys, openpyxl, tempfile, os
OUTDIR = os.environ.get('E2E_OUT', tempfile.gettempdir())
from playwright.sync_api import sync_playwright
res = []
def check(n, ok, d=''):
    res.append(bool(ok)); print(('PASS ' if ok else 'FAIL ') + n + (' — ' + str(d) if d else ''))
# ملف Excel حقيقي: فاتورتان، إحداهما بالكرتون والأخرى بالحبة
wb = openpyxl.Workbook(); ws = wb.active; ws.title = 'الفواتير'
ws.append(['رقم الفاتورة*', 'المورد*', 'التاريخ*', 'العملة*', 'الصنف*', 'الوحدة', 'الكمية*', 'سعر الوحدة*', 'الخصم', 'مصاريف إضافية', 'المدفوع الآن'])
ws.append(['INV1', 'مورد أ', '2026-12-01', 'SAR', 'زيت', 'كرتون', 2, 120, 0, 0, 0])
ws.append(['INV1', 'مورد أ', '2026-12-01', 'SAR', '6281000000028', 'حبة', 5, 10, 0, 0, 0])
ws.append(['INV2', 'مورد ب', '2026-12-01', 'SAR', 'سكر', 'شدة', 1, 40, 0, 0, 0])
path = os.path.join(tempfile.mkdtemp(), 'purchases.xlsx'); wb.save(path)
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 1100, 'height': 900})
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept())
    pg.goto('http://127.0.0.1:8766/index.html')
    pg.evaluate("localStorage.clear(); seedData(); save();"); pg.reload()
    pg.evaluate("ST.items.A.packs={كرتون:12,شدة:4}; ST.items.B.packs={شدة:4}; save();"); pg.reload()
    pg.evaluate("go('purchases')"); pg.wait_for_timeout(150)
    check('purchases page shows the four tabs', all(pg.query_selector(f'button:has-text("{t}")') for t in ['فاتورة شراء', 'بالحبة', 'فواتير شراء Excel', 'استيراد أصناف ضمن شراء']))
    check('manual invoice line has a unit selector with كرتون/شدة/حبة',
          pg.evaluate("Array.prototype.map.call(document.querySelectorAll('#lines .un option'), function(o){return o.value}).join(',')") == 'حبة,شدة,كرتون')
    pg.click('button:has-text("بالحبة")'); pg.wait_for_timeout(150)
    check('piece tab fixes the unit to حبة (no selector)', pg.query_selector('#lines .un') is None and 'حبة' in pg.inner_text('#lines'))
    pg.click('button:has-text("فواتير شراء Excel")'); pg.wait_for_timeout(150)
    pg.set_input_files('input[type=file][accept=".xlsx"]', path); pg.wait_for_timeout(400)
    check('preview shows two invoices and no errors', 'معاينة فواتير الشراء' in pg.inner_text('#main') and 'الفواتير: 2' in pg.inner_text('#main'))
    btn = pg.query_selector('button:has-text("اعتماد وترحيل 2 فاتورة")')
    check('commit button enabled for a clean file', btn is not None and btn.is_enabled())
    stock_before = pg.evaluate("ST.stock.A.qty"); docs_before = pg.evaluate("ST.book.docs.filter(function(d){return d.type==='purchase'}).length")
    btn.click(); pg.wait_for_timeout(300)
    check('commit posted both invoices', pg.evaluate("ST.book.docs.filter(function(d){return d.type==='purchase'}).length") == docs_before + 2)
    check('carton line increased the oil stock by 24 pieces', pg.evaluate("ST.stock.A.qty") - stock_before == 24)
    check('result box reports success', 'تم ترحيل 2 فاتورة شراء' in pg.inner_text('#main'))
    pg.evaluate("go('items')"); pg.wait_for_timeout(120)
    pg.click("#itemTable tr:has-text('زيت') button:has-text('تفاصيل')"); pg.wait_for_timeout(150)
    check('item detail shows pack factors and an edit form', 'شدة = 4 حبة' in pg.inner_text('#main') and 'حفظ الوحدات' in pg.inner_text('#main'))

    # ---- استيراد أصناف وكميات ضمن فاتورة شراء حقيقية ----
    import csv
    import_path = os.path.join(tempfile.mkdtemp(), 'purchase-items.csv')
    with open(import_path, 'w', encoding='utf-8-sig', newline='') as fh:
        wr = csv.writer(fh)
        wr.writerow(['اسم الصنف','الرمز','الباركود','الكمية','الوحدة','البونص','سعر الشراء','عملة الشراء','سعر البيع','عملة البيع'])
        wr.writerow(['صنف استيراد متكامل','E2E-IMPORT-1','',0,'حبة',1,100,'YER','','YER'])
    pg.evaluate("go('purchases')"); pg.wait_for_timeout(120)
    pg.click('button:has-text("استيراد أصناف ضمن شراء")'); pg.wait_for_timeout(120)
    form = pg.locator('#purchaseImportForm')
    form.locator('input[name=p]').fill('مورد الاستيراد')
    form.locator('input[name=d]').fill('2026-12-01')
    form.locator('select[name=c]').select_option('YER')
    import_docs = pg.evaluate("ST.book.docs.filter(d=>d.type==='purchase').length")
    stock_before = pg.evaluate("ST.stock['E2E-IMPORT-1'] ? ST.stock['E2E-IMPORT-1'].qty : 0")
    pg.set_input_files('#purchaseImportForm input[type=file]', import_path); pg.wait_for_timeout(250)
    check('integrated import preview flags invalid quantity before posting', 'خطأ' in pg.inner_text('#purchaseImportForm'))
    pg.evaluate("purchaseImportEditCell(2,'qty','2')"); pg.wait_for_timeout(120)
    check('integrated import inline correction revalidates the row', 'خطأ' not in pg.inner_text('#purchaseImportForm'))
    pg.click('#purchaseImportForm button[type=submit]'); pg.wait_for_timeout(250)
    check('integrated import posts a purchase linked to the selected vendor', pg.evaluate("ST.book.docs.filter(d=>d.type==='purchase').length") == import_docs + 1 and pg.evaluate("ST.book.docs.filter(d=>d.type==='purchase').slice(-1)[0].party") == 'مورد الاستيراد')
    check('integrated import posts purchased and free bonus quantities', pg.evaluate("ST.stock['E2E-IMPORT-1'].qty") - stock_before == 3)
    check('no horizontal page overflow at 390px', pg.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth"))
    check('no JavaScript errors', not errs, errs[:2])
    pg.screenshot(path=os.path.join(OUTDIR, 'purchase_import.png'), full_page=True)
    b.close()
print(f'{sum(res)}/{len(res)} purchase browser checks passed')
sys.exit(0 if all(res) else 1)
