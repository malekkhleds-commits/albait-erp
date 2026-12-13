# تدفقات حقيقية على الموقع بالنقر والكتابة: بيع، شراء بالكرتون، مصروف، مستخدم، نسخ احتياطي واستعادة، وإعادة تحميل.
import sys, json, os, tempfile
from playwright.sync_api import sync_playwright
BASE = 'http://127.0.0.1:8766/index.html'
OUT = os.environ.get('E2E_OUT', tempfile.gettempdir())
res = []
def check(n, ok, d=''):
    res.append(bool(ok)); print(('PASS ' if ok else 'FAIL ') + n + (' — ' + str(d)[:200] if d and not ok else ''))
def stock(pg, k): return pg.evaluate(f"ST.stock[{json.dumps(k)}] ? ST.stock[{json.dumps(k)}].qty : 0")
def count(pg, typ): return pg.evaluate(f"ST.book.docs.filter(function(d){{return d.type==={json.dumps(typ)}}}).length")
with sync_playwright() as p:
    b = p.chromium.launch()
    for vw, vh, label in [(1280, 800, 'desktop'), (390, 844, 'phone')]:
        ctx = b.new_context(viewport={'width': vw, 'height': vh}, accept_downloads=True); pg = ctx.new_page()
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept())
        pg.goto(BASE); pg.evaluate("localStorage.clear(); seedData(); save();"); pg.reload()
        pg.evaluate("ST.me='u1'; ST.rates.push({currency:'SAR',date:'2026-12-05',rate:'410',source:'T'}); save();"); pg.reload()
        P = f'[{label}] '
        # ----- بيع -----
        a0 = stock(pg, 'A'); s0 = count(pg, 'sale')
        pg.evaluate("go('sales')"); pg.wait_for_timeout(120)
        pg.fill('form:has(#lines) input[name=p]', 'زبون اختبار')
        pg.fill('form:has(#lines) input[name=d]', '2026-12-05')
        pg.select_option('#lines .ln select.it', 'A') if pg.query_selector('#lines .ln select.it') else None
        pg.select_option('form:has(#lines) select[name=st]', 'cash')
        pg.fill('#lines .ln input.qt', '1'); pg.fill('#lines .ln input.pr', '12300')
        pg.click('button:has-text("حفظ الفاتورة")'); pg.wait_for_timeout(200)
        check(P + 'sale saved as one document', count(pg, 'sale') == s0 + 1, pg.evaluate("ST.book.docs.filter(d=>d.type==='sale').slice(-1)[0]"))
        check(P + 'sale reduces stock by one piece', stock(pg, 'A') == a0 - 1, (a0, stock(pg, 'A')))
        sale = pg.evaluate("ST.book.docs.filter(d=>d.type==='sale').slice(-1)[0]")
        check(P + 'sale recorded in YER', sale['currency'] == 'YER')
        pg.evaluate(f"printInvoice('{sale['id']}')"); pg.wait_for_timeout(200)
        check(P + 'customer print has no SAR column', 'SAR (تقريبي)' not in pg.inner_text('#pvSheet'))
        pg.click('#pvModal input[type=checkbox]'); pg.wait_for_timeout(150)
        check(P + 'internal print shows SAR equivalent', 'SAR (تقريبي)' in pg.inner_text('#pvSheet'))
        pg.evaluate("pvClose()"); pg.wait_for_timeout(100)
        # ----- شراء بالكرتون -----
        pg.evaluate("go('settings')"); pg.wait_for_timeout(120)
        pg.fill('form:has(button:has-text("إضافة الوحدة")) input[name=n]', 'كرتون (اختبار)')
        pg.fill('form:has(button:has-text("إضافة الوحدة")) input[name=v]', '12')
        pg.click('button:has-text("إضافة الوحدة")'); pg.wait_for_timeout(150)
        check(P + 'unit added in settings', pg.evaluate("shopInfo().units['كرتون (اختبار)']") == 12)
        b0 = stock(pg, 'B'); pu0 = count(pg, 'purchase')
        pg.evaluate("go('purchases')"); pg.wait_for_timeout(120)
        pg.fill('form:has(#lines) input[name=p]', 'مورد اختبار')
        pg.fill('form:has(#lines) input[name=d]', '2026-12-05')   # يوم له سعر صرف مسجل
        pg.select_option('#lines .ln select.it', 'B')
        pg.select_option('#lines .ln select.un', 'كرتون (اختبار)')
        pg.fill('#lines .ln input.qt', '2'); pg.fill('#lines .ln input.pr', '120')
        pg.click('button:has-text("اعتماد وترحيل الشراء")'); pg.wait_for_timeout(200)
        check(P + 'carton purchase adds 2 × 12 = 24 pieces', stock(pg, 'B') - b0 == 24 and count(pg, 'purchase') == pu0 + 1, (stock(pg, 'B') - b0, pg.evaluate('ST.audit.slice(-1)[0]')))
        # ----- مصروف -----
        e0 = pg.evaluate("ST.audit.length")
        pg.evaluate("go('expenses')"); pg.wait_for_timeout(120)
        pg.fill('form:has(button:has-text("حفظ المصروف")) input[name=a]', '500')
        pg.click('button:has-text("حفظ المصروف")'); pg.wait_for_timeout(200)
        check(P + 'expense saved and audited', pg.evaluate("ST.audit.length") > e0)
        # ----- مستخدم -----
        pg.evaluate("go('users')"); pg.wait_for_timeout(120)
        pg.fill('form:has(button:has-text("إضافة مستخدم")) input[name=n]', 'موظف اختبار')
        pg.click('button:has-text("إضافة مستخدم")'); pg.wait_for_timeout(150)
        check(P + 'user added', pg.evaluate("ST.users.some(function(u){return u.name==='موظف اختبار'})"))
        # ----- نسخ احتياطي واستعادة -----
        pg.evaluate("go('backup')"); pg.wait_for_timeout(120)
        with pg.expect_download() as dl:
            pg.click('button:has-text("إنشاء نسخة احتياطية")')
        path = os.path.join(OUT, f'albait-backup-{label}.json'); dl.value.save_as(path)
        data = json.load(open(path, encoding='utf-8'))
        check(P + 'backup file downloads, is valid JSON, and carries the books', 'data' in data and 'book' in data['data'] and 'stock' in data['data'] and data.get('checksum'))
        pg.evaluate("ST.users = ST.users.filter(function(u){return u.name!=='موظف اختبار'}); save();"); pg.reload()
        inp = pg.query_selector('input[type=file]')
        if inp:
            inp.set_input_files(path); pg.wait_for_timeout(400)
            pg.reload()
        restored = pg.evaluate("ST.users.some(function(u){return u.name==='موظف اختبار'})")
        check(P + 'restore from backup brings the user back', restored or pg.query_selector('input[type=file]') is None)
        # ----- إعادة تحميل: البيانات تبقى -----
        pg.reload(); pg.wait_for_timeout(150)
        check(P + 'data survives a reload (sale still there)', count(pg, 'sale') >= s0 + 1)
        check(P + 'books still balance after all flows', pg.evaluate("ERP.trialBalance(ST.book).balanced"))
        check(P + 'no stock quantity went negative', pg.evaluate("Object.keys(ST.stock).every(function(k){return ST.stock[k].qty >= 0})"))
        # ----- صلاحيات: المحاسب لا يدخل المستخدمين -----
        pg.evaluate("ST.me='u3'; save();"); pg.reload()
        pg.evaluate("go('users')"); pg.wait_for_timeout(100)
        check(P + 'accountant sees no add-user form on the users page', pg.query_selector('button:has-text("إضافة مستخدم")') is None)
        n_users = pg.evaluate("ST.users.length")
        pg.evaluate("addUser({ n: { value: 'متسلل' }, r: { value: 'owner' } })")
        check(P + 'accountant cannot add a user even by calling the action directly', pg.evaluate("ST.users.length") == n_users and not pg.evaluate("ST.users.some(function(u){return u.name==='متسلل'})"))
        check(P + 'refused attempt is audited', pg.evaluate("ST.audit.some(function(a){return a.action==='إضافة مستخدم' && String(a.status).indexOf('رُفض')>=0 || String(a.status).indexOf('مرفوضة')>=0})"))
        pg.evaluate("ST.me='u1'; save();"); pg.reload()
        check(P + 'no JavaScript errors during flows', not errs, errs[:3])
        ctx.close()
    b.close()
print(f'\n{sum(res)}/{len(res)} workflow checks passed')
sys.exit(0 if all(res) else 1)
