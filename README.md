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
node server/tests/server.test.js
node server/tests/backup.test.js
```

## النشر على Netlify
1. ارفع المستودع إلى GitHub.
2. في Netlify: Add new site > Import an existing project > GitHub، واختر المستودع.
3. الإعدادات تُقرأ من `netlify.toml` تلقائياً: أمر البناء `sh scripts/build-dist.sh` ومجلد النشر `dist`. لا تحتاج تغيير شيء.
4. كل دفع إلى الفرع الرئيسي ينشر الموقع تلقائياً. اختبارات CI تعمل على GitHub قبل ذلك.

## تحديث الواجهة
1. عدّل `app/app.js` أو `app/app.html.tpl` أو `core/lib/erp-core.js`.
2. أعد البناء: `python3 app/build.py`.
3. شغّل الاختبارات، ثم ادفع الملفات، بما فيها `app/index.html` و`app/Albait erp v5 light ui.html`. إن نسيت البناء ستفشل CI.

## تخزين البيانات (مهم)
- نسخة Netlify تحفظ البيانات في **متصفح كل جهاز** (localStorage). لا تتشارك البيانات بين الأجهزة أو المستخدمين، ولا تُحفظ على خادم.
- للعمل الجماعي والنسخ الاحتياطي المركزي استخدم الخادم في `server/` على جهاز أو خادم خاص بك.
- زر «بيانات الاختبار» في الإعدادات يستبدل كل البيانات. لا تستخدمه في الإنتاج.
