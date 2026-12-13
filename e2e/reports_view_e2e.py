# اختبار المتصفح لعرض التقارير: مفتاح اليمني/السعودي يغيّر العرض، والدفاتر تبقى متوازنة.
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
    pg.evaluate("ST.me='u1'; save();"); pg.reload()
    pg.evaluate("go('reports')"); pg.wait_for_timeout(150)
    check('reports page has the view selector', pg.query_selector('select[onchange*="REP.view"]') is not None)
    LABELS = "Array.from(document.querySelectorAll('#main th, #main small, #main h2, #main h3, #main label')).map(function(e){return e.innerText}).join(' | ')"
    check('default view is YER', pg.evaluate("rU()") == 'يمني' and 'تقريبي' not in pg.evaluate(LABELS), pg.evaluate(LABELS)[:80])
    pg.select_option('select[onchange*="REP.view"]', 'SAR'); pg.wait_for_timeout(150)
    check('switching to SAR relabels the figures as approximate', pg.evaluate("rU()") == 'سعودي (تقريبي)' and 'تقريبي' in pg.evaluate(LABELS), pg.evaluate(LABELS)[:80])
    check('the books are untouched by the view', pg.evaluate("ERP.trialBalance(ST.book).balanced"))
    pg.evaluate("go('dash')"); pg.wait_for_timeout(150)
    check('dashboard follows the same view (SAR)', pg.evaluate("REP.view") == 'SAR' and 'تقريبي' in pg.evaluate(LABELS))
    check('no JavaScript errors', not errs, errs[:2])
    b.close()
print(f'{sum(res)}/{len(res)} report-view browser checks passed')
sys.exit(0 if all(res) else 1)
