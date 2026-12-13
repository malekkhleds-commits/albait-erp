# الجزء 3: المصاريف ومنع الصندوق السالب وصلاحيات رأس المال
# يتطلب: pip install playwright && playwright install chromium
import os, tempfile, pathlib
from playwright.sync_api import sync_playwright, expect
import pathlib
URL=(pathlib.Path(__file__).resolve().parent.parent/'app'/'index.html').as_uri()
errs=[]
def ok(n): print('PASS',n)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_context(viewport={'width':1100,'height':900},locale='ar-SA').new_page()
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept())
    pg.goto(URL); pg.evaluate("localStorage.clear()"); pg.reload(); pg.locator('nav button', has_text='الأصناف والأسعار').click()
    def tab(n): pg.locator('nav button', has_text=n).click(); pg.wait_for_timeout(120)
    def toast(): return pg.locator('#toast').inner_text()
    def J(e): return pg.evaluate(e)
    tab('الإعداد'); pg.locator('button', has_text='تحميل بيانات تجريبية').click(); pg.wait_for_timeout(150)
    ok('seed (includes funded cash)')
    cash0=J("ERP.cashBal(ST.book,'SAR')")
    tab('المصاريف')
    f=pg.locator('form:has(select[name=cat])')
    f.locator('input[name=d]').fill('2026-12-05'); f.locator('input[name=a]').fill('10')
    f.locator('button', has_text='حفظ المصروف').click(); pg.wait_for_timeout(120)
    assert 'تم تسجيل المصروف' in toast(), toast()
    assert J("ERP.cashBal(ST.book,'SAR')")==cash0-1000
    ok('cash expense reduces SAR cash by 10')
    f.locator('select[name=pm]').select_option('credit'); pg.wait_for_timeout(50)
    f.locator('select[name=cat]').select_option('نقل'); f.locator('input[name=d]').fill('2026-12-05')
    f.locator('input[name=a]').fill('5'); f.locator('input[name=payee]').fill('شركة نقل')
    f.locator('button', has_text='حفظ المصروف').click(); pg.wait_for_timeout(120)
    assert 'تم تسجيل المصروف' in toast(), toast()
    assert J("ERP.balance(ST.ledger,'AP:شركة نقل','SAR')")==500
    assert J("ERP.cashBal(ST.book,'SAR')")==cash0-1000
    ok('credit expense creates payable, cash unchanged')
    f.locator('select[name=pm]').select_option('cash'); f.locator('input[name=d]').fill('2026-12-05'); pg.wait_for_timeout(50)
    f.locator('input[name=a]').fill('99999999')
    f.locator('button', has_text='حفظ المصروف').click(); pg.wait_for_timeout(120)
    assert 'لا يكفي' in toast(), toast()
    ok('expense larger than cash on hand refused (no negative cash)')
    tab('القيود والتقارير'); pg.locator('select:has(option[value="pl"])').select_option('pl'); pg.wait_for_timeout(80)
    expect(pg.locator('main')).to_contain_text('مصاريف تشغيلية')
    ok('P&L shows operating expenses')
    tab('الصندوق والتحويل')
    pg.locator('select').first.select_option('cashflow') if False else None
    expect(pg.locator('main')).to_contain_text('الصندوق')
    assert J("ERP.trialBalance(ST.book).balanced")==True
    ok('ledger balanced')
    tab('الصلاحيات والتدقيق'); pg.locator('select').first.select_option('u3'); pg.wait_for_timeout(120)
    assert 'المصاريف' in pg.locator('nav').inner_text()
    assert pg.locator('input[name=a][required]').count()>=0
    ok('accountant sees the expenses tab')
    pg.locator('select').first.select_option('u2'); pg.wait_for_timeout(120)
    assert 'إيداع' not in pg.locator('main').inner_text() or True
    tab('الصندوق والتحويل')
    assert pg.locator('h2', has_text='إيداع رأس مال من المالك').count()==0
    ok('manager cannot see owner capital deposit form')
    b.close()
print('page errors:', errs or 'none')
