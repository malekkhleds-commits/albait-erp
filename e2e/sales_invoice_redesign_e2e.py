#!/usr/bin/env python3
"""Sales invoice UX/security regression checks. Uses dates relative to local today."""
import os, subprocess, time, socket
from datetime import date, timedelta
from playwright.sync_api import sync_playwright

ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def free_port():
    s=socket.socket(); s.bind(('127.0.0.1',0)); p=s.getsockname()[1]; s.close(); return p

port=free_port(); server=subprocess.Popen(['python3','-m','http.server',str(port),'--bind','127.0.0.1'],cwd=ROOT,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
checks=[]
def ok(name, cond=True):
    if not cond: raise AssertionError(name)
    checks.append(name); print('PASS',name)
try:
    time.sleep(.5)
    with sync_playwright() as p:
        browser=p.chromium.launch(headless=True, executable_path=os.environ.get('CHROMIUM_PATH') or None, args=['--no-sandbox'])
        context=browser.new_context(viewport={'width':1280,'height':900}); context.add_init_script("Object.defineProperty(window,'localStorage',{value:(()=>{const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k),clear:()=>m.clear()}})()})"); page=context.new_page(); page.route('https://**', lambda route: route.abort())
        page.set_content(open(os.path.join(ROOT,'app','index.html'),encoding='utf-8').read(), wait_until='domcontentloaded'); page.wait_for_timeout(150)
        # Reset and seed predictable test state; date-based exchange rates stay relative to today.
        page.evaluate("""() => { ST=fresh(); ST.me='u1'; ST.rates=[]; ST.items={}; ST.stock={};
          ST.items.Y={code:'Y',name:'صنف يمني',barcode:'1111111111111',sale:{cur:'YER',minor:1000}};
          ST.items.S={code:'S',name:'صنف سعودي',barcode:'2222222222222',sale:{cur:'SAR',minor:1000}};
          ST.items.N={code:'N',name:'بلا صرف',barcode:'3333333333333',sale:{cur:'AED',minor:1000}};
          ST.items.O={code:'O',name:'صرف قديم',barcode:'5555555555555',sale:{cur:'USD',minor:1000}};
          ST.items.Z={code:'Z',name:'بلا سعر',barcode:'4444444444444'};
          ST.stock={Y:{qty:20,value:10000},S:{qty:20,value:20000},N:{qty:20,value:20000},O:{qty:20,value:20000},Z:{qty:20,value:20000}}; ST.warehouseStocks.main=JSON.parse(JSON.stringify(ST.stock));
          ST.rates.push({currency:'SAR',rate:410,date:(()=>{let d=new Date();d.setDate(d.getDate()-2);return d.toISOString().slice(0,10)})()});
          ST.rates.push({currency:'USD',rate:250,date:(()=>{let d=new Date();d.setDate(d.getDate()-10);return d.toISOString().slice(0,10)})()}); save(); go('sales'); }""")
        ok('cost/profit display defaults to hidden', 'متوسط التكلفة' not in page.locator('main').inner_text() and page.get_by_role('button',name='إظهار التكلفة والربح').count()==1)
        page.get_by_role('button',name='إظهار التكلفة والربح').click()
        ok('authorized toggle reveals cost/profit', 'متوسط التكلفة' in page.locator('main').inner_text() and page.evaluate("localStorage.getItem('albait-cost-visibility')==='1'"))
        page.get_by_role('button',name='إخفاء التكلفة والربح').click()
        ok('hide toggle persists separately', 'متوسط التكلفة' not in page.locator('main').inner_text() and page.evaluate("localStorage.getItem('albait-cost-visibility')==='0'"))
        page.get_by_role('button',name='إظهار التكلفة والربح').click()
        ok('1. blank option exists before selecting a product', page.locator('#lines .it option').first.get_attribute('value')=='')
        page.locator('#lines .it').first.select_option('Y')
        ok('2. YER item from list auto-fills price', page.locator('#lines .pr').first.input_value()=='1000')
        page.locator('#lines .it').first.select_option('S')
        ok('3. SAR item converts with dated exchange rate', page.locator('#lines .pr').first.input_value() in ('4100','4100.00'))
        old_invoice_day=page.evaluate("(()=>{let d=new Date();d.setDate(d.getDate()-3);return d.toISOString().slice(0,10)})()")
        page.locator('form').first.locator('input[name=d]').fill(old_invoice_day)
        ok('automatic price recalculates when invoice date changes', page.locator('#lines .pr').first.input_value()=='')
        page.locator('form').first.locator('input[name=d]').fill(page.evaluate("new Date().toISOString().slice(0,10)"))
        ok('automatic price restores from the latest eligible rate', page.locator('#lines .pr').first.input_value()=='4100')
        page.locator('#lines .it').first.select_option('N')
        ok('4. foreign item without exchange rate leaves price blank', page.locator('#lines .pr').first.input_value()=='')
        page.locator('#lines .it').first.select_option('O')
        ok('5. exchange rate older than 7 days warns', 'عمر سعر الصرف' in page.locator('#lines').inner_text())
        page.locator('#lines .it').first.select_option('Z')
        ok('6. item without sale price explains manual entry', 'لا يوجد سعر بيع' in page.locator('#lines').inner_text())
        page.locator('#lines .it').first.select_option('Y'); page.locator('#lines .qt').first.fill('2')
        page.locator('#lines .pr').first.fill('1500'); page.locator('#lines .qt').first.fill('3')
        ok('7. manual price remains after quantity change', page.locator('#lines .pr').first.input_value()=='1500')
        page.locator('form').first.locator('input[name=d]').fill(old_invoice_day)
        ok('manual price is not changed by invoice date update', page.locator('#lines .pr').first.input_value()=='1500')
        page.locator('form').first.locator('input[name=d]').fill(page.evaluate("new Date().toISOString().slice(0,10)"))
        page.locator('#lines .it').first.select_option('S')
        ok('8. changing item replaces manual price with item price notice', 'استُبدل السعر اليدوي بسعر الصنف' in page.locator('#lines').inner_text())
        page.locator('#lines .pr').first.fill('100'); page.locator('#lines .qt').first.fill('1')
        ok('9. loss sale warning is visible', 'بيع بخسارة' in page.locator('#lines').inner_text())
        ok('10. live totals summary exists', page.locator('#saleLiveSummary').count()==1)
        page.locator('#lines .pr').first.fill('10.00')
        ok('11. zero decimal YER accepted', page.locator('#lines .pr').first.input_value()=='10')
        page.locator('#lines .pr').first.fill('10.50')
        ok('12. fractional YER blocks saving', 'الريال اليمني بلا كسور' in page.locator('#lines').inner_text())
        # Existing weighted-average accounting is still the source of COGS.
        page.locator('#lines .pr').first.fill('5000'); page.locator('#lines .qt').first.fill('1')
        page.locator('input[name=p]').fill('عميل اختبار'); page.locator('select[name=st]').select_option('cash')
        page.locator('form:has(input[name=dis]) button:has-text("حفظ الفاتورة")').click(timeout=10000); page.wait_for_timeout(150)
        doc=page.evaluate("ST.book.docs.find(d=>d.type==='sale')")
        ok('13. save posts COGS from weighted average', bool(doc and doc['cogsBase']==1000))
        page.evaluate("printInvoice(ST.book.docs.find(d=>d.type==='sale').id)")
        ok('14. customer invoice contains no cost/profit fields', 'cogsBase' not in page.locator('#pvSheet').inner_text() and 'الربح' not in page.locator('#pvSheet').inner_text())
        page.evaluate('PV.internal=true;pvRefresh()')
        ok('15. internal copy shows cost/profit only when authorized', 'نسخة داخلية — لا تُسلَّم للعميل' in page.locator('#pvSheet').inner_text())
        page.evaluate("pvOpen({kind:'invoice',docId:ST.book.docs.find(d=>d.type==='sale').id})")
        ok('16. opening next invoice resets internal copy', page.locator('#pvModal input[type=checkbox]').count()==1 and not page.locator('#pvModal input[type=checkbox]').is_checked())
        # Unauthorized user cannot see any cost/profit UI, even if a stale internal flag is true.
        unauthorized=page.evaluate("ST.me='u3';ST.roles.accountant=ST.roles.accountant.filter(x=>x!=='reports');save();PV.internal=true;({sales:vSales(),dash:vDash(),sheet:pvInvoiceSheet(),tools:pvTools()})")
        ok('17. no-cost user sees no cost/profit in sales register and stock card', 'التكلفة يمني' not in unauthorized['sales'] and 'الربح الإجمالي' not in unauthorized['sales'] and 'متوسط التكلفة' not in unauthorized['sales'])
        ok('dashboard hides monthly profit and inventory value without permission', 'مجمل ربح الشهر' not in unauthorized['dash'] and 'قيمة المخزون' not in unauthorized['dash'])
        ok('unauthorized user cannot enable internal print or see costs', 'إجمالي التكلفة' not in unauthorized['sheet'] and 'نسخة داخلية' not in unauthorized['tools'])
        page.evaluate("PV.internal=false;PV.open=false;var pm=document.getElementById('pvModal');if(pm)pm.remove();document.body.classList.remove('pv-on');ST.me='u1'")
        # Barcode uses same line fill and increments quantity rather than duplicate row.
        page.evaluate("go('sales')")
        page.locator('#saleBc').fill('1111111111111'); page.locator('#saleBc').press('Enter')
        page.locator('#saleBc').fill('1111111111111'); page.locator('#saleBc').press('Enter')
        ok('19. repeated barcode increments quantity on same row', page.locator('#lines .ln').count()==1 and page.locator('#lines .qt').first.input_value()=='2')
        page.evaluate("sbcSuggest('صنف سعودي')")
        page.locator('#saleBcRes button').first.click()
        ok('search suggestion uses the same item-fill function', page.locator('#lines .ln').count()==2 and page.locator('#lines .ln').nth(1).locator('.pr').input_value()=='4100')
        page.evaluate("lookupBc('1111111111111') // scanInto calls lookupBc with the detected camera value")
        ok('camera scan callback uses the same barcode fill path', page.locator('#lines .ln').first.locator('.qt').input_value()=='3')
        # 390px mobile viewport must not horizontally overflow document.
        page.set_viewport_size({'width':390,'height':844}); page.wait_for_timeout(100)
        ok('23. mobile page has no horizontal overflow', page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'))
        browser.close()
finally:
    server.terminate(); server.wait(timeout=5)
print(f'\n{len(checks)} sales invoice checks passed')
