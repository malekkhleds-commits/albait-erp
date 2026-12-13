# قائمة النشر (لم يُنفَّذ أي نشر بعد — بانتظار موافقتك)

⚠️ لا تنشر قبل موافقتك على `PENDING_APPROVALS_AR.md`، خاصة البند 1 (حماية البيانات) والبند 2 (نموذج النشر).

## قبل أي نشر
1. شغّل `python3 app/build.py` ثم `sh scripts/build-dist.sh` وتأكد أن `dist/index.html` موجود.
2. شغّل الاختبارات كما في `README.md` (24 ملفاً يجب أن تنجح).
3. تأكد أن الملفات التالية **غير موجودة** في المستودع: `*.sqlite`، `*.db`، `backups/`، `server/data/`، `.env`، أي مفاتيح.

## GitHub
- ارفع المستودع. يشغّل `ci.yml` الاختبارات تلقائياً عند كل دفع.
- **Pages:** لا تفعّله الآن. عند الحاجة، من Settings ← Pages اختر GitHub Actions، ثم شغّل «Deploy GitHub Pages» يدوياً من تبويب Actions.
- **Secrets:** للنشر على Cloudflare فقط: `CLOUDFLARE_API_TOKEN` و`CLOUDFLARE_ACCOUNT_ID` في Settings ← Secrets and variables ← Actions. لا تضعهما في الكود.

## Netlify
- Build command: `sh scripts/build-dist.sh`
- Publish directory: `dist`
- الإعدادات الأمنية في `netlify.toml` (ترويسات عامة + no-cache للصفحة الرئيسية).
- **مهم:** في Site settings ← Build & deploy ← Continuous deployment، عطّل النشر التلقائي (Stop auto publishing) أو فعّل «Require approval» حتى لا يُنشر كل دفع تلقائياً.
- تحقق أن بيئة Netlify فيها `python3` في أول بناء (الأمر يحتاجه).

## Cloudflare Pages
- Project name: `albait-erp-v5` (يطابق `wrangler.toml`).
- Build command: `sh scripts/build-dist.sh`، Build output directory: `dist`.
- إن استخدمت الربط من لوحة Cloudflare: النشر تلقائي عند الدفع، فعطّله من إعدادات المشروع إن أردت التحكم اليدوي.
- إن استخدمت GitHub Actions: `cloudflare-pages.yml` **يدوي فقط** (workflow_dispatch).
- ملفات `_headers` و`_redirects` تُنسخ تلقائياً إلى `dist/` من `deploy/cloudflare/`.

## بعد النشر (عند موافقتك فقط)
- افتح الرابط وتحقق من: تحميل الصفحة، زر الكاميرا عبر HTTPS، بطاقة الإعدادات.
- تذكّر أن البيانات محلية في كل متصفح ولا تنتقل بين الأجهزة.
