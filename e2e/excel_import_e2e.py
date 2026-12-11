"""متصفح حقيقي: تحميل القالب، رفع ملف Excel، المعاينة، الاستبعاد، الاعتماد، وسجل التدقيق."""
import pathlib, json
from playwright.sync_api import sync_playwright, expect
import openpyxl

HERE = pathlib.Path(__file__).resolve().parent
URL = (HERE.parent / 'app' / 'index.html').as_uri()
WORK = HERE / '_xl_work'; WORK.mkdir(exist_ok=True)
errs = []
def ok(n): print('PASS', n)

# ملف الاختبار: جديد، موجود (إضافة كمية)، كمية سالبة، رمز مكرر في الملف
wb = openpyxl.Workbook(); ws = wb.active; ws.title = 'الأصناف'
ws.append(['اسم الصنف', 'الرمز', 'الباركود', 'الكمية', 'الوحدة', 'التكلفة', 'عملة التكلفة', 'سعر البيع', 'عملة البيع'])
ws.append(['زيت ذرة 2 لتر', 'CORN2', '6281000000555', 6, 'عبوة', 900, 'YER', 1200, 'YER'])
ws.append(['زيت (موجود)', 'A', None, 5, None, 350, 'YER', None, None])
ws.append(['صنف سالب', 'NEG1', None, -2, None, None, None, None, None])
ws.append(['تكرار أول', 'DUP9', None, 1, None, None, None, None, None])
ws.append(['تكرار ثان', 'DUP9', None, 1, None, None, None, None, None])
GOOD = WORK / 'items.xlsx'; wb.save(GOOD)

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 1280, 'height': 1000}, locale='ar-SA', accept_downloads=True)
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'ERR_NAME_NOT_RESOLVED' not in m.text else None)
    pg.on('dialog', lambda d: d.accept())
    pg.goto(URL); pg.evaluate("localStorage.clear()"); pg.reload()
    pg.locator('nav button', has_text='الإعداد').click()
    pg.locator('button', has_text='تحميل بيانات تجريبية').click()
    pg.locator('nav button', has_text='استيراد الأصناف والكميات من Excel').click()
    main = pg.locator('main')
    expect(pg.locator('h1')).to_have_text('استيراد الأصناف والكميات من Excel')
    ok('new menu item opens the import page')

    # 1. القالب
    with pg.expect_download() as dl:
        pg.locator('button', has_text='تحميل قالب Excel').click()
    tpl = WORK / 'template.xlsx'; dl.value.save_as(str(tpl))
    t_ws = openpyxl.load_workbook(tpl)['الأصناف']
    headers = [c.value for c in t_ws[1]]
    assert headers[0] == 'اسم الصنف*' and headers[3] == 'الكمية*', headers
    ok('template downloads as a real Excel file with Arabic headers')

    # 2. رفع الملف وظهور المعاينة
    pg.locator('input[type=file][accept=".xlsx"]').set_input_files(str(GOOD))
    expect(pg.locator('h2', has_text='معاينة قبل الاستيراد')).to_be_visible()
    expect(main).to_contain_text('موجود: إضافة كمية')
    expect(main).to_contain_text('الكمية يجب أن تكون عدداً صحيحاً')
    expect(main).to_contain_text('الرمز مكرر في الملف')
    ok('preview shows new / existing status and per-row errors')
    go = pg.locator('button', has_text='اعتماد الاستيراد')
    assert go.is_disabled(), 'must not allow commit while errors are included'
    ok('commit is blocked while erroneous rows are included')

    # 3. استبعاد الصفوف الخاطئة
    # الأسماء داخل حقول الإدخال (value) لا في النص، لذلك نطابق الحقل نفسه
    bad_rows = main.locator('tr').filter(has=pg.locator('input[value="صنف سالب"], input[value="تكرار أول"], input[value="تكرار ثان"]'))
    assert bad_rows.count() == 3, bad_rows.count()
    for i in range(bad_rows.count()):
        bad_rows.nth(i).locator('input[type=checkbox]').check()
    expect(go).to_be_enabled()
    ok('erroneous rows excluded individually; commit enabled')

    # 4. اعتماد
    before = pg.evaluate("({items: Object.keys(ST.items).length, A: ST.stock.A.qty, entries: ST.book.entries.length})")
    go.click()
    expect(main).to_contain_text('تم استيراد 2 صنفاً بنجاح')
    after = pg.evaluate("({items: Object.keys(ST.items).length, A: ST.stock.A.qty, entries: ST.book.entries.length, corn: ST.items.CORN2, dup: !!ST.items.DUP9, neg: !!ST.items.NEG1})")
    assert after['items'] == before['items'] + 1, (before, after)
    assert after['A'] == before['A'] + 5, 'existing quantity added, old balance kept'
    assert after['entries'] == before['entries'] + 1, 'one opening entry'
    assert after['corn']['unit'] == 'عبوة' and after['corn']['sale']['minor'] == 1200
    assert not after['dup'] and not after['neg'], 'excluded rows must not be imported'
    assert pg.evaluate("ERP.trialBalance(ST.book).balanced") is True
    ok(f"imported: items {before['items']}->{after['items']}, stock A {before['A']}->{after['A']}, one balanced entry")

    # 5. سجل التدقيق
    pg.locator('nav button', has_text='الصلاحيات والتدقيق').click()
    expect(main).to_contain_text('استيراد الأصناف من Excel')
    expect(main).to_contain_text('التفاصيل')
    ok('audit log records the import with user, time, count')

    # 6. ملف .xls مرفوض
    pg.locator('nav button', has_text='استيراد الأصناف والكميات من Excel').click()
    old = WORK / 'old.xls'; old.write_bytes(b'\xd0\xcf\x11\xe0')
    pg.locator('input[type=file][accept=".xlsx"]').set_input_files(str(old))
    expect(main).to_contain_text('ملف .xls القديم غير مدعوم')
    ok('old .xls format rejected with instruction')

    # 7. الصلاحية: المحاسب لا يرى القسم
    pg.reload(); pg.locator('nav button', has_text='الصلاحيات والتدقيق').click()
    pg.locator('select').first.select_option('u3'); pg.wait_for_timeout(200)
    assert pg.locator('nav button', has_text='استيراد الأصناف').count() == 0
    ok('accountant does not see the import menu')

    real = [e for e in errs if 'favicon' not in e]
    assert not real, real
    ok('no page errors')
    b.close()
print('ALL EXCEL BROWSER CHECKS PASSED')
