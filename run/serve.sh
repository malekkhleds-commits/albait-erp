#!/usr/bin/env bash
# تشغيل الخادم. يتطلب Node 22 أو أحدث (بلا تثبيت حزم).
# أول مرة: ALBAIT_OWNER_PASSWORD='كلمة-مرور-قوية' node server/cli.js init
cd "$(dirname "$0")/.." || exit 1
node server/cli.js serve --port "${1:-8080}" --host 127.0.0.1
