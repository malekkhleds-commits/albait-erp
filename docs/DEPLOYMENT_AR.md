# دليل النشر — البيت ERP V5

## ما الذي تنشره هذه الإعدادات؟

هذا المشروع يحتوي على واجهة ويب ثابتة. إعدادات GitHub Pages وNetlify وCloudflare Pages تنشر ملف `app/index.html` الجاهز (ملف واحد يحتوي كل شيء). لا تنشر مجلد `server/` ولا قاعدة SQLite ولا بيانات المستخدمين.

**تنبيه بيانات مهم:** الواجهة الثابتة الحالية تحفظ بياناتها في `localStorage` داخل المتصفح. لذلك لكل متصفح/جهاز بياناته المستقلة؛ النشر العام لا ينشئ قاعدة بيانات مشتركة ولا مزامنة بين المستخدمين. لا تضع بيانات عمل حقيقية حساسة على استضافة ثابتة على أساس أنها ستُحفظ مركزياً.

## GitHub Pages (الأسهل — إعداد مرة واحدة فقط)

جذر المستودع جاهز للنشر مباشرة: صفحة `index.html` تحوّل تلقائياً إلى `app/index.html`، وملف `.nojekyll` يخّطي معالجة Jekyll.

1. افتح المستودع على GitHub ثم **Settings → Pages**.
2. في **Build and deployment → Source** اختر **Deploy from a branch**.
3. اختر الفرع `main` والمجلد **/(root)** ثم اضغط **Save**.
4. خلال دقيقة يعمل الموقع على: `https://malekkhleds-commits.github.io/albait-erp/`
5. كل دفعة جديدة إلى `main` تُحدّث الموقع تلقائياً — لا حاجة لأي خطوة إضافية.

بديل متقدم: نشر عبر سير العمل `Deploy GitHub Pages` (تبويب Actions → Run workflow). هذا المسار يتطلب اختيار **Source: GitHub Actions** في صفحة Pages قبل أول تشغيل، وهو اختياري لأن مسار الفرع أعلاه كافٍ.

## Netlify

### الطريقة المضمونة بدون ربط GitHub (Netlify Drop) — أقل من دقيقة

1. حمّل ملف `albait-erp-site.zip` (يحتوي `index.html` الجاهز فقط).
2. افتح `https://app.netlify.com/drop` وسجّل دخولاً مجاناً.
3. اسحب الملف وأفلته في منطقة الإفلات → الموقع يعمل فوراً على رابط مثل `https://RANDOM-NAME.netlify.app`.
4. لتغيير الاسم: Site configuration → Change site name.

### الربط مع GitHub (نشر تلقائي عند كل دفعة)

1. Add new site → Import an existing project → **Deploy with GitHub**.
2. عند طلب صلاحيات GitHub: اختر **All repositories** أو أضف `albait-erp` إلى Selected repositories ثم Save — أغلب حالات الفشل سببها عدم إتمام هذه الخطوة.
3. ارجع إلى Netlify واختر المستودع `malekkhleds-commits/albait-erp` ثم اضغط **Deploy** مباشرة.
4. لا تغيّر أي إعداد بناء: تُقرأ تلقائياً من `netlify.toml` (أمر نسخ بسيط يضع `app/index.html` الجاهز في `dist`، ومجلد النشر `dist`).
5. إن فشل بناء: افتح تبويب Deploys وافتح آخر نشر لقراءة السجل؛ وتأكد أن Build command ومجلد النشر يطابقان `netlify.toml`.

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
