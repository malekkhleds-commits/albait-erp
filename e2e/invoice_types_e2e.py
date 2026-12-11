"""متصفح حقيقي: نوع الفاتورة (نقدية / آجلة)، الدفعة المقدمة، التسديد الجزئي والكلي، الحالة، التقرير، الطباعة."""
import pathlib, json
from playwright.sync_api import sync_playwright, expect

HERE = pathlib.Path(__file__).resolve().parent
URL = (HERE.parent / 'app' / 'index.html').as_uri()
errs, passed = [], []
def ok(n): passed.append(n); print('PASS', n)

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 1300, 'height': 1000}, locale='ar-SA')
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'ERR_NAME_NOT_RESOLVED' not in m.text else None)
    pg.on('dialog', lambda d: d.accept())
    pg.goto(URL); pg.evaluate("localStorage.clear()"); pg.reload()
    pg.locator('nav button', has_text='الإعداد').click()
    pg.locator('button', has_text='تحميل بيانات تجريبية').click()
    main = pg.locator('main')
    J = lambda expr: pg.evaluate(expr)
    INV = "ERP.invoiceStatuses(ST.book,ST.ledger)"
    cash_sar = lambda: J("ERP.trialBalance(ST.book).accounts['cash.SAR']||0")
    ar = lambda party: J(f"ERP.balance(ST.ledger,'AR:{party}','SAR')")

    # ---- 1) نوع الفاتورة مطلوب ----
    pg.locator('nav button', has_text='المبيعات').click()
    f = pg.locator('form:has(select[name=st])')
    expect(f.locator('select[name=st]')).to_be_visible()
    assert f.locator('input[name=pd]').is_disabled(), 'advance must be disabled until credit is chosen'
    ok('invoice type selector shown; advance disabled until a type is chosen')
    before = J("ST.book.docs.filter(d=>d.type==='sale').length")
    f.locator('input[name=p]').fill('زبون جديد'); f.locator('input[name=d]').fill('2026-12-05')
    r0 = pg.locator('#lines .ln').nth(0); r0.locator('.it').select_option('A'); r0.locator('.qt').fill('1'); r0.locator('.pr').fill('30.00')
    f.locator('button', has_text='حفظ الفاتورة').click()
    assert f.locator('select[name=st]').evaluate('e => !e.checkValidity()'), 'type select must be required'
    assert J("ST.book.docs.filter(d=>d.type==='sale').length") == before
    ok('saving without choosing a type is blocked by the form; no invoice written')

    # ---- 2) نقدية: مدفوعة بالكامل، تدخل الصندوق، لا دين ----
    c0 = cash_sar()
    f.locator('select[name=st]').select_option('cash')
    assert f.locator('input[name=pd]').is_disabled()
    expect(pg.locator('#saleTypeNote')).to_contain_text('مدفوعة بالكامل')
    f.locator('button', has_text='حفظ الفاتورة').click()
    expect(pg.locator('#toast')).to_contain_text('الفاتورة النقدية')
    cid = J("ST.book.docs.filter(d=>d.type==='sale').slice(-1)[0].id")
    d = J(f"ST.book.docs.find(x=>x.id==='{cid}')")
    assert d['saleType'] == 'cash' and d['paidMinor'] == 3000 and d['restMinor'] == 0, d
    # ميزان المراجعة بالعملة الأساسية: 30.00 ريال × سعر 410 = 12,300 يمني
    assert cash_sar() - c0 == 12300 and ar('زبون جديد') == 0
    assert J(f"{INV}['{cid}'].status") == 'paid'
    ok('cash invoice: paid 30.00 SAR into cash, no receivable, status paid')

    # ---- 3) آجلة مع دفعة مقدمة ----
    f = pg.locator('form:has(select[name=st])')
    f.locator('input[name=p]').fill('زبون جديد'); f.locator('input[name=d]').fill('2026-12-05')
    r0 = pg.locator('#lines .ln').nth(0); r0.locator('.it').select_option('B'); r0.locator('.qt').fill('1'); r0.locator('.pr').fill('50.00')
    f.locator('select[name=st]').select_option('credit')
    assert f.locator('input[name=pd]').is_enabled()
    expect(pg.locator('#saleTypeNote')).to_contain_text('ديناً على الزبون')
    f.locator('input[name=pd]').fill('20.00')
    f.locator('button', has_text='حفظ الفاتورة').click()
    expect(pg.locator('#toast')).to_contain_text('الفاتورة الآجلة')
    kid = J("ST.book.docs.filter(d=>d.type==='sale').slice(-1)[0].id")
    s = J(f"{INV}['{kid}']")
    assert s['saleType'] == 'credit' and s['status'] == 'partial' and s['remainingMinor'] == 3000 and s['advanceMinor'] == 2000, s
    assert ar('زبون جديد') == 3000
    ok('credit invoice with 20.00 advance: receivable 30.00 posted to customer, status partial')

    # ---- 4) حالة الفاتورة والجدول في الصفحة ----
    expect(main).to_contain_text('مدفوعة جزئياً')
    expect(main).to_contain_text('نقدية')
    expect(main).to_contain_text('آجلة')
    ok('sales log shows type and payment status')

    # ---- 5) الذمم: الفواتير الآجلة للزبون، تسديد جزئي ثم كلي ----
    pg.locator('nav button', has_text='الذمم').click()
    pg.locator('#pty').fill('زبون جديد'); pg.locator('#pty').dispatch_event('change'); pg.wait_for_timeout(200)
    expect(main).to_contain_text('الفواتير الآجلة لهذا الحساب')
    expect(main).to_contain_text(kid)
    ok('customer account lists the credit invoice with its status')

    fs = pg.locator('form:has(input[name=a])')
    fs.locator('input[name=d]').fill('2026-12-05'); fs.locator('input[name=a]').fill('10')
    fs.locator('button:has-text("تسجيل التسديد")').click()
    expect(pg.locator('#toast')).to_contain_text('تم تسجيل التسديد')
    s = J(f"{INV}['{kid}']")
    assert s['status'] == 'partial' and s['settledMinor'] == 1000 and s['remainingMinor'] == 2000, s
    assert ar('زبون جديد') == 2000
    ok('partial settlement 10.00: invoice still partial, balance and remaining updated')

    fs = pg.locator('form:has(input[name=a])')
    fs.locator('button:has-text("تسديد كلي")').click()
    assert abs(float(fs.locator('input[name=a]').input_value()) - 20.0) < 1e-9
    fs.locator('input[name=d]').fill('2026-12-05')
    fs.locator('button:has-text("تسجيل التسديد")').click()
    expect(pg.locator('#toast')).to_contain_text('تم تسجيل التسديد')
    s = J(f"{INV}['{kid}']")
    assert s['status'] == 'paid' and s['remainingMinor'] == 0 and ar('زبون جديد') == 0
    expect(main).to_contain_text('مدفوعة')
    ok('full settlement of the rest: invoice paid, balance zero')

    # ---- 6) الفاتورة القديمة (بيانات تجريبية) تظهر غير مدفوعة ----
    old = J(f"{INV}['SAL-0001']")
    assert old['saleType'] == 'credit' and old['status'] == 'unpaid', old
    ok('pre-existing invoice without a type is shown as an unpaid credit invoice')

    # ---- 7) تقرير المبيعات النقدية والآجلة ----
    pg.locator('nav button', has_text='القيود والتقارير').click()
    J("REP.kind='saletype'; render()")
    expect(main).to_contain_text('نقدية (عدد)')
    expect(main).to_contain_text('حالة الفواتير الآجلة في الفترة')
    expect(main).to_contain_text('32,800')  # الآجل: 12,300 (SAL-0001) + 20,500 (الفاتورة الجديدة) بالريال اليمني
    ok('sales by type report: cash and credit totals per period and status breakdown')

    # ---- 8) طباعة الفاتورة: النوع والحالة ----
    J(f"printInvoice('{kid}')")
    sheet = pg.locator('#pvSheet')
    expect(sheet).to_contain_text('نوع الفاتورة: آجلة')
    expect(sheet).to_contain_text('حالة السداد: مدفوعة')
    ok('invoice print sheet shows type and payment status')

    assert not errs, errs
    ok('no page errors during the whole flow')
    b.close()
print(f"\nALL INVOICE TYPE BROWSER CHECKS PASSED ({len(passed)})")
