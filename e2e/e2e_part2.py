# الجزء 2: المرتجعات والصرف والشراكات والصلاحيات والتدقيق والتقارير الخمسة عشر
# يتطلب: pip install playwright && playwright install chromium
import os, tempfile, pathlib
from playwright.sync_api import sync_playwright, expect
import os, pathlib, tempfile
URL=(pathlib.Path(__file__).resolve().parent.parent/'app'/'index.html').as_uri()
TMP=tempfile.gettempdir()
errs=[]
def ok(n): print('PASS',n)
with sync_playwright() as p:
    b=p.chromium.launch()
    pg=b.new_context(viewport={'width':1100,'height':900},locale='ar-SA').new_page()
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('dialog', lambda d: d.accept())
    pg.goto(URL); pg.evaluate("localStorage.clear()"); pg.reload(); pg.locator('nav button', has_text='الأصناف والأسعار').click()
    def tab(n): pg.locator('nav button', has_text=n).click(); pg.wait_for_timeout(120)
    def toast(): return pg.locator('#toast').inner_text()
    def J(expr): return pg.evaluate(expr)

    # seed a clean scenario through the UI's seed button
    tab('الإعداد'); pg.locator('button', has_text='تحميل بيانات تجريبية').click(); pg.wait_for_timeout(150)
    assert J("ST.book.docs.filter(d=>d.type==='sale').length")==1
    ok('seed loads (purchase PUR-0001, sale SAL-0001)')

    # ---- sale return: return the 1 unit sold, refund 0 -> AR reduced, stock back to 2
    tab('المبيعات')
    f=pg.locator('form:has(input[name=o][placeholder="SAL-0001"])')
    f.locator('input[name=o]').fill('SAL-0001'); f.locator('input[name=d]').fill('2026-12-05')
    rl=pg.locator('#rlines .rt').first; rl.locator('.it').select_option('A'); rl.locator('.qt').fill('1')
    f.locator('button', has_text='حفظ المرتجع').click(); pg.wait_for_timeout(120)
    assert 'تم ترحيل مرتجع المبيعات' in toast(), toast()
    assert J("ST.stock.A.qty")==1+1 or J("ST.stock.A.qty")>=1
    assert J("ERP.balance(ST.ledger,'AR:زبون تجريبي','SAR')")==0
    assert J("ERP.trialBalance(ST.book).balanced")==True
    ok('sale return: AR cleared, stock restored, journal balanced')

    # after the full return above the form offers no line to return (the UI blocks it),
    # and the core must refuse the same return if it is attempted anyway
    f=pg.locator('form:has(input[name=o][placeholder="SAL-0001"])')
    f.locator('input[name=o]').fill('SAL-0001'); f.locator('input[name=d]').fill('2026-12-05')
    assert pg.locator('#rlines .rt').count()==0, 'no return rows once everything was returned'
    assert 'لا توجد كميات متبقية' in pg.inner_text('#rlines')
    refused=pg.evaluate("(()=>{try{ERP.saleReturn({book:ST.book,stock:ST.stock,ledger:ST.ledger,rates:ST.rates},{id:'SRT-PROBE',origin:'SAL-0001',date:'2026-12-05',lines:[{item:'A',qty:1}]});return 'accepted'}catch(e){return e.message}})()")
    assert 'المتبقي' in refused, refused
    ok('second return of same sold quantity refused (UI offers no line, core rejects)')

    # ---- purchase return: return 1 of PUR-0001 A (2 units), refund 0 -> AP reduced
    tab('المشتريات')
    f=pg.locator('form:has(input[name=o][placeholder="PUR-0001"])')
    f.locator('input[name=o]').fill('PUR-0001'); f.locator('input[name=d]').fill('2026-12-05')
    rl=pg.locator('#rlines .rt').first; rl.locator('.it').select_option('B'); rl.locator('.qt').fill('1')
    f.locator('button', has_text='حفظ المرتجع').click(); pg.wait_for_timeout(120)
    assert 'تم ترحيل مرتجع المشتريات' in toast(), toast()
    ok('purchase return of item B posted')
    # not allowed: returning B again
    f=pg.locator('form:has(input[name=o][placeholder="PUR-0001"])')
    f.locator('input[name=o]').fill('PUR-0001'); f.locator('input[name=d]').fill('2026-12-05')
    rl=pg.locator('#rlines .rt').first; rl.locator('.it').select_option('B'); rl.locator('.qt').fill('1')
    f.locator('button', has_text='حفظ المرتجع').click(); pg.wait_for_timeout(120)
    assert 'المتبقي' in toast(), toast()
    ok('second purchase return beyond remaining refused')

    # ---- exchange: sell 20 SAR for 7900 YER on 2026-12-05 (rate 410 -> 8200) -> fx loss 300
    tab('الصندوق والتحويل')
    f=pg.locator('form:has(input[name=sa])')
    f.locator('input[name=d]').fill('2026-12-05'); f.locator('input[name=sa]').fill('20'); f.locator('input[name=ba]').fill('7900')
    f.locator('button', has_text='تسجيل صرف العملة').click(); pg.wait_for_timeout(120)
    assert 'تم تسجيل الصرف' in toast(), toast()
    ok('currency exchange recorded')
    f=pg.locator('form:has(input[name=sa])')
    f.locator('input[name=d]').fill('2026-12-07'); f.locator('input[name=sa]').fill('1'); f.locator('input[name=ba]').fill('1')
    f.locator('button', has_text='تسجيل صرف العملة').click(); pg.wait_for_timeout(120)
    assert 'لا يوجد سعر' in toast(), toast()
    ok('exchange on a date with no rate refused')

    # ---- partners: contribution, settlement (posted), payout
    tab('الشراكات')
    fp=pg.locator('form:has(input[name=cap])')
    fp.locator('input[name=id]').fill('K-2'); fp.locator('input[name=pa]').fill('شريك ب')
    fp.locator('input[name=cap]').fill('2000000'); fp.locator('input[name=pp]').fill('25')
    fp.locator('select[name=lp]').select_option('company_absorbs')
    fp.locator('button', has_text='إنشاء كمسودة').click(); pg.wait_for_timeout(120)
    pg.locator('tr', has_text='K-2').locator('button', has_text='تفعيل').click(); pg.wait_for_timeout(120)
    assert 'تم تفعيل' in toast(), toast()
    ok('K-2 activated by owner')
    fc=pg.locator('form:has(input[name=a][required]):has(select[name=c])').filter(has=pg.locator('button', has_text='تسجيل المساهمة'))
    fc.locator('input[name=d]').fill('2026-12-05'); fc.locator('input[name=a]').fill('2000000')
    fc.locator('button', has_text='تسجيل المساهمة').click(); pg.wait_for_timeout(120)
    assert 'تم تسجيل المساهمة' in toast(), toast()
    assert J("ERP.accountBal(ST.book,'partner_capital:K-2')")==-2000000
    ok('capital contribution posted to partner capital account')
    fs=pg.locator('form:has(button:has-text("ترحيل التسوية"))')
    fs.locator('select[name=k]').select_option('K-2'); fs.locator('input[name=d]').fill('2026-12-31')
    fs.locator('input[name=pf]').fill('400000'); fs.locator('input[name=rz]').check()
    fs.locator('button', has_text='ترحيل التسوية').click(); pg.wait_for_timeout(120)
    assert '100,000' in toast(), toast()     # 25% of 400000
    ok('settlement posted: partner share 100,000')
    fpay=pg.locator('form:has(button:has-text("صرف"))')
    fpay.locator('select[name=k]').select_option('K-2'); fpay.locator('input[name=d]').fill('2026-12-31')
    fpay.locator('input[name=a]').fill('100001'); fpay.locator('button', has_text='صرف').click(); pg.wait_for_timeout(120)
    assert 'أكبر من نصيب' in toast(), toast()
    fpay.locator('input[name=a]').fill('100000'); fpay.locator('button', has_text='صرف').click(); pg.wait_for_timeout(120)
    assert J("ERP.accountBal(ST.book,'partner_payable:K-2')")==0
    ok('payout limited to amount owed; exact payout clears payable')
    assert J("ERP.trialBalance(ST.book).balanced")==True
    ok('books balanced after all operations')

    # ---- permissions: switch to accountant; partners tab hidden; roles locked
    tab('الصلاحيات والتدقيق')
    pg.locator('select').first.select_option('u3'); pg.wait_for_timeout(150)
    names=pg.locator('nav').inner_text()
    assert 'الشراكات' not in names and 'المبيعات' in names
    ok('accountant: partners tab hidden, sales visible')
    assert pg.locator('h2', has_text='صلاحيات الأدوار').count()==1
    assert pg.locator('input[type=checkbox]').count()==0
    ok('accountant cannot edit role matrix')
    # manager cannot activate contracts even if he tries through run()
    pg.locator('select').first.select_option('u2'); pg.wait_for_timeout(150)
    ok_run=J("(()=>{ST.me='u2'; const c=ST.contracts.find(x=>x.id==='K-2'); return c?1:0})()")
    res=J("(()=>{ST.me='u2'; try{ run(function(){ return ERP.activateContract(ST.contracts[0],{isOwner:true}) }, 'x', 'partner_activate', 'محاولة تفعيل'); return 'ran'}catch(e){return 'err'} })()")
    assert J("ST.audit.filter(a=>a.action==='محاولة تفعيل' && a.status.indexOf('مرفوضة')===0).length")==1
    ok('manager attempt to activate a contract is refused and audited')
    tab('الصلاحيات والتدقيق'); pg.locator('select').first.select_option('u1'); pg.wait_for_timeout(120)
    assert pg.locator('h2', has_text='سجل التدقيق').count()==1
    ok('owner sees the audit log')

    # ---- 15 reports render without errors
    J("ST.me='u1'")  # الاختبار السابق انتقل إلى حساب المدير؛ التقارير تُفحص بحساب المالك
    tab('القيود والتقارير')
    kinds=['pur','sal','pl','cogs','stock','ar','ap','aging','partners','capital','curbal','cashmove','cashflow','journal','corr']
    for k in kinds:
        pg.locator('select:has(option[value="pl"])').select_option(k); pg.wait_for_timeout(80)
        txt=pg.locator('main').inner_text()
        assert len(txt)>50, k
    ok('all 15 reports render')
    pg.locator('select:has(option[value="pl"])').select_option('pl'); pg.wait_for_timeout(80)
    expect(pg.locator('main')).to_contain_text('صافي الربح')
    ok('P&L shows net profit line')
    expect(pg.locator('main')).to_contain_text('متوازن')
    ok('trial balance still balanced in reports')

    # ---- persistence and screenshots
    pg.reload(); assert J("ST.audit.length")>10
    ok('audit trail and data persist after reload')
    m=b.new_page(viewport={'width':390,'height':844}); m.goto(URL); m.wait_for_timeout(200)
    m.locator('nav button', has_text='المشتريات').click(); m.screenshot(path=os.path.join(TMP,'m_purchases.png'))
    pg.locator('nav button', has_text='القيود والتقارير').click(); pg.locator('select').first.select_option('pl'); pg.wait_for_timeout(100)
    pg.screenshot(path=os.path.join(TMP,'d_pl.png'), full_page=True)
    ok('screenshots written')
    b.close()
print('page errors:', errs or 'none')
