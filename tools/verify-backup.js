#!/usr/bin/env node
// فحص للقراءة فقط لملف من جهاز المكتب قبل أي ترحيل. لا يكتب أي ملف ولا يلمس أي تخزين حقيقي.
// الاستخدام: node tools/verify-backup.js <ملف.json أو ملف.txt>
// .json = نسخة احتياطية من التطبيق (تُفحص بالقواعد نفسها). .txt = النص الخام المنسوخ من localStorage.
'use strict';
const fs = require('fs');
const path = require('path');
const { build } = require(path.join(__dirname, '..', 'app', 'tests', 'harness.js'));
const KEY = 'albait-erp-TEST-v1';

const file = process.argv[2];
if (!file) { console.error('الاستخدام: node tools/verify-backup.js <ملف>'); process.exit(2); }
const text = fs.readFileSync(file, 'utf8');
const h = build(); // بيئة معزولة: تخزين وهمي داخل الذاكرة فقط
const report = { file: path.basename(file), sha256: require('crypto').createHash('sha256').update(text).digest('hex') };
let ok = true;

try {
  if (/\.json$/i.test(file) && /"format"\s*:\s*"albait-erp-ui-backup"/.test(text)) {
    const res = h.run('bkInspect(' + JSON.stringify(text) + ')');
    report.kind = 'نسخة احتياطية من التطبيق';
    report.createdAt = res.meta && res.meta.createdAt;
    report.counts = res.summary && res.summary.counts;
    report.checksumOk = true; // bkInspect يرفض أي بصمة غير مطابقة ويرمي خطأ
    h.run('ST = normalize(bkParse(' + JSON.stringify(text) + '))'); // تحميل في البيئة المعزولة فقط
  } else {
    report.kind = 'نص خام من localStorage';
    h.store.set(KEY, text);
    h.run('ST = load()');
    if (h.run('DATA.blocked')) { ok = false; report.problem = 'لا يمكن قراءة النص: ' + h.run('DATA.reason'); }
    else {
      report.counts = {
        entries: h.run('ST.book.entries.length'), documents: h.run('ST.book.docs.length'),
        items: h.run('Object.keys(ST.items).length'), contracts: h.run('ST.contracts.length'),
        rates: h.run('ST.rates.length'), users: h.run('ST.users.length'),
      };
    }
  }
  if (!ok) throw new Error(report.problem || 'فشل');
  // الميزان يجب أن يكون متوازناً
  const bal = h.run('ERP.trialBalance(ST.book).balanced');
  report.trialBalanced = bal;
  if (!bal) ok = false;
} catch (e) {
  ok = false;
  report.problem = report.problem || (e.message || String(e));
}
report.result = ok ? 'سليم' : 'مرفوض';
console.log(JSON.stringify(report, null, 2));
process.exit(ok ? 0 : 1);
