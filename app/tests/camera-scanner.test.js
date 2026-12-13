// فحوصات عقد قارئ الكاميرا: الحماية من البيئات غير الآمنة وإدارة دورة حياة البث.
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const start = src.indexOf('function scanInto(sel) {');
const end = src.indexOf('\n/* ---------- المشتريات ---------- */', start);
assert.ok(start >= 0 && end > start, 'scanInto must exist');
const fn = src.slice(start, end);
[
  ['secure context guard', 'window.isSecureContext'],
  ['camera API guard', 'navigator.mediaDevices.getUserMedia'],
  ['BarcodeDetector guard', "'BarcodeDetector' in window"],
  ['supported format filtering', 'getSupportedFormats'],
  ['rear camera preference', "facingMode: { ideal: 'environment' }"],
  ['wait for video metadata', 'onloadedmetadata'],
  ['avoid duplicate start', 'if (started || closed) return'],
  ['stop every camera track', 'stream.getTracks().forEach(function (track) { track.stop(); })'],
  ['detach video stream', 'v.srcObject = null'],
  ['dispatch input event', "new Event('input', { bubbles: true })"],
  ['manual close control', "close.textContent = 'إغلاق الكاميرا'"]
].forEach(([name, needle]) => assert.ok(fn.includes(needle), name + ' missing'));
console.log('PASS camera scanner guards, readiness, result dispatch, and stream cleanup');
