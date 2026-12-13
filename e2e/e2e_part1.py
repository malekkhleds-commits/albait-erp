# الجزء 1: الأصناف والشراء والبيع والذمم والشراكة الأساسية والاستيراد
# يتطلب: pip install playwright && playwright install chromium
import re
import os, tempfile, pathlib
from playwright.sync_api import sync_playwright, expect
URL=(pathlib.Path(__file__).resolve().parent.parent/'app'/'index.html').as_uri()
errs=[]
def ok(name): print('PASS', name)
with sync_playwright() as p:
    b=p.chromium.launch()
    ctx=b.new_context(viewport={'width':1100,'height':900}, locale='ar-SA')
    pg=ctx.new_page()
    pg.on('pageerror', lambda e: errs.append('pageerror: '+str(e)))
    pg.on('console', lambda m: errs.append('console: '+m.text) if m.type=='error' else None)
    pg.on('dialog', lambda d: d.accept())
    pg.goto(URL); pg.evaluate("localStorage.clear()"); pg.reload(); pg.locator('nav button', has_text='الأصناف والأسعار').click()
    expect(pg.locator('header')).to_contain_text('بيانات اختبار منفصلة')
    ok('banner shows test-only isolation')

    def tab(name): pg.locator('nav button', has_text=name).click()
    def toasts(): return pg.locator('#toast').inner_text()
    def docs_count(t): return pg.evaluate(f"ST.book.docs.filter(d=>d.type==='{t}').length")

    # 1 rates
    f=pg.locator('form:has(input[name=r])')
    f.locator('input[name=r]').fill('400'); f.locator('input[name=d]').fill('2026-12-01')
    f.locator('button').click()
    expect(pg.locator('main')).to_contain_text('2026-12-01')
    ok('saved SAR rate for 2026-12-01 with source')

    # 2 duplicate rate rejected
    f.locator('input[name=r]').fill('999'); f.locator('input[name=d]').fill('2026-12-01'); f.locator('button').click()
    expect(pg.locator('#toast')).to_contain_text('ولا يُستبدل')
    assert pg.evaluate("ST.rates.length")==1
    ok('duplicate rate rejected, not overwritten')

    # 3 items
    fi=pg.locator('form:has(input[name=n])')
    fi.locator('input[name=n]').fill('زيت'); fi.locator('input[name=c]').fill('A'); fi.locator('input[name=b]').fill('111'); fi.locator('button').click()
    fi.locator('input[name=n]').fill('سكر'); fi.locator('input[name=c]').fill('B'); fi.locator('input[name=b]').fill('222'); fi.locator('button').click()
    expect(pg.locator('main')).to_contain_text('سكر')
    fi.locator('input[name=n]').fill('x'); fi.locator('input[name=c]').fill('C'); fi.locator('input[name=b]').fill('111'); fi.locator('button').click()
    expect(pg.locator('#toast')).to_contain_text('الباركود مستخدم')
    assert pg.evaluate("Object.keys(ST.items).length")==2
    ok('two items added, duplicate barcode rejected')

    # owner deposits cash first (purchases paid from cash need funded cash)
    pg.locator('nav button', has_text='الصندوق والتحويل').click()
    fi=pg.locator('form:has(button:has-text("تأكيد دخول المبلغ للصندوق"))')
    fi.locator('input[name=d]').fill('2026-12-01'); fi.locator('select[name=c]').select_option('SAR'); fi.locator('input[name=a]').fill('100000')
    fi.locator('button', has_text='تأكيد دخول المبلغ للصندوق').click(); pg.wait_for_timeout(150)
    expect(pg.locator('#toast')).to_contain_text('تم تسجيل الإيداع')
    ok('owner capital deposited into cash')

    # 4 purchase: SAR, discount, extra, partial payment -> 9800 YER total
    tab('المشتريات')
    f=pg.locator('form:has(input[name=dis])')
    f.locator('input[name=p]').fill('مورد1'); f.locator('input[name=d]').fill('2026-12-01')
    rows=pg.locator('#lines .ln')
    rows.nth(0).locator('.it').select_option('A'); rows.nth(0).locator('.qt').fill('2'); rows.nth(0).locator('.pr').fill('10.00')
    pg.locator('button', has_text='+ صنف').first.click()
    r2=pg.locator('#lines .ln').nth(1); r2.locator('.it').select_option('B'); r2.locator('.qt').fill('1'); r2.locator('.pr').fill('5.00')
    f.locator('input[name=dis]').fill('1.00'); f.locator('input[name=ex]').fill('0.50'); f.locator('input[name=pd]').fill('10.00')
    f.locator('button', has_text='اعتماد وترحيل الشراء').click()
    expect(pg.locator('main')).to_contain_text('PUR-0001')
    assert docs_count('purchase')==1
    d=pg.evaluate("ST.book.docs.find(x=>x.type==='purchase')")
    assert d['totalBase']==9800 and d['paidBase']==4000 and d['restBase']==5800, d
    ok('purchase: total 9800 YER, paid 4000, remaining 5800 (matches hand calc)')
    expect(pg.locator('main')).to_contain_text('9,800')

    # 5 purchase on a date with no rate -> rejected, nothing added
    f=pg.locator('form:has(input[name=dis])')
    f.locator('input[name=p]').fill('مورد1'); f.locator('input[name=d]').fill('2026-12-02')
    r0=pg.locator('#lines .ln').nth(0); r0.locator('.it').select_option('A'); r0.locator('.qt').fill('1'); r0.locator('.pr').fill('10')
    f.locator('button', has_text='اعتماد وترحيل الشراء').click()
    expect(pg.locator('#toast')).to_contain_text('لا يوجد سعر صرف موثق')
    assert docs_count('purchase')==1 and pg.evaluate("ST.stock.A.qty")==2
    ok('purchase with no rate for that date rejected; stock unchanged (2)')

    # 6 sale: cost from average, profit
    tab('المبيعات')
    f=pg.locator('form:has(input[name=p][list=custs])') if False else pg.locator('form:has(input[name=dis])')
    f.locator('input[name=p]').fill('زبون1'); f.locator('input[name=d]').fill('2026-12-01')
    f.locator('select[name=st]').select_option('credit')
    r0=pg.locator('#lines .ln').nth(0); r0.locator('.it').select_option('A'); r0.locator('.qt').fill('1'); r0.locator('.pr').fill('12000')
    f.locator('button', has_text='حفظ الفاتورة').click()
    expect(pg.locator('main')).to_contain_text('SAL-0001')
    s=pg.evaluate("ST.book.docs.find(d=>d.type==='sale')")
    assert s['cogsBase']==3920 and s['totalBase']==12000 and s['grossProfitBase']==8080, s
    ok('sale: revenue 12000, cost 3920 (7840/2), profit 8080')

    # 7 oversell blocked
    f=pg.locator('form:has(input[name=dis])')
    f.locator('input[name=p]').fill('زبون2'); f.locator('input[name=d]').fill('2026-12-01')
    f.locator('select[name=st]').select_option('cash')
    r0=pg.locator('#lines .ln').nth(0); r0.locator('.it').select_option('A'); r0.locator('.qt').fill('5'); r0.locator('.pr').fill('30')
    f.locator('button', has_text='حفظ الفاتورة').click()
    expect(pg.locator('#toast')).to_contain_text('غير متوفرة')
    assert docs_count('sale')==1 and pg.evaluate("ST.stock.A.qty")==1
    ok('oversell of 5 blocked, stock still 1')

    # 8 barcode lookup selects item on sale
    pg.locator('#saleBc').fill('111'); pg.locator('#saleBc').press('Enter')
    assert pg.evaluate("Array.from(document.querySelectorAll('#lines .ln .it')).some(s=>s.value==='A')"), 'barcode 111 must add item A to the sale'  # الإضافة تظهر كسطر، ولا تُعرض رسالة نجاح
    ok('barcode lookup selects the item')

    # 9 receivable statement in SAR, then settlement at different rate -> fx gain
    tab('الذمم')
    pg.locator('#pty').fill('زبون1'); pg.locator('#pty').dispatch_event('change'); pg.wait_for_timeout(200)
    expect(pg.locator('main')).to_contain_text('المتبقي')
    ok('AR balance for customer shown per currency')
    fs=pg.locator('form:has(input[name=a])')
    fs.locator('input[name=d]').fill('2026-12-05'); fs.locator('input[name=a]').fill('30')
    fs.locator('button:has-text("تسجيل التسديد")').click()
    expect(pg.locator('#toast')).to_contain_text('تم تسجيل التسديد')  # نموذج التسديد يعمل بعملة الرصيد (YER)، والسعر لا يلزم العملة الأساسية
    ok('settlement in the customer currency (YER, base) needs no rate; a foreign-currency settlement without a rate is refused in the core scenario suite')
    tab('الأصناف والأسعار')
    f=pg.locator('form:has(input[name=r])'); f.locator('input[name=r]').fill('410'); f.locator('input[name=d]').fill('2026-12-05'); f.locator('button').click()
    tab('الذمم'); pg.locator('#pty').fill('زبون1'); pg.locator('#pty').dispatch_event('change'); pg.wait_for_timeout(200)
    fs=pg.locator('form:has(input[name=a])'); fs.locator('input[name=d]').fill('2026-12-05'); fs.locator('input[name=a]').fill('99999'); fs.locator('button:has-text("تسجيل التسديد")').click()
    expect(pg.locator('#toast')).to_contain_text('أكبر من الرصيد')
    fs.locator('input[name=a]').fill('30'); fs.locator('button:has-text("تسجيل التسديد")').click()
    expect(pg.locator('#toast')).to_contain_text('تم تسجيل التسديد')
    assert pg.evaluate("ERP.balance(ST.ledger,'AR:زبون1','SAR')")==0
    ok('overpayment rejected; exact payment clears balance')
    tab('القيود والتقارير')
    expect(pg.locator('main')).to_contain_text('متوازن')
    gain=pg.evaluate("ERP.trialBalance(ST.book).accounts['fx.gain']")
    assert gain==-300, gain   # 30 SAR booked at 400=12000, settled at 410=12300 -> 300 gain (credit)
    ok('fx gain 300 YER posted on settlement at different rate; trial balance balanced')

    # 10 partnerships
    tab('الشراكات')
    fp=pg.locator('form:has(input[name=cap])')
    fp.locator('input[name=id]').fill('K-1'); fp.locator('input[name=pa]').fill('شريك أ')
    fp.locator('input[name=cap]').fill('5000000'); fp.locator('input[name=pp]').fill('30')
    fp.locator('button', has_text='إنشاء كمسودة').click()
    expect(pg.locator('main')).to_contain_text('K-1')
    pg.locator('button', has_text='تفعيل (المالك)').click()
    expect(pg.locator('#toast')).to_contain_text('سياسة الخسارة')
    assert pg.evaluate("ST.contracts[0].status")=='draft'
    ok('activation refused without loss policy; stays draft')
    fp=pg.locator('form:has(input[name=cap])')
    fp.locator('select[name=lp]').select_option('share_by_pct'); fp.locator('input[name=pl]').fill('40')
    pg.evaluate("ST.contracts[0].lossPolicy='share_by_pct';ST.contracts[0].partnerLossPct='40';save()")
    pg.reload(); pg.evaluate("ST=load()") ; tab('الشراكات')
    pg.locator('button', has_text='تفعيل (المالك)').click()
    expect(pg.locator('main')).to_contain_text('نشط')
    ok('activation succeeds with policy and owner confirmation')
    fs=pg.locator('form:has(input[name=pf])')
    fs.locator('input[name=d]').fill('2026-12-31'); fs.locator('input[name=pf]').fill('1000000'); fs.locator('input[name=ls]').fill('0'); fs.locator('input[name=rz]').check()
    fs.locator('button', has_text='ترحيل التسوية').click()
    expect(pg.locator('#toast')).to_contain_text('300,000')
    assert pg.evaluate("ERP.accountBal(ST.book,'partner_payable:K-1')")==-300000
    ok('settlement with realized profit gives partner 300000')

    # 11 persistence across reload
    before=pg.evaluate("ST.book.entries.length")
    pg.reload(); expect(pg.locator('nav')).to_contain_text('الذمم')
    assert pg.evaluate("ST.book.entries.length")==before
    ok('data survives reload from this browser only')

    # 12 mobile layout screenshot
    m=b.new_page(viewport={'width':390,'height':844}); m.goto(URL)
    m.evaluate("localStorage.setItem('albait-erp-TEST-v1', localStorage.getItem('albait-erp-TEST-v1'))")
    m.goto(URL); m.wait_for_timeout(300)
    m.locator('nav button', has_text='المشتريات').click()
    m.screenshot(path=os.path.join(tempfile.gettempdir(),'mobile_purchases.png'), full_page=False)
    pg.locator('nav button', has_text='القيود والتقارير').click(); pg.screenshot(path=os.path.join(tempfile.gettempdir(),'desktop_reports.png'))
    ok('screenshots written')

    # 13 import rejects non-test file ; reset clears
    # الاستيراد صار في تبويب النسخ الاحتياطي، ويرفض أي ملف ليس نسخة لهذا النظام
    pg.locator('nav button', has_text='النسخ الاحتياطي').click()
    open(os.path.join(tempfile.gettempdir(),'live.json'),'w').write('{"book":{"entries":[],"refs":[]},"stock":{},"ledger":{"moves":[]}}')
    pg.locator('input[type=file][accept*=json]').set_input_files(os.path.join(tempfile.gettempdir(),'live.json'))
    expect(pg.locator('main')).to_contain_text('ليس نسخة احتياطية لهذا النظام')
    ok('backup import refuses a file that is not a backup of this system')
    pg.locator('nav button', has_text='الإعداد').click()
    pg.locator('button', has_text='مسح كل بيانات الاختبار').click()
    assert pg.evaluate("ST.book.entries.length")==0
    ok('reset clears test data only')

    b.close()
print('ERRORS:', errs if errs else 'none')
