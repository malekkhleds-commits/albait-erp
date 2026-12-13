// اختبارات حماية البيانات المحلية: فشل القراءة والتحليل والكتابة والتحقق والامتلاء، وعدم استبدال البيانات بحالة فارغة.
'use strict';
const assert = require('assert');
const { build } = require('./harness.js');
const KEY = 'albait-erp-TEST-v1';
let pass = 0; const fails = [];
function t(name, fn) { try { fn(); pass++; console.log('PASS', name); } catch (e) { fails.push(name); console.log('FAIL', name, '\n   ', e.message); } }
const recoveryKeys = (store) => [...store.keys()].filter((k) => k.indexOf(KEY + '.recovery-') === 0);

// بيانات صالحة مخزَّنة عبر التطبيق نفسه
function validStore() {
  const o = {}; const h = build(o); h.run('seedData()'); const raw = h.store.get(KEY);
  assert.ok(raw && raw.length > 100, 'seed did not store data');
  return { raw, o };
}

t('first run: no stored data loads an empty book and saving works', () => {
  const h = build(); h.run('ST = load()');
  assert.strictEqual(h.run('DATA.blocked'), false);
  assert.strictEqual(h.run('save()'), true);
  assert.ok(h.store.get(KEY), 'data not written');
});

t('valid stored data loads and a change round-trips through save', () => {
  const { raw } = validStore();
  const h = build(); h.store.set(KEY, raw); h.run('ST = load()');
  assert.strictEqual(h.run('DATA.blocked'), false);
  h.run("ST.items.Z = { code: 'Z', name: 'صنف جديد', barcode: '' }");
  assert.strictEqual(h.run('save()'), true);
  assert.ok(h.store.get(KEY).indexOf('صنف جديد') >= 0, 'change not persisted');
});

t('damaged JSON: never replaced by empty state; original kept byte-for-byte; a recovery copy exists', () => {
  const { raw } = validStore();
  const damaged = raw.slice(0, raw.length - 7);
  const h = build(); h.store.set(KEY, damaged); h.run('ST = load()');
  assert.strictEqual(h.run('DATA.blocked'), true);
  assert.strictEqual(h.run('DATA.reason'), 'corrupt');
  assert.strictEqual(h.store.get(KEY), damaged, 'original damaged value was modified');
  const rk = recoveryKeys(h.store);
  assert.strictEqual(rk.length, 1, 'recovery copy missing');
  assert.strictEqual(h.store.get(rk[0]), damaged, 'recovery copy differs from original');
});

t('blocked data: save refuses and never writes over the original', () => {
  const { raw } = validStore();
  const damaged = raw.slice(0, raw.length - 3);
  const h = build(); h.store.set(KEY, damaged); h.run('ST = load()');
  assert.strictEqual(h.run('save()'), false);
  assert.strictEqual(h.run('save()'), false);
  assert.strictEqual(h.store.get(KEY), damaged, 'blocked save overwrote the original');
});

t('blocked data: backups are refused (an empty state must never become a backup)', () => {
  const { raw } = validStore();
  const h = build(); h.store.set(KEY, raw.slice(0, 50)); h.run('ST = load()');
  assert.throws(() => h.run('bkBuild()'), /غير موثوقة/);
});

t('valid JSON that is not this system\'s data is treated as blocked, not as empty', () => {
  const h = build(); h.store.set(KEY, '{"x":1}'); h.run('ST = load()');
  assert.strictEqual(h.run('DATA.blocked'), true);
  assert.strictEqual(h.run('DATA.reason'), 'invalid');
  assert.strictEqual(h.store.get(KEY), '{"x":1}');
});

t('unreadable storage (read throws) blocks instead of showing a fresh book', () => {
  const h = build(); h.run("localStorage.getItem = function () { throw new Error('SecurityError'); }");
  h.run('ST = load()');
  assert.strictEqual(h.run('DATA.blocked'), true);
  assert.strictEqual(h.run('DATA.reason'), 'read');
});

t('write failure (quota) returns false, keeps the previous value, and marks unsaved changes', () => {
  const { raw } = validStore();
  const o = {}; const h = build(o); h.store.set(KEY, raw); h.run('ST = load()');
  o.failWrites = true;
  h.run("ST.items.Q = { code: 'Q', name: 'لن يُحفظ', barcode: '' }");
  assert.strictEqual(h.run('save()'), false);
  assert.strictEqual(h.store.get(KEY), raw, 'previous data was lost on a failed write');
  assert.strictEqual(h.run('DATA.dirty'), true);
  assert.ok(/quota/i.test(h.run('DATA.error')), 'quota failure not reported');
});

