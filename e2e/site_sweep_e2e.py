# فحص شامل للموقع: كل الصفحات × كل الأدوار × حجمين من الشاشة، والأخطاء، والطلبات الخارجية، والحالات الحدّية.
import sys, json
from playwright.sync_api import sync_playwright
BASE = 'http://127.0.0.1:8766/index.html'
res = []
def check(n, ok, d=''):
    res.append((n, bool(ok), d)); print(('PASS ' if ok else 'FAIL ') + n + (' — ' + str(d)[:160] if d and not ok else ''))
with sync_playwright() as p:
    b = p.chromium.launch()
    # 1) الطلبات الخارجية: أي شيء غير الخادم المحلي وخط Google يُسجَّل
    external = set()
    def on_req(r):
        u = r.url
        if not (u.startswith('http://127.0.0.1') or u.startswith('data:') or u.startswith('https://fonts.g')):
            external.add(u[:90])
    # 2) الصفحات × الأدوار × الأحجام
    for vw, vh, label in [(1280, 800, 'desktop'), (390, 844, 'phone')]:
        ctx = b.new_context(viewport={'width': vw, 'height': vh}, locale='ar-YE')
        pg = ctx.new_page()
        errs = []; console_errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: console_errs.append(m.text) if m.type == 'error' else None)
        pg.on('dialog', lambda d: d.accept())
        pg.on('request', on_req)
        pg.goto(BASE); pg.evaluate("localStorage.clear(); seedData(); save();"); pg.reload()
        check(f'[{label}] page loads with title and RTL/Arabic lang',
              pg.evaluate("document.documentElement.lang") == 'ar' and pg.evaluate("document.documentElement.dir") == 'rtl' and bool(pg.title()))
        for role in ['u1', 'u2', 'u3']:
            pg.evaluate(f"ST.me = '{role}'; save();"); pg.reload()
            keys = pg.evaluate("TABS.map(function(t){return t[0]})")
            for key in keys:
                pg.evaluate(f"go('{key}')"); pg.wait_for_timeout(60)
                txt = pg.inner_text('#main')
                bad = [w for w in ['undefined', 'NaN', '[object Object]', 'null'] if w in txt]
                check(f'[{label}] {role} renders "{key}" without leaked values', not bad and len(txt.strip()) > 0, bad)
                if label == 'phone':
                    overflow = pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
                    # الجداول العريضة تمرّر داخل حاوية خاصة؛ الصفحة نفسها يجب ألا تتمرّر أفقياً
                    check(f'[phone] {role} "{key}" has no page-level horizontal scroll', overflow <= 2, f'overflow={overflow}px')
        check(f'[{label}] no JavaScript errors across all pages', not errs, errs[:3])
        check(f'[{label}] no console errors', not [c for c in console_errs if 'favicon' not in c and 'ERR_' not in c], console_errs[:3])
        ctx.close()
    # 3) حالات حدّية: بداية فارغة، وحالة تالفة
    ctx = b.new_context(viewport={'width': 1280, 'height': 800}); pg = ctx.new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept())
    pg.goto(BASE); pg.evaluate("localStorage.clear()"); pg.reload()
    check('fresh start (no data) shows the dashboard without errors', 'مرحباً' in pg.inner_text('#main') and not errs, errs[:2])
    pg.evaluate("localStorage.setItem(KEY, '{broken json')"); pg.reload(); pg.wait_for_timeout(200)
    corrupt_ok = bool(pg.inner_text('body').strip())
    check('corrupted saved data does not produce a blank page', corrupt_ok)
    ctx.close()
    check('no external requests besides Google Fonts (privacy and offline check)', not external, sorted(external)[:5])
    b.close()
print(f'\n{sum(1 for r in res if r[1])}/{len(res)} checks passed')
failed = [r for r in res if not r[1]]
print('FAILED:' if failed else 'ALL GREEN')
for r in failed: print(' -', r[0], r[2])
sys.exit(1 if failed else 0)
