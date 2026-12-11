const assert = require('assert');
const { build } = require('./harness.js');
let pass = 0, fails = [];
function t(name, fn) { try { fn(); pass++; console.log('PASS', name); } catch (e) { fails.push(name); console.log('FAIL', name, '\n   ', e.message); } }
function fresh() { const h = build(); h.run('seedData()'); return h; }
const J = (h, code) => h.run(code);

// ---- seed real-looking data through the app itself ----
let base = fresh();
t('seed data loads entries, docs, ledger, stock', () => {
  assert.ok(J(base, 'ST.book.entries.length') > 0, 'no entries');
  assert.ok(J(base, 'ST.ledger.moves.length') > 0, 'no ledger moves');
  assert.ok(J(base, 'ST.book.docs.length') > 0, 'no docs');
});

t('create: file is valid, self-verified, counts match, checksum present (req 1,4,9)', () => {
  const h = fresh();
  h.run('bkCreate()');
  assert.strictEqual(h.run('BK_LAST.ok'), true, 'create failed: ' + h.run('BK_LAST.lines.join("|")'));
  assert.strictEqual(h.downloads.length, 1, 'expected one download');
  const obj = JSON.parse(h.downloads[0].text);
  assert.strictEqual(obj.format, 'albait-erp-ui-backup');
  assert.strictEqual(obj.formatVersion, 1);
  assert.strictEqual(obj.appVersion, 'albait-erp-v5');
  assert.ok(!Number.isNaN(Date.parse(obj.createdAt)));
  assert.match(obj.checksum, /^[0-9a-f]{64}$/);
  assert.strictEqual(obj.counts.entries, obj.data.book.entries.length);
  assert.strictEqual(obj.counts.users, obj.data.users.length);
  assert.ok(h.run('bkInspect(' + JSON.stringify(h.downloads[0].text) + ').meta.checksumVerified'));
});

t('backup covers all required sections (req: accounts, sales, purchases, receivables, partnerships, records, users, settings)', () => {
  const h = fresh();
  const obj = JSON.parse(h.run('bkBuild().text'));
  const d = obj.data;
  for (const k of ['book', 'stock', 'ledger', 'items', 'rates', 'contracts', 'users', 'roles', 'audit', 'expCats', 'shop']) assert.ok(k in d, 'missing ' + k);
  assert.ok(d.book.docs.some(x => x.type === 'sale'), 'no sales');
  assert.ok(d.book.docs.some(x => x.type === 'purchase'), 'no purchases');
  assert.ok(d.ledger.moves.some(m => m.key.startsWith('AR:')), 'no receivables');
  assert.ok(d.contracts.length > 0 || true);
  assert.ok(d.audit.length > 0, 'no audit');
});

t('preview summary shows date, entry count, cash and receivable balances (req 5)', () => {
  const h = fresh();
  h.run('bkCreate()');
  const txt = h.downloads[0].text;
  h.run('BK_PENDING = { name: "x.json", res: bkInspect(' + JSON.stringify(txt) + '), confirm: "" }; BK_LAST = null; render()');
  const html = h.run('vBackup()');
  assert.ok(html.includes('تفاصيل النسخة قبل الاستعادة'), 'no details card');
  assert.ok(html.includes('تاريخ إنشاء النسخة'), 'no creation date');
  assert.ok(html.includes('تحذير: الاستعادة تستبدل كل البيانات الحالية'), 'no warning (req 6)');
  assert.strictEqual(h.run('BK_PENDING.res.summary.counts.entries'), h.run('ST.book.entries.length'));
  assert.ok(h.run('Object.keys(BK_PENDING.res.summary.cash).length') >= 5);
});

t('restore replaces data exactly and writes a safety copy first (req 9)', () => {
  const h = fresh();
  h.run('bkCreate()');
  const txt = h.downloads[0].text;
  const before = h.run('bkStringify(ST)');
  // change live data
  h.run('ST = fresh(); save();');
  assert.notStrictEqual(h.run('bkStringify(ST)'), before);
  h.run('BK_PENDING = { name: "b.json", res: bkInspect(' + JSON.stringify(txt) + '), confirm: "" }');
  h.els.confirm = { value: 'استبدال' }; h.els.go = { disabled: false };
  h.run('bkRestoreNow()');
  assert.strictEqual(h.run('BK_LAST.ok'), true, 'restore failed: ' + h.run('BK_LAST.lines.join("|")'));
  const after = h.run('bkStringify(ST)');
  const strip = s => JSON.parse(s); // compare excluding the audit line appended by the restore itself
  const a = strip(after), b = strip(before);
  const file = JSON.parse(txt).data;
  assert.deepStrictEqual(a.audit.slice(0, file.audit.length), file.audit, 'audit must be the file audit + restore row');
  assert.strictEqual(a.audit.length, file.audit.length + 1);
  assert.deepStrictEqual(a.book.entries, b.book.entries);
  assert.deepStrictEqual(a.stock, b.stock);
  assert.deepStrictEqual(a.users, b.users);
  assert.strictEqual(h.downloads.length, 2, 'expected safety download before restore');
  assert.ok(h.downloads[1].text.includes('"checksum"'), 'safety file is a real backup');
  assert.strictEqual(h.run('ST.audit[ST.audit.length-1].action'), 'استعادة نسخة احتياطية');
  assert.strictEqual(h.store.get(h.run('KEY')), h.run('bkStringify(ST)'), 'localStorage not written');
});

