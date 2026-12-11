# اختبار المتصفح لوحدات الكميات: إضافة وحدة من الإعدادات، ظهورها في الشراء، وغياب زر طباعة الصفحة.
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
    pg.evaluate("go('settings')"); pg.wait_for_timeout(150)
    check('settings shows the units card', 'وحدات الكميات' in pg.inner_text('#main'))
    pg.fill('form:has(button:has-text("إضافة الوحدة")) input[name=n]', 'علبة')
    pg.fill('form:has(button:has-text("إضافة الوحدة")) input[name=v]', '6')
    pg.click('button:has-text("إضافة الوحدة")'); pg.wait_for_timeout(150)
    check('owner adds the unit علبة = 6', pg.evaluate("shopInfo().units['علبة']") == 6)
    pg.evaluate("go('purchases')"); pg.wait_for_timeout(150)
    opts = pg.evaluate("Array.prototype.map.call(document.querySelectorAll('#lines .un option'), function(o){return o.value}).join(',')")
    check('purchase unit selector includes the new unit', 'علبة' in opts, opts)
    for page in ['dash', 'items', 'purchases', 'sales', 'cash']:
        pg.evaluate(f"go('{page}')"); pg.wait_for_timeout(100)
        check(f'no full-page print button on {page}', 'طباعة هذه الصفحة' not in pg.inner_text('#main'))
    check('no JavaScript errors', not errs, errs[:2])
    b.close()
print(f'{sum(res)}/{len(res)} units browser checks passed')
sys.exit(0 if all(res) else 1)
