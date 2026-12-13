# دليل النشر — البيت ERP V5

## ما الذي تنشره هذه الإعدادات؟

هذا المشروع يحتوي على واجهة ويب ثابتة. إعدادات GitHub Pages وNetlify وCloudflare Pages تنشر مجلد `dist/` فقط. لا تنشر مجلد `server/` ولا قاعدة SQLite ولا بيانات المستخدمين.

**تنبيه بيانات مهم:** الواجهة الثابتة الحالية تحفظ بياناتها في `localStorage` داخل المتصفح. لذلك لكل متصفح/جهاز بياناته المستقلة؛ النشر العام لا ينشئ قاعدة بيانات مشتركة ولا مزامنة بين المستخدمين. لا تضع بيانات عمل حقيقية حساسة على استضافة ثابتة على أساس أنها ستُحفظ مركزياً.

## تجهيز محلي قبل أي نشر

المتطلبات: Python 3.12+ وNode.js 22+.

```sh
python3 app/build.py
for f in app/tests/*.test.js; do node "$f" || exit 1; done
node core/tests/erp-core.test.js
node core/tests/warehouse.test.js
node core/tests/scenarios.test.js
node server/tests/server.test.js
node server/tests/backup.test.js
node server/tests/receipts-backup.test.js
sh scripts/build-dist.sh
```

مجلد النشر النهائي هو `dist/`. لا تعدّل `dist/index.html` يدوياً؛ عدّل المصدر ثم أعد البناء.

## GitHub

1. أنشئ مستودعاً جديداً على GitHub.
2. فك ضغط المشروع وارفع محتويات مجلد المشروع إلى جذر المستودع، بما فيها `.github/` و`wrangler.toml` و`netlify.toml`.
3. ادفع إلى الفرع `main`.
4. سير العمل `CI` يشغّل الاختبارات عند كل دفع وطلب دمج.
5. لنشر GitHub Pages: افتح Settings → Pages، واختر **GitHub Actions** كمصدر النشر. بعد ذلك ينشر سير العمل `Deploy GitHub Pages` تلقائياً عند الدفع إلى `main`.

## Netlify

1. من Netlify اختر Add new site → Import an existing project.
2. اربط حساب GitHub واختر المستودع.
3. استخدم الإعدادات التالية (تُقرأ تلقائياً من `netlify.toml`):
   - Build command: `sh scripts/build-dist.sh`
   - Publish directory: `dist`
4. ابدأ النشر. كل دفع جديد إلى `main` يؤدي إلى بناء ونشر جديد.

## Cloudflare Pages

### الربط عبر لوحة Cloudflare (الأسهل)

1. افتح Workers & Pages → Create → Pages → Connect to Git.
2. اختر مستودع GitHub.
3. Build command: `sh scripts/build-dist.sh`.
4. Build output directory: `dist`.
5. اترك Root directory فارغاً إذا كان المشروع في جذر المستودع.
6. انشر المشروع. ملفات `dist/_headers` و`dist/_redirects` تضبط ترويسات الحماية وسلوك المسار الافتراضي.

اسم المشروع الافتراضي في `wrangler.toml` وسير عمل النشر هو `albait-erp-v5`. إذا اخترت اسماً مختلفاً، حدّث `wrangler.toml` وأمر `--project-name` في `.github/workflows/cloudflare-pages.yml` ليطابقاه.

### النشر من GitHub Actions (اختياري)

أضف في GitHub → Settings → Secrets and variables → Actions:

- `CLOUDFLARE_API_TOKEN`: رمز API مخصص بصلاحية نشر Cloudflare Pages للمشروع.
- `CLOUDFLARE_ACCOUNT_ID`: معرّف الحساب.

بعدها شغّل سير العمل `Deploy Cloudflare Pages` يدوياً أو ادفع تغييرات للمسارات التي يراقبها. لا تضع الرمز داخل الملفات أو المستودع.

## الكاميرا وHTTPS

مسح الباركود بالكاميرا يحتاج متصفحاً يدعم `BarcodeDetector` وسياقاً آمناً HTTPS (أو localhost للتطوير). منصات الاستضافة توفر HTTPS افتراضياً للنطاقات المنشورة. يجب السماح بإذن الكاميرا من إعدادات المتصفح.

## الخادم وقاعدة البيانات

`server/` هو خادم Node.js مستقل يستخدم SQLite، وليس جزءاً من نشر الملفات الثابتة أعلاه. لا تنشره على Netlify أو Cloudflare Pages أو GitHub Pages كأنه وظيفة serverless، ولا ترفع ملفات `*.sqlite` أو مجلد `server/data/` إلى GitHub. لتشغيله متعدد المستخدمين يحتاج استضافة Node دائمة وقرصاً دائماً/تخزيناً مناسباً للنسخ الاحتياطية، مع إعداد HTTPS وأسرار قوية ونسخ احتياطي منتظم. لم يتم تحويله إلى Workers أو Functions في هذا التجهيز.

## قبل إطلاق الإنتاج

- اختبر تسجيل الدخول والبيع والشراء والباركود والطباعة على النطاق الفعلي.
- اختبر الاستيراد والتصدير والنسخ الاحتياطي.
- تأكد من أن طريقة تخزين البيانات تناسب استخدامك؛ التخزين المحلي لا يزامن الأجهزة.
- لا ترفع بيانات فعلية أو كلمات مرور أو قواعد بيانات إلى GitHub.
