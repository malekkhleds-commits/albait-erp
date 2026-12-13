"""اختبار متصفح لاستيراد أصناف ضمن فاتورة شراء فعلية، بما في ذلك القالب والمعاينة والإلغاء والمستودعات."""
import pathlib, tempfile, json, threading, os
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright, expect
import openpyxl

ROOT = pathlib.Path(__file__).resolve().parents[1]
class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args): pass
os.chdir(ROOT)
server = ThreadingHTTPServer(('127.0.0.1', 8765), QuietHandler)
threading.Thread(target=server.serve_forever, daemon=True).start()
APP = 'http://localhost:8765/app/index.html'
WORK = pathlib.Path(tempfile.mkdtemp(prefix='albait-purchase-import-'))
errors = []

def make_xlsx(path, rows):
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = 'أصناف الشراء'
    ws.append(['اسم الصنف','الرمز الداخلي','الباركود','الكمية','وحدة الشراء','البونص المجاني',
               'سعر الشراء','عملة الشراء','سعر البيع','عملة البيع','المستودع','معامل التحويل للصنف الجديد'])
    for row in rows:
        ws.append(row)
    wb.save(path)

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None, args=['--no-sandbox'])
    context = browser.new_context(viewport={'width': 1365, 'height': 1000}, locale='ar-SA', accept_downloads=True)
    page = context.new_page()
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(APP)
    page.evaluate("localStorage.clear()")
    page.reload()
    page.evaluate("""() => {
      seedData(); ST.me='u1';
      ST.warehouses.push({id:'branch',name:'الفرع',active:true});
      ST.warehouseStocks.branch={};
      save(); TAB='purchases'; PUR_TAB='items'; render();
    }""")
    expect(page.locator('#purchaseImportForm')).to_be_visible()

    # النموذج الرسمي قابل للتنزيل ويحتوي على جميع الحقول التي يقرأها المستورد.
    with page.expect_download() as download_info:
        page.get_by_role('button', name='تحميل نموذج Excel الرسمي').click()
    template_path = WORK / 'official-template.xlsx'
    download_info.value.save_as(str(template_path))
    template = openpyxl.load_workbook(template_path, data_only=True)
    headers = [c.value for c in template['أصناف الشراء'][1]]
    assert headers == ['اسم الصنف','الرمز الداخلي','الباركود','الكمية','وحدة الشراء','البونص المجاني',
                       'سعر الشراء','عملة الشراء','سعر البيع','عملة البيع','المستودع','معامل التحويل للصنف الجديد'], headers
    print('PASS official Excel template downloads with all parsed columns')

    file_path = WORK / 'multi-warehouse.xlsx'
    make_xlsx(file_path, [
        ['زيت','A',None,2,'حبة',0,100,'YER',None,None,'main',None],
        ['سكر','B',None,3,'حبة',0,200,'YER',None,None,'الفرع',None],
    ])
    form = page.locator('#purchaseImportForm')
    form.locator('[name="p"]').fill('مورد المتصفح')
    form.locator('[name="vendorInvoice"]').fill('E2E-2026-001')
    form.locator('[name="d"]').fill('2026-12-05')
    form.locator('[name="c"]').select_option('YER')
    form.locator('[name="warehouse"]').select_option('main')
    before = page.evaluate("({docs:ST.book.docs.length, stockA:ST.stock.A.qty, stockB:ST.stock.B.qty, entries:ST.book.entries.length})")
    form.locator('input[type=file]').set_input_files(str(file_path))
    page.wait_for_function("window.PUI && window.PUI.rows.length===2 && window.PUI.rows.every(r=>r.errors.length===0)")
    expect(page.locator('#purchaseImportForm')).to_contain_text('الفرع')
    after_preview = page.evaluate("({docs:ST.book.docs.length, stockA:ST.stock.A.qty, stockB:ST.stock.B.qty, entries:ST.book.entries.length})")
    assert before == after_preview, (before, after_preview)
    print('PASS preview has no stock, document, or accounting side effects')

    # إلغاء المعاينة لا يغيّر أي شيء.
    page.get_by_role('button', name='إلغاء المعاينة').click()
    assert page.evaluate("PUI === null")
    after_cancel = page.evaluate("({docs:ST.book.docs.length, stockA:ST.stock.A.qty, stockB:ST.stock.B.qty, entries:ST.book.entries.length})")
    assert before == after_cancel
    print('PASS cancelling preview leaves the system unchanged')

    # إعادة الرفع والاعتماد.
    form = page.locator('#purchaseImportForm')
    form.locator('[name="p"]').fill('مورد المتصفح')
    form.locator('[name="vendorInvoice"]').fill('E2E-2026-001')
    form.locator('[name="d"]').fill('2026-12-05')
    form.locator('[name="c"]').select_option('YER')
    form.locator('[name="warehouse"]').select_option('main')
    form.locator('input[name="total"]').fill('800')
    form.locator('input[type=file]').set_input_files(str(file_path))
    page.wait_for_function("window.PUI && window.PUI.rows.length===2 && window.PUI.rows.every(r=>r.errors.length===0)")
    page.get_by_role('button', name='اعتماد وترحيل كفاتورة شراء').click()
    page.wait_for_function("ST.book.docs.some(d=>d.type==='purchase' && d.supplierInvoiceNo==='E2E-2026-001')")
    result = page.evaluate("""() => {
      const d=ST.book.docs.filter(x=>x.type==='purchase').slice(-1)[0];
      return {id:d.id, warehouses:d.lines.map(x=>x.warehouse), stockA:ST.warehouseStocks.main.A.qty,
        stockB:ST.warehouseStocks.branch.B.qty, supplier:d.party, total:d.netMinor,
        payable:ST.ledger.moves.some(m=>m.key==='AP:'+d.party), balanced:ERP.trialBalance(ST.book).balanced};
    }""")
    assert result['warehouses'] == ['main','branch'], result
    assert result['stockB'] == 3 and result['stockA'] > 0, result
    assert result['supplier'] == 'مورد المتصفح' and result['total'] == 800, result
    assert result['payable'] and result['balanced'], result
    print('PASS committed one real purchase invoice with per-line warehouses, AP, and balanced journal')

    # لا يُسمح بإنشاء صنف جديد قبل الموافقة الصريحة.
    page.evaluate("TAB='purchases'; PUR_TAB='items'; PUI=null; render()")
    new_file = WORK / 'new-item.xlsx'
    make_xlsx(new_file, [['صنف جديد','E2E-NEW',None,2,'شدة',1,60,'YER',None,None,'branch',6]])
    form = page.locator('#purchaseImportForm')
    form.locator('[name="p"]').fill('مورد المتصفح')
    form.locator('[name="vendorInvoice"]').fill('E2E-2026-002')
    form.locator('[name="d"]').fill('2026-12-05')
    form.locator('[name="c"]').select_option('YER')
    form.locator('[name="warehouse"]').select_option('main')
    form.locator('input[name="total"]').fill('120')
    form.locator('input[type=file]').set_input_files(str(new_file))
    page.wait_for_function("window.PUI && window.PUI.rows.length===1 && window.PUI.rows[0].errors.length===0")
    assert page.evaluate("!ST.items['E2E-NEW'] && ST.stock['E2E-NEW']===undefined")
    page.locator('input[name="approveNewItems"]').check()
    page.get_by_role('button', name='اعتماد وترحيل كفاتورة شراء').click()
    page.wait_for_function("!!ST.items['E2E-NEW']")
    new_result = page.evaluate("({pack:ST.items['E2E-NEW'].packs['شدة'],qty:ST.warehouseStocks.branch['E2E-NEW'].qty})")
    assert new_result == {'pack':6,'qty':18}, new_result
    print('PASS new item is created only after explicit approval and uses supplied per-item conversion')

    assert not errors, errors
    print('ALL PURCHASE IMPORT BROWSER CHECKS PASSED')
    browser.close()
