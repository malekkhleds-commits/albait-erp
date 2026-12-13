import os
import sys
from playwright.sync_api import sync_playwright

OUT = os.path.join(os.environ.get('E2E_OUT', __import__('tempfile').gettempdir()), 'print_test') + os.sep
os.makedirs(OUT, exist_ok=True)
results = []
def check(name, ok, detail=''):
    results.append((name, bool(ok)))
    print(('PASS ' if ok else 'FAIL ') + name + (' — ' + detail if detail else ''))

PRINT_TABS = ['dashboard', 'items', 'purchases', 'sales', 'cash', 'expenses', 'close', 'debts', 'partners', 'users']

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={'width': 1100, 'height': 900})
    errs = []
    pg.on('dialog', lambda d: d.accept())
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://127.0.0.1:8765/index.html')
    pg.evaluate("localStorage.clear()")
    pg.reload()
    pg.evaluate("seedData()")
    pg.evaluate("""() => {
        const id = nextId('SAL','sale');
        const doc = ERP.sale(ctx(), { id, date: '2026-12-05', party: 'زبون تجريبي', currency: 'SAR',
            lines: [{ item: 'A', qty: 1, unitPrice: '30.00' }], discount: '5.00', paid: '10.00', by: 'اختبار' });
        doc.at = new Date('2026-12-05T10:15:00Z').toISOString();
        save(); render();
    }""")
    pg.evaluate("""() => { ERP.expense(ctx(), { id: 'EXP-T1', date: '2026-12-05', category: 'كهرباء وماء',
        amount: '50.00', currency: 'SAR', paidNow: true, payee: 'شركة الكهرباء', note: '', by: 'اختبار' }); save(); render(); }""")
    exch_ok = pg.evaluate("""() => { try { ERP.exchange(ctx(), { id: 'EXC-T1', date: '2026-12-05', sellCur: 'SAR', sellAmount: '100', buyCur: 'YER', buyAmount: '40000' }); save(); render(); return true; } catch (e) { return String(e.message || e); } }""")
    check('exchange doc created for test', exch_ok is True, str(exch_ok))

    # 1) settings: owner edits shop info through the real form
    pg.evaluate("go('settings')")
    check('settings shows shop form', pg.query_selector('input[name=n]') is not None)
    pg.fill('form[onsubmit*="saveShop"] input[name=n]', 'محل تجريبي للطباعة')
    pg.fill('input[name=a]', 'صنعاء - شارع الزبيري')
    pg.fill('input[name=p]', '777000000')
    pg.click('text=حفظ بيانات المحل')
    shop = pg.evaluate("ST.shop")
    check('shop info saved to state', shop['name'] == 'محل تجريبي للطباعة' and shop['phone'] == '777000000', str(shop))

    # 2) print button on every data page
    for tab in PRINT_TABS:
        pg.evaluate(f"go('{tab}')")
        has_bar = pg.query_selector('.pv-bar.no-print button') is not None
        check(f'print bar on tab {tab}', has_bar)
        if not has_bar:
            continue
        pg.click('.pv-bar.no-print button')
        sheet = pg.inner_text('#pvSheet')
        check(f'  {tab}: letterhead has new shop name', 'محل تجريبي للطباعة' in sheet)
        check(f'  {tab}: doc/print number and user present', 'رقم الطباعة: PRT-' in sheet and 'بواسطة: ' in sheet)
        clean = pg.evaluate("!document.querySelector('#pvSheet').querySelector('button,form,input,select,textarea')")
        check(f'  {tab}: no controls inside printed sheet', clean)
        pg.evaluate("pvClose()")

    # 3) expense voucher and exchange receipt from their rows
    pg.evaluate("go('expenses')")
    pg.click('button[onclick*="printDoc(\'expense\'"]')
    s = pg.inner_text('#pvSheet')
    check('expense voucher title', 'سند صرف مصروف' in s)
    check('expense voucher payee & amount', 'شركة الكهرباء' in s and '50' in s)
    check('expense voucher signatures', 'توقيع المستلم' in s and 'توقيع المعتمد' in s)
    pg.evaluate("pvClose()")

    if exch_ok is True:
        pg.evaluate("go('cash')")
        pg.click('button[onclick*="printDoc(\'exchange\'"]')
        s = pg.inner_text('#pvSheet')
        check('exchange receipt title', 'إيصال صرف عملة' in s and 'EXC-T1' in s)
        pg.evaluate("pvClose()")

    # 4) existing invoice buttons in sales still open the invoice
    pg.evaluate("go('sales')")
    pg.click('button[onclick*="printInvoice("]')
    check('sales row print opens invoice', 'فاتورة بيع' in pg.inner_text('#pvSheet'))
    pg.evaluate("pvClose()")

    # 5) paper: A4 landscape option changes @page and keeps footer with shop name
    pg.evaluate("go('items')")
    pg.evaluate("printTab()")
    pg.locator('#pvModal select', has=pg.locator('option[value="a4l"]')).select_option('a4l')
    page_css = pg.evaluate("document.getElementById('pvPage').textContent")
    check('landscape @page rule', 'A4 landscape' in page_css, page_css[:90])
    check('footer carries shop name and page count', 'محل تجريبي للطباعة' in page_css and 'counter(pages)' in page_css)
    pg.evaluate("pvSetPaper('a4')")
    check('back to portrait', 'size:A4;' in pg.evaluate("document.getElementById('pvPage').textContent"))

    # 6) print media: controls hidden
    pg.emulate_media(media='print')
    hidden = pg.evaluate("""() => ['.pv-tools','.no-print','#pvModal button'].every(sel =>
        [...document.querySelectorAll(sel)].every(n => getComputedStyle(n).display === 'none'))""")
    check('print media hides controls and bars', hidden)
    pg.pdf(path=OUT + 'items_view_a4l.pdf', format='A4', landscape=True, print_background=True, prefer_css_page_size=True)
    pg.emulate_media(media='screen')
    pg.evaluate("pvClose()")

    # 7) expense voucher PDF (A4 portrait)
    pg.evaluate("printDoc('expense','EXP-T1')")
    pg.emulate_media(media='print')
    pg.pdf(path=OUT + 'expense_voucher_a4.pdf', format='A4', print_background=True, prefer_css_page_size=True)
    pg.emulate_media(media='screen')
    pg.evaluate("pvClose()")

    # 8) logo upload path
    pg.evaluate("go('settings')")
    pg.set_input_files('input[type=file][accept*="image"]', OUT.replace(os.path.join(os.environ.get('E2E_OUT', __import__('tempfile').gettempdir()), 'print_test') + os.sep, os.path.join(os.environ.get('E2E_OUT', __import__('tempfile').gettempdir()), 'print_test') + os.sep) + 'logo.png')
    pg.wait_for_timeout(600)
    check('logo saved as data url', (pg.evaluate("ST.shop.logo") or '').startswith('data:image/png'))
    pg.evaluate("printDoc('expense','EXP-T1')")
    check('uploaded logo shown on sheet', pg.query_selector('#pvSheet img.pv-logo-img') is not None)
    pg.evaluate("pvClose()")

    # 9) phone layout: no horizontal page scroll
    pm = b.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    pm.on('dialog', lambda d: d.accept())
    pm.on('pageerror', lambda e: errs.append(str(e)))
    pm.goto('http://127.0.0.1:8765/index.html')
    pm.evaluate("localStorage.clear()"); pm.reload()
    pm.evaluate("seedData()")
    pm.evaluate("go('sales')"); pm.evaluate("printTab()")
    overflow = pm.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
    check('phone: no page-level horizontal overflow', overflow <= 1, f'overflow={overflow}px')
    check('phone: print button visible', pm.is_visible('#pvModal .pv-btns button'))

    check('no page errors', not errs, '; '.join(errs)[:300])
    b.close()

passed = sum(1 for _, ok in results if ok)
print(f'\n{passed}/{len(results)} passed')
sys.exit(0 if passed == len(results) else 1)
