# نظام البيت ERP (Albait ERP v5)

نظام محاسبة ومخزون وفواتير لمحل صغير، يعمل بالكامل في المتصفح.

## البنية
- `app/`: الواجهة. المصدر في `app.js` و`app.html.tpl`، والملف المنشور `index.html` يُبنى منهما عبر `python3 app/build.py`.
- `core/lib/erp-core.js`: نواة المحاسبة والمخزون. تُدمج في الواجهة عند البناء.
- `server/`: خادم اختياري (Node 22+) بقاعدة بيانات SQLite ومستخدمين وصلاحيات. **لا يُنشر على Netlify**.
- `e2e/`: اختبارات المتصفح (Playwright). تعمل محلياً فقط.
- `scripts/build-dist.sh`: يجهّز مجلد النشر `dist/` لـ Netlify.
- `.github/workflows/ci.yml`: يشغّل الاختبارات عند كل دفع، ويتحقق أن الملف المبني مطابق للمصدر.

## التشغيل المحلي
```
sh run/serve.sh      # الخادم الكامل (Node 22+)
sh run/run.sh        # الواجهة وحدها على http://localhost:8080/index.html
```

## الاختبارات
```
for f in app/tests/*.test.js; do node "$f"; done
node core/tests/erp-core.test.js
node core/tests/warehouse.test.js
node core/tests/scenarios.test.js
node server/tests/server.test.js
node server/tests/backup.test.js
node server/tests/receipts-backup.test.js
python3 e2e/purchase_import_e2e.py  # يتطلب Playwright وChromium. المسار اختياري عبر CHROMIUM_PATH
```

## النشر على GitHub وNetlify وCloudflare Pages
راجع الدليل العربي الكامل: `docs/DEPLOYMENT_AR.md`.

- GitHub: يتضمن المشروع CI. سير عمل نشر GitHub Pages **يدوي فقط** (workflow_dispatch) ولا يُنشر شيء تلقائياً عند الدفع.
- Netlify: الإعدادات موجودة في `netlify.toml`؛ أمر البناء `sh scripts/build-dist.sh` ومجلد النشر `dist`.
- Cloudflare Pages: أمر البناء `sh scripts/build-dist.sh` ومجلد النشر `dist`. ملفات `_headers` و`_redirects` تُنسخ تلقائياً إلى مجلد النشر. يمكن الربط من لوحة Cloudflare أو استخدام سير عمل GitHub Actions اليدوي بعد إضافة الأسرار المطلوبة.

**مهم:** هذه منصات لنشر الواجهة الثابتة فقط. لا تنشر قاعدة SQLite أو `server/` معها. تخزين الواجهة الحالية محلي في متصفح كل جهاز ولا يزامن البيانات بين المستخدمين. الخادم الاختياري يحتاج استضافة Node دائمة وقرصاً دائماً، ولم يتم تحويله إلى serverless ضمن هذا الإصدار.

## تحديث الواجهة
1. عدّل `app/app.js` أو `app/app.html.tpl` أو `core/lib/erp-core.js`.
2. أعد البناء: `python3 app/build.py`.
3. شغّل الاختبارات، ثم ادفع الملفات، بما فيها `app/index.html` و`app/Albait erp v5 light ui.html`. إن نسيت البناء ستفشل CI.

## تخزين البيانات (مهم)
- نسخة Netlify تحفظ البيانات في **متصفح كل جهاز** (localStorage). لا تتشارك البيانات بين الأجهزة أو المستخدمين، ولا تُحفظ على خادم.
- للعمل الجماعي والنسخ الاحتياطي المركزي استخدم الخادم في `server/` على جهاز أو خادم خاص بك.
- زر «بيانات الاختبار» في الإعدادات يستبدل كل البيانات. لا تستخدمه في الإنتاج.

## تقارير الإصدار
- `docs/release/TEST_REPORT_AR.md`: الاختبارات المنفّذة والفاشلة وغير المنفّذة.
- `docs/release/SECURITY_REPORT_AR.md`: التقرير الأمني.
- `docs/release/PENDING_APPROVALS_AR.md`: بنود تحتاج موافقتك قبل التنفيذ (منها خطر فقدان البيانات).
- `docs/release/DEPLOY_CHECKLIST_AR.md`: قائمة النشر.
- `docs/release/CHANGELOG_AR.md`: الملفات المعدّلة والمضافة.
- `docs/release/OPERATION_TODAY_AR.md`: التشغيل اليوم على جهاز المكتب والخطوات الآمنة.
- `tools/verify-backup.js`: فحص للقراءة فقط لنسخة أو نص خام من جهاز المكتب قبل أي ترحيل.
