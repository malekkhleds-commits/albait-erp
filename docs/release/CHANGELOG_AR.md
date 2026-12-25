# سجل التغييرات — الملفات المعدّلة والمضافة

المقارنة مع الحزمة المرفوعة `albait-erp-v5-deployment-ready.zip`.

## ملفات معدّلة
| الملف | السبب |
|---|---|
| `.github/workflows/pages.yml` | إزالة `push` على main، والنشر يدوي فقط (`workflow_dispatch`). |
| `app/app.js` | إضافة الثابت `XI_MAX_UNPACKED` (64 MB) وفحصه داخل `xiZipRead`. لم يُمسّ أي منطق محاسبي أو بيانات. |
| `app/index.html` | أُعيد توليده من المصدر (ناتج `app/build.py`). |
| `app/Albait erp v5 light ui.html` | أُعيد توليده من المصدر. |
| `dist/index.html` | أُعيد توليده بـ`scripts/build-dist.sh` (مجلد مولّد، مستبعد من git). |
| `e2e/purchase_import_e2e.py` | المسار الثابت للمتصفح → `CHROMIUM_PATH` اختياري. |
| `e2e/sales_invoice_redesign_e2e.py` | المسار الثابت للمتصفح → `CHROMIUM_PATH` اختياري. |
| `README.md` | توضيح نشر Pages اليدوي، وCHROMIUM_PATH، وروابط تقارير الإصدار. |

## ملفات مضافة
| الملف | الغرض |
|---|---|
| `app/tests/xlsx-zip-guard.test.js` | اختبار دائم لحماية فك ضغط Excel. يعمل تلقائياً في CI. |
| `docs/release/TEST_REPORT_AR.md` | تقرير الاختبارات (منفّذ / فاشل / غير منفّذ). |
| `docs/release/TEST_RUN_LOG.txt` | سجل تشغيل فعلي لكل ملفات الاختبار. |
| `docs/release/SECURITY_REPORT_AR.md` | التقرير الأمني. |
| `docs/release/PENDING_APPROVALS_AR.md` | ما يحتاج موافقتك قبل أي تعديل على البيانات أو النواة. |
| `docs/release/DEPLOY_CHECKLIST_AR.md` | قائمة النشر على GitHub وNetlify وCloudflare Pages. |
| `docs/release/CHANGELOG_AR.md` | هذا الملف. |

## ملفات لم تُمسّ
- `core/lib/erp-core.js` ونواة المحاسبة والمخزون: **لم تُعدَّل إطلاقاً**.
- `server/*`: لم يُعدَّل أي ملف (قاعدة البيانات، المصادقة، الصلاحيات، النسخ).
- `netlify.toml`، `wrangler.toml`، `deploy/cloudflare/*`، `.github/workflows/ci.yml`، `.github/workflows/cloudflare-pages.yml`: لم تُعدَّل.
- مفاتيح الصلاحيات، ومفتاح التخزين `albait-erp-TEST-v1`، وآلية الحسابات: لم تُعدَّل.

---

# الجولة الثالثة (تشغيل اليوم)

## ملفات معدّلة
| الملف | السبب |
|---|---|
| `app/app.js` | حماية `load()` و`save()`: لا استبدال بحالة فارغة، نسخة خام في مفتاح احتياطي، تحقق من الكتابة بقراءة الناتج، استرجاع عند الفشل، حظر الكتابة عند تلف البيانات. `toast` لا تعرض نجاحاً والحفظ معلّق. `bkBuild` ترفض إنشاء نسخة من بيانات محظورة. نسخة الأمان عند الاستعادة تكون النص الأصلي عند الحظر. `resetData` و`seedData` تحفظان نسخة قبل الاستبدال وتُلغيان عند فشلها. الأرباح والتكاليف للمالك فقط في `canSeeCost` والتقارير وميزان المراجعة والقيود وتقرير المخزون. |
| `server/app.js` | `canSeeCostOnServer` للمالك فقط (كانت تسمح بصلاحية reports). إضافة `stocktake_loss` إلى حسابات التكلفة المحجوبة. |
| `server/tests/server.test.js` | تحديث اختبار التكلفة ليعكس القرار المعتمد: صلاحية reports لا تكفي. سبب التعديل: الاختبار القديم كان يتوقع العكس. |
| `app/index.html`، `app/Albait erp v5 light ui.html`، `dist/index.html` | أُعيد توليدها من المصدر. |
| `docs/release/*` | تحديث التقارير وسجل الاختبارات. |

