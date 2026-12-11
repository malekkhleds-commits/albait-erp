#!/usr/bin/env node
'use strict';
// الأوامر: init (إنشاء قاعدة البيانات والمالك) و serve (تشغيل الخادم).
const path = require('path');
const crypto = require('crypto');
const db = require('./db.js');
const auth = require('./auth.js');
const rbac = require('./rbac.js');
const { createApp } = require('./app.js');

function arg(name, def) {
  const i = process.argv.indexOf('--' + name);
  return i > 0 ? process.argv[i + 1] : def;
}
const cmd = process.argv[2];
const file = path.resolve(arg('db', path.join(__dirname, 'data', 'albait.sqlite')));

if (cmd === 'init') {
  const D = db.open(file);
  db.migrate(D);
  if (D.prepare("SELECT 1 FROM users WHERE role = 'owner'").get()) {
    console.error('المالك موجود مسبقاً في هذه القاعدة. لم يُغيَّر شيء.');
    process.exit(1);
  }
  const pw = process.env.ALBAIT_OWNER_PASSWORD;
  if (!pw) { console.error('اضبط ALBAIT_OWNER_PASSWORD قبل init (لا تُكتب كلمة المرور في سطر الأوامر).'); process.exit(1); }
  const name = arg('owner-name', 'المالك');
  const p = auth.newPassword(pw, 600000);
  D.exec('BEGIN IMMEDIATE');
  D.prepare("INSERT OR REPLACE INTO meta (k, v) VALUES ('secret', ?)").run(crypto.randomBytes(32).toString('hex'));
  D.prepare("INSERT INTO users (id, name, role, pass_salt, pass_hash, iters) VALUES ('owner', ?, 'owner', ?, ?, ?)").run(name, p.salt, p.hash, p.iters);
  for (const role of Object.keys(rbac.DEFAULT_ROLES)) {
    for (const perm of rbac.DEFAULT_ROLES[role]) D.prepare('INSERT INTO role_perms (role, perm) VALUES (?,?)').run(role, perm);
  }
  D.exec('COMMIT');
  console.log('تمت التهيئة: ' + file);
  process.exit(0);
}

if (cmd === 'serve') {
  const D = db.open(file);
  db.migrate(D);
  const port = Number(arg('port', 8080));
  const host = arg('host', '127.0.0.1');
  const srv = createApp({ db: D, dbPath: file });
  srv.listen(port, host, () => console.log(`الخادم يعمل على http://${host}:${port}`));
}

if (!cmd || ['init', 'serve'].indexOf(cmd) < 0) {
  console.log('الاستخدام: node server/cli.js init|serve [--db PATH] [--port 8080]');
}
