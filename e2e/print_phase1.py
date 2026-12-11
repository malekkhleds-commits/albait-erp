import os
import json, sys
from playwright.sync_api import sync_playwright
out = os.path.join(os.environ.get('E2E_OUT', __import__('tempfile').gettempdir()), 'print_test') + os.sep
os.makedirs(out, exist_ok=True)
results = []
def check(name, ok, detail=''):
    results.append((name, bool(ok)))
    print(('PASS ' if ok else 'FAIL ') + name + (' — ' + detail if detail else ''))

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={'width': 1100, 'height': 900})
    errs = []
    pg.on('dialog', lambda d: d.accept())
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://127.0.0.1:8765/index.html')
    pg.evaluate("localStorage.clear()")
    pg.reload()
    # seed through the app's own test seed, then create one sale through the real ERP core
    pg.evaluate("seedData()")
    pg.evaluate("""() => {
        const id = nextId('SAL','sale');
        
        const doc = ERP.sale(ctx(), { id, date: '2026-12-05', party: 'زبون تجريبي', currency: 'SAR',
            lines: [{ item: 'A', qty: 1, unitPrice: '30.00' }], discount: '5.00', paid: '10.00', by: 'اختبار' });
        doc.at = new Date('2026-12-05T10:15:00Z').toISOString();
        save(); render();
    }""")
    sale_id = pg.evaluate("ST.book.docs.filter(d=>d.type==='sale').slice(-1)[0].id")
    print('sale id:', sale_id)

    # 1) open invoice preview
    pg.evaluate(f"printInvoice('{sale_id}')")
    sheet = pg.inner_text('#pvSheet')
    check('invoice shows shop name', 'محل البيت الراقي' in sheet)
    check('invoice shows logo', pg.query_selector('#pvSheet .pv-brand svg') is not None)
    check('invoice shows doc number', sale_id in sheet)
    check('invoice shows date and time', '2026-12-05' in sheet and '· الوقت:' in sheet, )
    check('invoice shows discount row', 'الخصم' in sheet)
    check('invoice shows paid & remaining', 'المدفوع' in sheet and 'المتبقي' in sheet)
    check('invoice shows currency', 'SAR' in sheet)
    check('invoice shows thanks line', 'شكراً لتعاملكم معنا' in sheet)
    check('invoice shows printing user', 'بواسطة' in sheet)
    check('no reprint badge on original', 'نسخة مكررة' not in sheet)

    # 2) print media: toolbar must be hidden, sheet visible
    pg.emulate_media(media='print')
    tools_hidden = pg.evaluate("getComputedStyle(document.querySelector('.pv-tools')).display === 'none'")
    btn_hidden = pg.evaluate("[...document.querySelectorAll('#pvModal button')].every(b=>getComputedStyle(b).display==='none')")
    app_hidden = pg.evaluate("getComputedStyle(document.querySelector('.app')).display === 'none'")
    check('print: toolbar hidden', tools_hidden)
    check('print: all buttons hidden', btn_hidden)
    check('print: underlying app hidden', app_hidden)
    pg.pdf(path=out + 'invoice_a4.pdf', format='A4', print_background=True, prefer_css_page_size=True)
    pg.emulate_media(media='screen')

    # 3) reprint as copy: badge appears during print, then goes away
    seen = {}
    pg.evaluate("window.__printed=null; window.print=function(){window.__printed=document.querySelector('#pvSheet').innerText}")
    pg.evaluate("pvPrintCopy()")
    check('copy: badge present while printing', 'نسخة مكررة' in (pg.evaluate("window.__printed") or ''))
    check('copy: badge removed after printing', 'نسخة مكررة' not in pg.inner_text('#pvSheet'))

    # 4) thermal paper
    pg.evaluate("pvSetPaper('80')")
    check('thermal: body class set', pg.evaluate("document.body.classList.contains('pv-80')"))
    page_rule = pg.evaluate("document.getElementById('pvPage').textContent")
    check('thermal: @page 80mm rule', '80mm' in page_rule, page_rule)
    pg.emulate_media(media='print')
    pg.pdf(path=out + 'invoice_80mm.pdf', prefer_css_page_size=True, print_background=True)
    pg.emulate_media(media='screen')

    # 5) back to A4 and close: thermal class removed
    pg.evaluate("pvSetPaper('a4')")
    check('a4: thermal class removed', not pg.evaluate("document.body.classList.contains('pv-80')"))
    pg.evaluate("pvClose()")
    check('close: thermal class and page rule reset',
          not pg.evaluate("document.body.classList.contains('pv-on')") and '297' not in pg.evaluate("document.getElementById('pvPage').textContent") and '@page{size:A4' in pg.evaluate("document.getElementById('pvPage').textContent"))

    # 6) post-sale button card on sales view
    pg.evaluate(f"LAST_SALE='{sale_id}'; TAB='sales'; render()")
    check('post-sale print card shown', pg.evaluate("document.body.innerText").find('تم حفظ الفاتورة') >= 0)

    # 7) report still prints with logo
    pg.evaluate("pvShowReport()")
    check('report sheet has logo', pg.query_selector('#pvSheet .pv-brand svg') is not None)
    pg.evaluate("pvClose()")

    check('no page errors', not errs, '; '.join(errs)[:300])
    b.close()
print(f"\n{sum(ok for _,ok in results)}/{len(results)} passed")