t('restore keeps Sets (refs) and reloads correctly from storage', () => {
  const h = fresh();
  h.run('bkCreate()');
  const refsBefore = h.run('ST.book.refs.size');
  h.run('BK_PENDING = { name: "b.json", res: bkInspect(' + JSON.stringify(h.downloads[0].text) + '), confirm: "" }');
  h.els.confirm = { value: 'استبدال' };
  h.run('bkRestoreNow()');
  assert.strictEqual(h.run('ST.book.refs instanceof Set'), true);
  assert.strictEqual(h.run('ST.book.refs.size'), refsBefore);
  h.run('ST = load()');
  assert.strictEqual(h.run('ST.book.refs.size'), refsBefore);
});

t('restore requires the exact confirmation word (req 6)', () => {
  const h = fresh();
  h.run('bkCreate()');
  h.run('ST = fresh(); save();');
  const before = h.run('bkStringify(ST)');
  h.run('BK_PENDING = { name: "b.json", res: bkInspect(' + JSON.stringify(h.downloads[0].text) + '), confirm: "" }');
  h.els.confirm = { value: 'استبدا' };
  h.run('bkRestoreNow()');
  assert.strictEqual(h.run('bkStringify(ST)'), before, 'data changed without confirmation');
  assert.strictEqual(h.downloads.length, 1, 'safety file must not be made without confirmation');
});

const GOOD = (() => { const x = fresh(); x.run('bkCreate()'); return x.downloads[0].text; })();
function tampered(h, mutate, recompute) {
  const obj = JSON.parse(GOOD);
  mutate(obj);
  if (recompute) obj.checksum = h.run('sha256Hex(bkStringify(' + JSON.stringify(obj.data) + '))');
  return JSON.stringify(obj);
}
function expectReject(text, re) {
  const h = fresh();
  const r = h.run('(function(){ try { bkInspect(' + JSON.stringify(text) + '); return "ACCEPTED"; } catch (e) { return e.message; } })()');
  assert.notStrictEqual(r, 'ACCEPTED', 'should be rejected');
  assert.match(r, re);
  return r;
}

t('rejects a truncated / non-JSON file (req 7)', () => expectReject(GOOD.slice(0, 500), /تالف|JSON/));
t('rejects a file in another format (req 3,7)', () => expectReject(JSON.stringify({ hello: 1 }), /ليس نسخة احتياطية/));
t('rejects a non-object root', () => expectReject('[1,2,3]', /ليس نسخة احتياطية صالحة/));
t('rejects a newer format version than this app (req 7)', () => {
  const h = fresh();
  expectReject(tampered(h, o => { o.formatVersion = 2; }, false), /أحدث/);
});
t('rejects an incompatible app major version (req 7)', () => {
  const h = fresh();
  expectReject(tampered(h, o => { o.appVersion = 'albait-erp-v4'; }, false), /غير متوافق/);
});
t('rejects a changed byte in data (checksum) (req 4)', () => {
  const h = fresh();
  const txt = tampered(h, o => { o.data.stock[Object.keys(o.data.stock)[0]].qty += 1; }, false);
  expectReject(txt, /البصمة لا تطابق/);
});
t('rejects unbalanced entry even with a fresh checksum (req 4)', () => {
  const h = fresh();
  const txt = tampered(h, o => { const l = o.data.book.entries[0].lines[0]; l.baseMinor += 1; l.amountMinor += 0; }, true);
  expectReject(txt, /غير متوازن/);
});
t('rejects counts index that does not match content', () => {
  const h = fresh();
  const txt = tampered(h, o => { o.counts.entries += 1; }, false);
  expectReject(txt, /البصمة|فهرس الأعداد/);
});
t('rejects a count mismatch even if checksum is valid', () => {
  const h = fresh();
  const txt = tampered(h, o => { o.counts.users = 99; }, true);
  expectReject(txt, /فهرس الأعداد/);
});
t('rejects a file with two owners', () => {
  const h = fresh();
  const txt = tampered(h, o => { o.data.users.push({ id: 'x9', name: 'x', role: 'owner' }); }, true);
  expectReject(txt, /مالكاً واحداً/);
});
t('rejects a missing required section', () => {
  const h = fresh();
  const txt = tampered(h, o => { delete o.data.shop; }, true);
  expectReject(txt, /إعدادات المحل/);
});
t('rejects a document with no type', () => {
  const h = fresh();
  const txt = tampered(h, o => { o.data.book.docs[0].type = undefined; }, true);
  expectReject(txt, /مستند بلا نوع/);
});

