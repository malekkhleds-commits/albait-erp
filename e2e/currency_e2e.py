# اختبار المتصفح للعملة: البيع بالريال اليمني، عمود SAR في السجل، نسخة الإدارة دون نسخة الزبون.
import sys
from playwright.sync_api import sync_playwright
res = []
def check(n, ok, d=''):
    res.append(bool(ok)); print(('PASS ' if ok else 'FAIL ') + n + (' — ' + str(d) if d else ''))
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 1100, 'height': 900})
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept())
    pg.goto('http://127.0.0.1:8766/index.html')
    pg.evaluate("localStorage.clear(); seedData(); save();"); pg.reload()
    pg.evaluate("ST.me='u1'; ST.rates.push({currency:'SAR',date:'2026-12-05',rate:'410',source:'T'}); ST.shop.defaultCur='USD'; save();"); pg.reload()
    pg.evaluate("go('sales')"); pg.wait_for_timeout(150)
    check('sales form currency is fixed to YER (no selector)', pg.query_selector('form select[name=c]') is None and pg.input_value('form input[name=c]') == 'YER')
    check('register has the SAR equivalent column', 'المعادل SAR (تقريبي)' in pg.inner_text('#main'))
    pg.evaluate("go('purchases')"); pg.wait_for_timeout(120)
    check('purchase form follows the official currency setting (USD here)', pg.evaluate("document.querySelector('form select[name=c]').value") == 'USD')
    pg.evaluate("go('settings')"); pg.wait_for_timeout(120)
    check('settings shows the official-currency card', 'العملة الرسمية للتطبيق' in pg.inner_text('#main'))
    pg.evaluate("ST.book.docs.filter(d=>d.type==='sale')[0] && printInvoice(ST.book.docs.filter(d=>d.type==='sale')[0].id)"); pg.wait_for_timeout(200)
    cust = pg.inner_text('#pvSheet') if pg.query_selector('#pvSheet') else ''
    check('customer copy has no SAR column', cust and 'SAR (تقريبي)' not in cust, cust[:60])
    pg.click('#pvModal input[type=checkbox]'); pg.wait_for_timeout(150)
    internal = pg.inner_text('#pvSheet')
    check('internal copy shows the SAR column', 'SAR (تقريبي)' in internal)
    check('no JavaScript errors', not errs, errs[:2])
    b.close()
print(f'{sum(res)}/{len(res)} currency browser checks passed')
sys.exit(0 if all(res) else 1)
