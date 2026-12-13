// اختبار حماية فك ضغط ملفات Excel من هجوم zip bomb: ملف طبيعي يُقرأ، وملف يتوسع بأكثر من الحد يُرفض.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const zlib = require('zlib');
const assert = require('assert');

const src = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const m = src.match(/var XI_MAX_UNPACKED = [^\n]*\n(async function xiZipRead\([\s\S]*?\n\})/);
assert(m, 'xiZipRead و XI_MAX_UNPACKED غير موجودين في app.js');
const sandbox = { DecompressionStream, Uint8Array, Error, console };
vm.createContext(sandbox);
vm.runInContext(
  'function bkErr(msg){ const e = new Error(msg); e.code = "BK"; return e; }\n' +
  m[0] + '\nthis.xiZipRead = xiZipRead; this.XI_MAX = XI_MAX_UNPACKED;', sandbox);

function rawDeflate(buf) {
  return zlib.deflateRawSync(buf, { level: 9 });
}
function fakeZipEntry(compressed) {
  const hdr = Buffer.alloc(30);
  hdr.writeUInt32LE(0x04034b50, 0);
  const u8 = new Uint8Array(Buffer.concat([hdr, compressed]));
  return { u8, files: { 'x.xml': { lho: 0, flags: 0, method: 8, csize: compressed.length } } };
}

(async () => {
  let passed = 0;
  const plain = Buffer.from('<worksheet>' + 'a'.repeat(2000) + '</worksheet>');
  const small = fakeZipEntry(rawDeflate(plain));
  const out = await sandbox.xiZipRead(small.u8, small.files, 'x.xml');
  assert(out && out.length === plain.length, 'الملف الطبيعي يجب أن يُفك بطوله الصحيح');
  passed++;

  const bomb = fakeZipEntry(rawDeflate(Buffer.alloc(sandbox.XI_MAX + 1024 * 1024, 0)));
  await assert.rejects(sandbox.xiZipRead(bomb.u8, bomb.files, 'x.xml'), /أكبر من المسموح/);
  passed++;

  console.log('PASS xlsx zip-bomb guard: ' + passed + ' passed, 0 failed');
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