## ملفات مضافة
| الملف | الغرض |
|---|---|
| `app/tests/data-safety.test.js` | 15 اختباراً لفشل القراءة والتحليل والكتابة والتحقق والامتلاء، وعدم الاستبدال بحالة فارغة، والاستعادة الفعلية. |
| `app/tests/owner-cost-only.test.js` | 7 اختبارات لصلاحية المالك على التقارير وميزان المراجعة والقيود وتقرير المخزون. |
| `tools/verify-backup.js` | فحص للقراءة فقط لنسخة الجهاز قبل الترحيل. لا يكتب ملفات ولا يلمس التخزين. |
| `docs/release/OPERATION_TODAY_AR.md` | خطة التشغيل اليوم. |

## ملفات لم تُمسّ (مُتحقَّق بالمقارنة بايت لبايت)
- `core/lib/erp-core.js`: **متطابق تماماً** مع النسخة السابقة.
- بقية `server/*.js`: لم تتغير.
- `netlify.toml`، `wrangler.toml`، `deploy/*`، سير عمل CI: لم تتغير.
- مفتاح التخزين `albait-erp-TEST-v1`، ومفاتيح الصلاحيات، وآلية الحسابات والقيود: لم تتغير.

---

# الإصدار v5.6.14 (2026-12-25) — شاشة فاتورة البيع الجديدة كورقة إكسل

## الملفات المعدّلة
| الملف | السبب |
|---|---|
| `app/app.js` | منطقة الأصناف في فاتورة البيع الجديدة أصبحت جدول شبكي `table.sheet` (صفوف `<tr>` برأس أعمدة أزرق ثابت ورقم صف لكل سطر)؛ تحويل محددات المبيعات من `#lines` إلى `#saleLines` في `readLines`/`addLine`/`saleRecalc`/`saleDateChanged`/`bcAddToSale`/`saleCurr`/`saleInvoiceDate`/اختصارات POS وفحص render؛ ترقيم الصفوف تلقائياً؛ `pvClean` يزيل `.sheet-wrap` عند طباعة الصفحة؛ رفع الإصدار إلى 5.6.14. شاشة الشراء على `#lines` بلا تغيير. |
| `app/app.html.tpl` | CSS الورقة الإكسل: رأس أزرق ثابت، حدود شبكة كاملة حول كل خلية، تظليل متناوب، أرقام جدولية، أرقام صفوف، الوضع الداكن، وقواعد الهاتف (44px لمس، تمرير أفقي). |
| `app/index.html` و`app/Albait erp v5 light ui.html` | الناتج المبني v5.6.14. |
| `app/tests/sales-excel-export.test.js` | اختبار علامات v5.6.14: بنية الصفوف، الجدول، ترقيم الصفوف، مسارات القراءة، وإزالة الورقة عند الطباعة. |
| `android-app/app/src/main/AndroidManifest.xml` | versionCode 26، versionName 5.6.14. |

> ملاحظة: التحديث الكامل للملفات المبنية الكبيرة (الملف الواحد >1.4MB) يُنشر عبر Netlify/Cloudflare Pages أو من الجهاز المحلي وفق `docs/DEPLOYMENT_AR.md` — انظر `docs/release/RELEASE-NOTES-5.6.14-AR.md` للتفاصيل.