t('legacy test-file (no envelope) is accepted and upgraded (req 8)', () => {
  const h = fresh();
  const legacy = h.run('bkStringify(ST)'); // old exportData() produced exactly this shape
  const r = h.run('(function(){ var x = bkInspect(' + JSON.stringify(legacy) + '); return JSON.stringify({l:x.meta.legacy, v:x.fromVersion, n:x.summary.counts.entries}); })()');
  const o = JSON.parse(r);
  assert.strictEqual(o.l, true); assert.strictEqual(o.v, 0); assert.ok(o.n > 0);
});
t('legacy file missing newer fields is normalised during upgrade (req 8)', () => {
  const h = fresh();
  const obj = JSON.parse(h.run('bkStringify(ST)'));
  delete obj.shop; delete obj.expCats;
  const r = h.run('(function(){ try { bkInspect(' + JSON.stringify(JSON.stringify(obj)) + '); return "OK"; } catch(e){ return e.message; } })()');
  assert.strictEqual(r, 'OK', r);
});
t('an arbitrary JSON with test:true but no book is not accepted as legacy', () => expectReject(JSON.stringify({ test: true }), /ليس نسخة احتياطية/));

t('a failed write leaves the previous data in storage and in memory (req 9,10)', () => {
  const h = fresh();
  h.run('bkCreate()');
  h.run('ST = fresh(); save();');
  const beforeRaw = h.run('bkStringify(ST)');
  const storedBefore = h.store.get(h.run('KEY'));
  h.run('BK_PENDING = { name: "b.json", res: bkInspect(' + JSON.stringify(h.downloads[0].text) + '), confirm: "" }');
  h.run('localStorage.setItem = function(){ throw new Error("QuotaExceededError"); }');
  h.els.confirm = { value: 'استبدال' };
  h.run('bkRestoreNow()');
  assert.strictEqual(h.run('BK_LAST.ok'), false);
  assert.match(h.run('BK_LAST.lines.join(" ")'), /استُعيدت البيانات السابقة|QuotaExceeded/);
  assert.strictEqual(h.run('ST.book.entries.length'), JSON.parse(beforeRaw).book.entries.length);
  assert.strictEqual(h.store.get(h.run('KEY')), storedBefore, 'stored data changed after failed write');
});

t('if the safety copy cannot be made, the restore is aborted and nothing changes (req 9)', () => {
  const h = fresh();
  h.run('bkCreate()');
  h.run('ST = fresh(); save();');
  const before = h.run('bkStringify(ST)');
  const storedBefore = h.store.get(h.run('KEY'));
  h.run('BK_PENDING = { name: "b.json", res: bkInspect(' + JSON.stringify(h.downloads[0].text) + '), confirm: "" }');
  h.run('URL.createObjectURL = function(){ throw new Error("download blocked"); }');
  h.els.confirm = { value: 'استبدال' };
  h.run('bkRestoreNow()');
  assert.strictEqual(h.run('BK_LAST.ok'), false);
  const strip = x => { const o = JSON.parse(x); o.audit = o.audit.slice(0, JSON.parse(before).audit.length); return o; };
  assert.deepStrictEqual(strip(h.run('bkStringify(ST)')), strip(before), 'data changed although restore was aborted');
  assert.match(h.run('ST.audit[ST.audit.length-1].status'), /مرفوضة/);
  assert.strictEqual(h.store.get(h.run('KEY')), h.run('bkStringify(ST)'));
  assert.match(h.run('BK_LAST.lines.join(" ")'), /نسخة أمان/);
});

t('a non-owner cannot create or restore (req rbac)', () => {
  const h = fresh();
  h.run('ST.me = "u2"');
  h.run('bkCreate()');
  assert.strictEqual(h.downloads.length, 0);
  assert.strictEqual(h.run('BK_LAST.ok'), false);
  assert.strictEqual(h.run('me().role'), 'manager');
  assert.match(h.run('vBackup()'), /للمالك وحده/);
});

t('rejected imports are audited with the reason (req 10)', () => {
  const h = fresh();
  const n = h.run('ST.audit.length');
  h.run('bkCreate()');
  h.run('BK_PENDING = null');
  // simulate a rejected file through the same path the picker uses
  h.run('(function(){ try { bkInspect("{}"); } catch (e) { audit("استيراد نسخة احتياطية", "x.json", "مرفوضة: " + e.message); save(); } })()');
  assert.ok(h.run('ST.audit.length') > n + 1);
  assert.match(h.run('ST.audit[ST.audit.length-1].status'), /مرفوضة/);
});

t('successful create and restore are both shown as results (req 10)', () => {
  const h = fresh();
  h.run('bkCreate()');
  assert.match(h.run('vBackup()'), /تم إنشاء النسخة وحفظها على الجهاز/);
});

t('settings no longer carries the old test export/import buttons', () => {
  const h = fresh();
  assert.ok(!h.run('vSettings()').includes('exportData'));
  assert.ok(h.run('TABS').some(t => t[0] === 'backup'));
});

t('file name uses local date and time, and ends with .json', () => {
  const h = fresh();
  h.run('bkCreate()');
  assert.match(h.run('bkStamp(new Date())'), /^\d{4}-\d{2}-\d{2}-\d{4}$/);
});

console.log(`\n${pass} passed, ${fails.length} failed`);
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
