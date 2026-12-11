@echo off
rem تشغيل محلي: يفتح الواجهة على http://localhost:8080
rem لماذا خادم محلي؟ الكاميرا لمسح الباركود تعمل بموثوقية أكبر من http://localhost منها من ملف file://.
cd /d "%~dp0\..\app"
echo افتح في المتصفح: http://localhost:8080/index.html
echo لإيقاف الخادم اغلق هذه النافذة
python -m http.server 8080 --bind 127.0.0.1
