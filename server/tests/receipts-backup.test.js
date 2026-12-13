'use strict';
// إيصالات العمليات تُحفظ مع النسخة الاحتياطية، والنسخ القديمة بلا هذا الجدول تبقى صالحة للاستعادة.
const assert = require('assert');
const crypto = require('crypto');
const db = require('../db.js');
const backup = require('../backup.js');

function freshDb() {
  const D = db.open(':memory:');
  db.migrate(D);
  D.prepare("INSERT INTO meta (k, v) VALUES ('secret', ?)").run(crypto.randomBytes(32).toString('hex'));
  return D;
}

let n = 0;
function check(name, fn) { fn(); n++; console.log('PASS ' + name); }

check('export includes the receipts table and parsing keeps its rows', () => {
  const D = freshDb();
  D.prepare('INSERT INTO op_receipts (client_op_id, uid, op, result, at) VALUES (?,?,?,?,?)')
    .run('abc-receipt-0001', 'owner', 'sale', '{"id":"SAL-0001"}', '2026-12-01T00:00:00Z');
  const out = backup.exportBackup(D, { now: Date.parse('2026-12-02T00:00:00Z') });
  assert.strictEqual(out.counts.op_receipts, 1);
  const parsed = backup.parseBackup(JSON.parse(JSON.stringify(out)));
  assert.strictEqual(parsed.tables.op_receipts[0].client_op_id, 'abc-receipt-0001');
});

check('an older backup without the receipts table is still accepted', () => {
  const D = freshDb();
  const out = backup.exportBackup(D, { now: Date.parse('2026-12-02T00:00:00Z') });
  // نسخة قديمة: تُزال مفاتيح الجدول الاختياري قبل البصمة، كما كانت تُكتب سابقاً
  delete out.tables.op_receipts;
  delete out.counts.op_receipts;
  out.checksum = crypto.createHash('sha256').update(JSON.stringify(out.tables)).digest('hex');
  assert.doesNotThrow(() => backup.parseBackup(JSON.parse(JSON.stringify(out))));
});

check('a backup with an unknown table is still refused', () => {
  const D = freshDb();
  const out = backup.exportBackup(D, { now: Date.parse('2026-12-02T00:00:00Z') });
  out.tables.secret_stuff = []; out.counts.secret_stuff = 0;
  out.checksum = crypto.createHash('sha256').update(JSON.stringify(out.tables)).digest('hex');
  assert.throws(() => backup.parseBackup(out), /جداول غير معروفة/);
});

console.log(`\n${n} receipts/backup checks passed`);