t('silent write loss is detected by read-back and rolled back (no false success)', () => {
  const { raw } = validStore();
  const h = build(); h.store.set(KEY, raw); h.run('ST = load()');
  h.run("var __real = localStorage.setItem; localStorage.setItem = function (k, v) { if (k === KEY) return; __real.call(localStorage, k, v); }");
  h.run("ST.items.L = { code: 'L', name: 'يضيع', barcode: '' }");
  assert.strictEqual(h.run('save()'), false, 'save reported success although the write was lost');
  assert.strictEqual(h.store.get(KEY), raw);
  assert.strictEqual(h.run('DATA.dirty'), true);
});

t('a later successful save clears the unsaved state', () => {
  const { raw } = validStore();
  const o = {}; const h = build(o); h.store.set(KEY, raw); h.run('ST = load()');
  o.failWrites = true; h.run('save()'); assert.strictEqual(h.run('DATA.dirty'), true);
  o.failWrites = false;
  assert.strictEqual(h.run('save()'), true);
  assert.strictEqual(h.run('DATA.dirty'), false);
});

t('reset refuses while data is blocked and leaves the damaged original untouched', () => {
  const { raw } = validStore();
  const damaged = raw.slice(0, raw.length - 4);
  const h = build(); h.store.set(KEY, damaged); h.run('ST = load()');
  h.run('resetData()');
  assert.strictEqual(h.store.get(KEY), damaged);
});

t('reset keeps a raw copy of the data first, then replaces it', () => {
  const { raw } = validStore();
  const h = build(); h.store.set(KEY, raw); h.run('ST = load()');
  h.run('resetData()');
  const keep = [...h.store.keys()].filter((k) => k.indexOf(KEY + '.before-replace-') === 0);
  assert.strictEqual(keep.length, 1, 'no pre-replace copy kept');
  assert.strictEqual(h.store.get(keep[0]), raw, 'pre-replace copy differs from original');
  assert.ok(h.store.get(KEY).indexOf('"test":true') >= 0);
});

t('reset is cancelled when the raw copy cannot be stored', () => {
  const { raw } = validStore();
  const o = {}; const h = build(o); h.store.set(KEY, raw); h.run('ST = load()');
  o.failWrites = true;
  h.run('resetData()');
  o.failWrites = false;
  assert.strictEqual(h.store.get(KEY), raw, 'data replaced although no copy could be kept');
});

t('a verified restore from file lifts the block, and the safety copy is the ORIGINAL damaged text', () => {
  const { raw } = validStore();
  const damaged = raw.slice(0, raw.length - 4);
  // نسخة احتياطية صالحة من بيانات مختلفة، تُنشأ بالتطبيق نفسه
  const src = build(); src.run('seedData()'); src.run('bkCreate()');
  const backupText = src.downloads[0].text;
  const h = build(); h.store.set(KEY, damaged); h.run('ST = load()');
  assert.strictEqual(h.run('DATA.blocked'), true);
  h.run('BK_PENDING = { name: "b.json", res: bkInspect(' + JSON.stringify(backupText) + '), confirm: "" }');
  h.els.confirm = { value: 'استبدال' };
  h.run('bkRestoreNow()');
  assert.strictEqual(h.run('DATA.blocked'), false, 'block not lifted after verified restore');
  assert.strictEqual(h.run('BK_LAST.ok'), true, 'restore did not succeed: ' + h.run('BK_LAST.lines.join("|")'));
  // نسخة الأمان يجب أن تكون النص التالف الأصلي، لا حالة فارغة
  const safety = h.downloads.find((d) => d.text === damaged);
  assert.ok(safety, 'safety download is not the original damaged text');
  assert.ok(h.store.get(KEY).indexOf('"test":true') >= 0, 'restored data not stored');
});

t('bkPersist reports the real save result (never true after a failed write)', () => {
  const { raw } = validStore();
  const o = {}; const h = build(o); h.store.set(KEY, raw); h.run('ST = load()');
  o.failWrites = true;
  assert.strictEqual(h.run('bkPersist()'), false);
});

console.log(`\n${pass} passed, ${fails.length} failed`);
if (fails.length) { console.log('FAILED: ' + fails.join(' | ')); process.exit(1); }
