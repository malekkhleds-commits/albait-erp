#!/bin/sh
# يجهّز مجلد النشر dist/ من الملف المبني المُراجَع في المستودع.
# لا يحتاج Python ولا حزماً خارجية، ويفشل إن كان الملف ناقصاً أو فارغاً.
set -eu
cd "$(dirname "$0")/.."
rm -rf dist
mkdir -p dist
cp app/index.html dist/index.html
test -s dist/index.html
grep -q "نظام البيت ERP" dist/index.html || { echo "index.html لا يبدو صحيحاً" >&2; exit 1; }
echo "dist ready: $(wc -c < dist/index.html) bytes"
