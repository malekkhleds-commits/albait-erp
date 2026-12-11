#!/usr/bin/env bash
# تشغيل محلي: يفتح الواجهة على http://localhost:8080
# لماذا خادم محلي وليس فتح الملف مباشرة؟ الكاميرا لمسح الباركود تعمل بموثوقية أكبر من http://localhost
# (مصدر آمن في المتصفح) منها من ملف file://.
cd "$(dirname "$0")/../app" || exit 1
PORT="${1:-8080}"
echo "افتح في المتصفح: http://localhost:${PORT}/index.html"
echo "لإيقاف الخادم اضغط Ctrl+C"
python3 -m http.server "$PORT" --bind 127.0.0.1
