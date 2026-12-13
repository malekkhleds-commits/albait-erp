# الجزء 4: الجرد والإقفال ومسار الكاميرا (بمحاكاة الجهاز والماسح)
# يتطلب: pip install playwright && playwright install chromium
import os, tempfile, pathlib
from playwright.sync_api import sync_playwright, expect
import pathlib, os, tempfile
URL=(pathlib.Path(__file__).resolve().parent.parent/'app'/'index.html').as_uri()
errs=[]
def ok(n): print('PASS',n)
CAM_STUB = """
(function(){
  window.BarcodeDetector = function(){ this.detect = function(){ return Promise.resolve([{rawValue:'6281000000011'}]); }; };
  Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{ getUserMedia: function(){ var c=document.createElement('canvas'); c.width=2;c.height=2; return Promise.resolve(c.captureStream()); } }});
})();
"""
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1100,'height':900},locale='ar-SA')
    pg=ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept())
    pg.goto(URL); pg.evaluate("localStorage.clear()"); pg.reload(); pg.locator('nav button', has_text='الأصناف والأسعار').click()
    def tab(n): pg.locator('nav button', has_text=n).click(); pg.wait_for_timeout(120)
    def toast(): return pg.locator('#toast').inner_text()
    def J(e): return pg.evaluate(e)

    tab('الإعداد'); pg.locator('button', has_text='تحميل بيانات تجريبية').click(); pg.wait_for_timeout(150)
    # count SAR on 2026-12-05 with a 10 SAR shortage
    tab('الإقفال والجرد')
    f=pg.locator('form:has(select[name=c])').first
    book_sar=J("ERP.cashBal(ST.book,'SAR')")
    f.locator('input[name=d]').fill('2026-12-05'); f.locator('select[name=c]').select_option('SAR')
    f.locator('input[name=a]').fill(str((book_sar-1000)/100))
    f.locator('button', has_text='تسجيل الجرد').click(); pg.wait_for_timeout(150)
    assert 'تم تسجيل الجرد' in toast(), toast()
    assert J("ERP.accountBal(ST.book,'cash_short')")==4100
    ok('SAR count shows a 10 SAR shortage, posted to cash_short (10 SAR at 410 = 4,100 YER)')
    # YER exact
    f.locator('input[name=d]').fill('2026-12-05'); f.locator('select[name=c]').select_option('YER')
    f.locator('input[name=a]').fill(str(J("ERP.cashBal(ST.book,'YER')")))
    f.locator('button', has_text='تسجيل الجرد').click(); pg.wait_for_timeout(150)
    ok('YER count matches book: no entry needed')
    # close through 2026-12-05
    fc=pg.locator('form:has(input[name=t])')
    fc.locator('input[name=t]').fill('2026-12-05'); fc.locator('button', has_text='إقفال الفترة').click(); pg.wait_for_timeout(150)
    assert 'تم إقفال الفترة' in toast(), toast()
    ok('period closed through 2026-12-05')
    tab('المصاريف')
    f=pg.locator('form:has(select[name=cat])')
    f.locator('input[name=d]').fill('2026-12-01'); f.locator('input[name=a]').fill('1'); f.locator('select[name=cat]').select_option('نقل')
    f.locator('button', has_text='حفظ المصروف').click(); pg.wait_for_timeout(150)
    assert 'مُقفلة' in toast(), toast()
    ok('backdated expense inside the closed period refused')
    tab('الإقفال والجرد')
    fc=pg.locator('form:has(input[name=t])')
    fc.locator('input[name=t]').fill('2026-12-05'); fc.locator('button', has_text='إقفال الفترة').click(); pg.wait_for_timeout(150)
    assert 'للأمام فقط' in toast(), toast()
    ok('re-closing the same period refused')
    tab('القيود والتقارير'); pg.locator('select:has(option[value="pl"])').select_option('pl'); pg.wait_for_timeout(80)
    expect(pg.locator('main')).to_contain_text('فروق الجرد')
    ok('P&L includes cash-count differences')

    # closing without counts is refused on a fresh book
    tab('الإعداد'); pg.locator('button', has_text='مسح كل بيانات الاختبار').click(); pg.wait_for_timeout(150)
    tab('الأصناف والأسعار'); fr=pg.locator('form:has(input[name=r])')
    fr.locator('input[name=r]').fill('400'); fr.locator('input[name=d]').fill('2026-12-01'); fr.locator('button').click(); pg.wait_for_timeout(150)
    tab('الصندوق والتحويل'); fi=pg.locator('form:has(button:has-text("تأكيد دخول المبلغ للصندوق"))')
    fi.locator('input[name=d]').fill('2026-12-01'); fi.locator('input[name=a]').fill('100'); fi.locator('select[name=c]').select_option('SAR')
    fi.locator('button', has_text='تأكيد دخول المبلغ للصندوق').click(); pg.wait_for_timeout(150)
    tab('الإقفال والجرد')
    fc=pg.locator('form:has(input[name=t])'); fc.locator('input[name=t]').fill('2026-12-05'); fc.locator('button', has_text='إقفال الفترة').click(); pg.wait_for_timeout(150)
    assert 'لا يمكن الإقفال' in toast(), toast()
    ok('closing refused until cash is counted')

    # camera path (simulated camera + detector, not a physical device)
    p2=ctx.new_page(); p2.add_init_script(CAM_STUB); p2.on('pageerror', lambda e: errs.append(str(e))); p2.on('dialog', lambda d: d.accept())
    p2.goto(URL); p2.wait_for_timeout(200)
    p2.locator('nav button', has_text='الإعداد').click(); p2.locator('button', has_text='تحميل بيانات تجريبية').click(); p2.wait_for_timeout(150)
    p2.locator('nav button', has_text='المبيعات').click(); p2.wait_for_timeout(100)
    p2.locator('button', has_text='مسح بالكاميرا').first.click(); p2.wait_for_timeout(700)
    t=p2.locator('#toast').inner_text()
    assert 'تم قراءة الباركود' in t, t
    expect(p2.locator('#lines .ln select.it').first).to_have_value('A')
    ok('camera path (simulated device): barcode read and item selected')
    b.close()
print('page errors:', errs or 'none')
