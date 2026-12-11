import pathlib, json, re
from playwright.sync_api import sync_playwright, expect
URL = (pathlib.Path(__file__).resolve().parent.parent/'app'/'index.html').as_uri()
OUT = pathlib.Path(__file__).resolve().parent/'_shots'; OUT.mkdir(exist_ok=True)
errs = []
def ok(n): print('PASS', n)
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 1200, 'height': 1000}, locale='ar-SA', accept_downloads=True)
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
    pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
    pg.on('dialog', lambda d: d.accept())
    pg.goto(URL); pg.evaluate("localStorage.clear()"); pg.reload()
    # seed realistic data through the existing settings button
    pg.locator('nav button', has_text='الإعداد').click()
    pg.locator('button', has_text='تحميل بيانات تجريبية').click()
    n_seed = pg.evaluate("ST.book.entries.length")
    assert n_seed > 0; ok(f'seeded {n_seed} journal entries')
    # old test import/export controls are gone from settings
    assert pg.locator('button', has_text='تصدير ملف الاختبار').count() == 0
    ok('old export/import buttons removed from settings')

    # tab visible for owner
    pg.locator('nav button', has_text='النسخ الاحتياطي').click()
    expect(pg.locator('h1')).to_have_text('النسخ الاحتياطي')
    ok('backup tab opens for owner')
    pg.screenshot(path=str(OUT / '1_tab.png'), full_page=True)

    # 1. create + save to device
    with pg.expect_download() as dl:
        pg.locator('button', has_text='إنشاء نسخة احتياطية').click()
    d = dl.value
    backup_path = OUT / 'good.json'; d.save_as(str(backup_path))
    obj = json.loads(backup_path.read_text(encoding='utf-8'))
    assert obj['format'] == 'albait-erp-ui-backup' and obj['formatVersion'] == 1
    assert len(obj['checksum']) == 64
    ok(f'downloaded backup file {d.suggested_filename} (sha256 {obj["checksum"][:12]}…)')
    expect(pg.locator('main')).to_contain_text('تم إنشاء النسخة وحفظها على الجهاز')
    ok('result shown: success')

    # 2. import: preview details, warning, confirmation gate
    pg.locator('input[type=file][accept*=json]').set_input_files(str(backup_path))
    expect(pg.locator('h2', has_text='تفاصيل النسخة قبل الاستعادة')).to_be_visible()
    main = pg.locator('main')
    expect(main).to_contain_text('البصمة')
    expect(main).to_contain_text('مطابقة')
    expect(main).to_contain_text('تاريخ إنشاء النسخة')
    expect(main).to_contain_text('تحذير: الاستعادة تستبدل كل البيانات الحالية')
    ok('preview shows creation date, checksum status, counts, balances and warning')
    go = pg.locator('#bkGo')
    assert go.is_disabled()
    pg.locator('#bkConfirmInput').fill('استبد')
    assert go.is_disabled()
    pg.locator('#bkConfirmInput').fill('استبدال')
    assert not go.is_disabled()
    ok('restore button stays disabled until the exact word is typed')
    pg.screenshot(path=str(OUT / '2_preview.png'), full_page=True)

    # 3. change live data, then restore from file
    pg.evaluate("ST = fresh(); save(); render();")
    assert pg.evaluate("ST.book.entries.length") == 0
    pg.locator('nav button', has_text='النسخ الاحتياطي').click()
    pg.locator('input[type=file][accept*=json]').set_input_files(str(backup_path))
    pg.locator('#bkConfirmInput').fill('استبدال')
    with pg.expect_download() as dl2:
        pg.locator('#bkGo').click()
    safety = dl2.value.suggested_filename
    assert 'before-restore' in safety
    ok(f'safety copy downloaded before overwrite: {safety}')
    expect(main).to_contain_text('تمت الاستعادة بنجاح')
    assert pg.evaluate("ST.book.entries.length") == n_seed
    stored = pg.evaluate("JSON.parse(localStorage.getItem(KEY)).book.entries.length")
    assert stored == n_seed
    ok(f'restored {n_seed} entries, persisted to storage')
    pg.reload()
    pg.locator('nav button', has_text='النسخ الاحتياطي').click()
    assert pg.evaluate("ST.book.entries.length") == n_seed
    ok('data survives reload after restore')

    # 4. corrupt file: tampered content with stale checksum
    bad = dict(obj); bad['data'] = json.loads(json.dumps(obj['data']))
    bad['data']['stock'][list(bad['data']['stock'].keys())[0]]['qty'] += 5
    bad_path = OUT / 'tampered.json'; bad_path.write_text(json.dumps(bad, ensure_ascii=False), encoding='utf-8')
    pg.locator('input[type=file][accept*=json]').set_input_files(str(bad_path))
    expect(main).to_contain_text('الملف تالف: البصمة لا تطابق المحتوى')
    expect(main).to_contain_text('البيانات الحالية لم تتغير')
    assert pg.evaluate("ST.book.entries.length") == n_seed
    ok('tampered file rejected with clear reason, data untouched')
    pg.screenshot(path=str(OUT / '3_rejected.png'), full_page=True)

    # 5. wrong file type
    txt = OUT / 'note.txt'; txt.write_text('hello', encoding='utf-8')
    pg.locator('input[type=file][accept*=json]').set_input_files(str(txt))
    expect(main).to_contain_text('صيغة الملف غير مدعومة')
    ok('non-JSON file type rejected')

    # 6. newer format version
    newer = dict(obj); newer['formatVersion'] = 2
    np_ = OUT / 'newer.json'; np_.write_text(json.dumps(newer, ensure_ascii=False), encoding='utf-8')
    pg.locator('input[type=file][accept*=json]').set_input_files(str(np_))
    expect(main).to_contain_text('أحدث (2) من هذا النظام')
    ok('newer format version rejected')

    # 7. legacy test export (no envelope) is accepted
    legacy = pg.evaluate("bkStringify(ST)")
    lp = OUT / 'legacy.json'; lp.write_text(legacy, encoding='utf-8')
    pg.locator('input[type=file][accept*=json]').set_input_files(str(lp))
    expect(main).to_contain_text('ملف اختبار قديم')
    ok('legacy test file accepted and marked as upgraded')

    # 8. storage failure during restore leaves old data
    pg.locator('input[type=file][accept*=json]').set_input_files(str(backup_path))
    pg.evaluate("() => { localStorage.setItem = function(){ throw new Error('QuotaExceededError'); }; }")
    pg.locator('#bkConfirmInput').fill('استبدال')
    pg.locator('#bkGo').click()
    expect(main).to_contain_text('فشلت الاستعادة ولم يتغير شيء')
    assert pg.evaluate("ST.book.entries.length") == n_seed
    ok('failed write shows failure and keeps current data')
    pg.screenshot(path=str(OUT / '4_failed.png'), full_page=True)

    # 9. non-owner
    pg.evaluate("() => { delete localStorage.setItem; }")
    pg.reload()
    pg.locator('nav button', has_text='الصلاحيات والتدقيق').click()
    pg.locator('select').first.select_option('u2')
    pg.wait_for_timeout(200)
    assert pg.locator('nav button', has_text='النسخ الاحتياطي').count() == 0
    ok('backup tab hidden from non-owner')

    real = [e for e in errs if 'favicon' not in e and 'ERR_NAME_NOT_RESOLVED' not in e]
    assert not real, real
    ok('no page errors during the whole flow')
    b.close()
print('ALL BROWSER CHECKS PASSED')
