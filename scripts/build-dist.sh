#!/bin/sh
# Build the frontend from source, then prepare the static artifact for all hosts.
set -eu
cd "$(dirname "$0")/.."
command -v python3 >/dev/null 2>&1 || { echo "python3 is required to build the frontend" >&2; exit 1; }
python3 app/build.py
rm -rf dist
mkdir -p dist
cp app/index.html dist/index.html
cp deploy/cloudflare/_headers dist/_headers
cp deploy/cloudflare/_redirects dist/_redirects
test -s dist/index.html
grep -q "نظام البيت ERP" dist/index.html || { echo "index.html لا يبدو صحيحاً" >&2; exit 1; }
echo "dist ready: $(wc -c < dist/index.html) bytes"
