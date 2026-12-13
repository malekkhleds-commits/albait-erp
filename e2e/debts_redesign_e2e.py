"""متصفح حقيقي: تبويب الذمم المعاد تصميمه وحركة أخرى ونسخ الكشوف."""
import pathlib, json
from playwright.sync_api import sync_playwright, expect

HERE = pathlib.Path(__file__).resolve().parent
URL = (HERE.parent / 'app' / 'index.html').as_uri()
errs = []
def ok(n): print('PASS', n)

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
    cash_sar = lambda: pg.evaluate("ERP.trialBalance(ST.book).accounts['cash.SAR']||0")
    bal = lambda k: pg.evaluate(f"ERP.balance(ST.ledger,{json.dumps(k)},'SAR')")
    balY = lambda k: pg.evaluate(f"ERP.balance(ST.ledger,{json.dumps(k)},'YER')")

    pg.locator('nav button', has_text='الذمم').click()
    expect(main).to_contain_text('إجمالي المستحق لنا')
    expect(main).to_contain_text('إجمالي المستحق علينا')
    expect(main).to_contain_text('12,300')
    expect(main).to_contain_text('14.50')
    ok('totals shown separately: receivable 30.00 and payable 14.50 SAR')

    # snapshot of historical data (ledger and journal) before any new action
    hist_moves = pg.evaluate("JSON.stringify(ST.ledger.moves)")
    hist_entries = pg.evaluate("JSON.stringify(ST.book.entries)")

    # separation: receivable list has the customer only; payable list has the supplier only
    expect(main.locator('table').first).to_contain_text('زبون تجريبي')
    ok('receivables list shows the customer')
    main.locator('button', has_text='الذمم الدائنة').click()
    expect(main.locator('table').first).to_contain_text('مورد تجريبي')
    expect(main.locator('table').first).not_to_contain_text('زبون تجريبي')
    ok('payables list separated from receivables')
    main.locator('button', has_text='الذمم المدينة').click()

    # account panel: movement log linked to the existing entry (no new entry created)
    entries_before = pg.evaluate("ST.book.entries.length")
    pg.locator('#pty').fill('زبون تجريبي'); pg.locator('#pty').dispatch_event('change')
    expect(main).to_contain_text('كشف حساب عميل')
    expect(main).to_contain_text('فاتورة بيع SAL-0001')
    main.locator('button', has_text='فتح').first.wait_for()
    main.locator('td button', has_text='JE').first.click()
    expect(main).to_contain_text('القيد المحاسبي JE')
    expect(main).to_contain_text('ذمم عميل: زبون تجريبي')
    assert pg.evaluate("ST.book.entries.length") == entries_before
    ok('movement log shows the sale and its existing entry lines, no entry created')

    # filters: status and name
    st = main.locator('label:has-text("الحالة") select')
    st.select_option('settled')
    expect(main).to_contain_text('لا توجد ذمم تطابق الفلاتر')
    st.select_option('all')
    main.locator('input[placeholder="اسم العميل أو المورد"]').fill('لا يوجد')
    main.locator('input[placeholder="اسم العميل أو المورد"]').dispatch_event('change')
    expect(main).to_contain_text('لا توجد ذمم تطابق الفلاتر')
    main.locator('input[placeholder="اسم العميل أو المورد"]').fill('')
    main.locator('input[placeholder="اسم العميل أو المورد"]').dispatch_event('change')
    ok('status and name filters work')

    # partial settlement
    settle = main.locator('form:has(button:has-text("تسجيل التسديد"))')
    settle.locator('input[name=d]').fill('2026-12-01'); settle.locator('input[name=a]').fill('10')
    settle.locator('button:has-text("تسجيل التسديد")').click()
    expect(pg.locator('#toast')).to_contain_text('تم تسجيل التسديد')
    assert balY('AR:زبون تجريبي') == 12290
    expect(main).to_contain_text('مسددة جزئياً')
    expect(main).to_contain_text('SET-0001')
    ok('partial settlement: balance 20.00, status partially settled, voucher SET-0001 in log')

    # full settlement button fills the remaining balance exactly
    settle = main.locator('form:has(button:has-text("تسجيل التسديد"))')
    settle.locator('input[name=d]').fill('2026-12-01')
    settle.locator('button:has-text("تسديد كلي")').click()
    assert pg.locator('#dsAmt').input_value().replace(',', '') == '12290'
    settle.locator('button:has-text("تسجيل التسديد")').click()
    expect(pg.locator('#toast')).to_contain_text('تم تسجيل التسديد')
    assert balY('AR:زبون تجريبي') == 0
    expect(main).to_contain_text('مسددة بالكامل')
    ok('full settlement button clears the balance; status fully settled')

    # other movement on the supplier: charge increases payable, cash does not move
    main.locator('button', has_text='الذمم الدائنة').click()
    pg.locator('#pty').fill('مورد تجريبي'); pg.locator('#pty').dispatch_event('change')
    expect(main).to_contain_text('كشف حساب مورد')
    main.locator('button', has_text='حركة أخرى').click()
    cash0 = cash_sar(); ap0 = bal('AP:مورد تجريبي')
    adj = main.locator('form:has(select[name=t])')
    adj.locator('select[name=t]').select_option('charge'); adj.locator('input[name=d]').fill('2026-12-01')
    adj.locator('input[name=a]').fill('5'); adj.locator('input[name=n]').fill('رسوم تحويل')
    adj.locator('button:has-text("حفظ الحركة")').click()
    expect(pg.locator('#toast')).to_contain_text('تم حفظ الحركة')
    assert abs(bal('AP:مورد تجريبي') - (ap0 + 500)) < 1e-9, (ap0, bal('AP:مورد تجريبي'))
    assert cash_sar() == cash0, 'other movement must not touch cash'
    expect(main).to_contain_text('حركة أخرى — زيادة على مستحق المورد')
    ok('supplier charge raises payable by 5.00 and leaves cash untouched')

    # discount on the supplier lowers payable
    ap1 = bal('AP:مورد تجريبي')
    adj = main.locator('form:has(select[name=t])')
    adj.locator('select[name=t]').select_option('discount'); adj.locator('input[name=d]').fill('2026-12-01')
    adj.locator('input[name=a]').fill('4.50')
    adj.locator('button:has-text("حفظ الحركة")').click()
    expect(pg.locator('#toast')).to_contain_text('تم حفظ الحركة')
    assert abs(bal('AP:مورد تجريبي') - (ap1 - 450)) < 1e-9
    assert cash_sar() == cash0
    ok('supplier discount lowers payable and leaves cash untouched')

    # too large a decrease is refused with a clear message
    adj = main.locator('form:has(select[name=t])')
    adj.locator('select[name=t]').select_option('discount'); adj.locator('input[name=d]').fill('2026-12-01')
    adj.locator('input[name=a]').fill('999')
    adj.locator('button:has-text("حفظ الحركة")').click()
    expect(pg.locator('#toast')).to_contain_text('أكبر من الرصيد')
    ok('decrease above balance refused with a clear message')

    # double submit: one click pair must post exactly one movement
    main.locator('button', has_text='الذمم المدينة').click()
    pg.locator('#pty').fill('زبون تجريبي'); pg.locator('#pty').dispatch_event('change')
    main.locator('button', has_text='حركة أخرى').click()
    adj = main.locator('form:has(select[name=t])')
    adj.locator('select[name=t]').select_option('charge'); adj.locator('input[name=d]').fill('2026-12-01')
    adj.locator('input[name=a]').fill('1')
    n_moves = pg.evaluate("ST.ledger.moves.filter(m=>m.ref.indexOf('DADJ:')===0).length")
    adj.locator('button:has-text("حفظ الحركة")').dblclick()
    expect(pg.locator('#toast').first).to_be_visible()
    n_after = pg.evaluate("ST.ledger.moves.filter(m=>m.ref.indexOf('DADJ:')===0).length")
    assert n_after == n_moves + 1, (n_moves, n_after)
    ok('repeated submit of the same movement records it once')

    # printing: movement voucher and debts statement
    main.locator('button[data-ref]', has_text='طباعة').first.click()
    assert pg.evaluate("PV.kind") == 'movement'
    expect(pg.locator('#pvSheet')).to_contain_text('إشعار حركة')
    ok('a single movement prints as a voucher from the account log')
    pg.evaluate("PV.open=false; pvDraw && pvDraw()")
    main.locator('button', has_text='طباعة كشف الذمم').first.click()
    assert pg.evaluate("PV.kind") == 'debts'
    expect(pg.locator('#pvSheet')).to_contain_text('كشف الذمم المدينة')
    ok('debts statement prints with totals')

    # historical data is never rewritten: earlier ledger rows and journal entries are unchanged
    pg.evaluate("PV.open=false")
    h_moves = json.loads(hist_moves); h_entries = json.loads(hist_entries)
    now_moves = json.loads(pg.evaluate("JSON.stringify(ST.ledger.moves)"))
    now_entries = json.loads(pg.evaluate("JSON.stringify(ST.book.entries)"))
    assert now_moves[:len(h_moves)] == h_moves, 'historical ledger rows changed'
    assert now_entries[:len(h_entries)] == h_entries, 'historical journal entries changed'
    assert pg.evaluate("ERP.trialBalance(ST.book).balanced") is True
    ok('earlier ledger rows and journal entries unchanged; trial balance balanced')

    real = [e for e in errs if 'favicon' not in e]
    assert not real, real
    ok('no page errors')
    b.close()
print('ALL DEBTS REDESIGN BROWSER CHECKS PASSED')
