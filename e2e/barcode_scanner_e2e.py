# اختبار محاكاة قارئ الباركود (USB/Bluetooth بوضع لوحة المفاتيح): أحرف سريعة متتالية ثم Enter.
# يتطلب: خادم محلي للمجلد app على المنفذ 8766، وPlaywright مع Chromium.
import re, sys
from playwright.sync_api import sync_playwright
res = []
def check(n, ok, d=''):
    res.append(bool(ok)); print(('PASS ' if ok else 'FAIL ') + n + (' — ' + str(d) if d else ''))
def lines(pg):
    return pg.evaluate("Array.prototype.map.call(document.querySelectorAll('#lines .ln'), function(r){return [r.querySelector('.it').value, r.querySelector('.qt').value, r.querySelector('.pr').value]})")
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 1100, 'height': 900})
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept())
    pg.goto('http://127.0.0.1:8766/index.html')
    pg.evaluate("localStorage.clear(); seedData(); save();"); pg.reload()
    pg.evaluate("go('items')"); pg.wait_for_timeout(100)
    pg.fill('form.g input[name=n]', 'عصير برتقال'); pg.fill('form.g input[name=c]', 'JUICE1')
    pg.click('button:has-text("إضافة الصنف")'); pg.wait_for_timeout(100)
    gen = pg.evaluate("ST.items.JUICE1.barcode")
    check('auto-generated barcode created', re.match(r'^200\d{10}$', gen or ''), gen)
    pg.evaluate("ST.items.JUICE1.sale={cur:'SAR',minor:1500}; ST.items.B.barcode='SUG-2'; save();"); pg.reload()
    pg.evaluate("go('sales')"); pg.wait_for_timeout(150); pg.click('#saleBc')
    pg.keyboard.type('6281000000011', delay=12); pg.keyboard.press('Enter'); pg.wait_for_timeout(120)
    check('scan of A adds line qty 1', lines(pg)[0][:2] == ['A', '1'], lines(pg))
    pg.keyboard.type(gen, delay=12); pg.keyboard.press('Enter'); pg.wait_for_timeout(120)
    check('scan of app-generated barcode adds JUICE1 with price', any(l[0] == 'JUICE1' and l[2] for l in lines(pg)), lines(pg))
    pg.keyboard.type('6281000000011', delay=12); pg.keyboard.press('Enter'); pg.wait_for_timeout(120)
    check('second scan of A increments qty to 2, no new line', [l[:2] for l in lines(pg)] == [['A', '2'], ['JUICE1', '1']], lines(pg))
    pg.keyboard.type('0000000000000', delay=12); pg.keyboard.press('Enter'); pg.wait_for_timeout(120)
    check('unknown barcode adds nothing and clears the scan box', len(lines(pg)) == 2 and pg.input_value('#saleBc') == '', lines(pg))
    check('scan box keeps focus after a failed read', pg.evaluate("document.activeElement.id") == 'saleBc')
    for code in ['SUG-2', 'SUG-2', '6281000000011']:
        pg.keyboard.type(code, delay=5); pg.keyboard.press('Enter'); pg.wait_for_timeout(40)
    pg.wait_for_timeout(150)
    check('rapid burst after a failed read: B×2 and A×3 counted', [l[:2] for l in lines(pg)] == [['A', '3'], ['JUICE1', '1'], ['B', '2']], lines(pg))
    check('no JavaScript errors during scanning', not errs, errs[:2])
    b.close()
print(f'{sum(res)}/{len(res)} scanner checks passed')
sys.exit(0 if all(res) else 1)
