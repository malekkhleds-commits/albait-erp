'use strict';
// النسخ الاحتياطي والاستعادة.
// النسخة ملف JSON يحوي كل جداول البيانات ومعه بصمة SHA-256. لا تحوي الجلسات ولا مفتاح التوقيع.
// الاستعادة لا تكتب فوق القاعدة الحالية: تُبنى قاعدة جديدة كاملة في ملف مؤقت، تُفحص بنفس قواعد
// الحماية المحاسبية، ثم تُستبدل. القاعدة القديمة تبقى كما هي بجانبها ولا تُحذف.
const fs = require('fs');
const crypto = require('crypto');
const dbFile = require('./db.js');
const ERP = require('../core/lib/erp-core.js');
const { loadState } = require('./store.js');

const FORMAT = 'albait-erp-backup';
const FORMAT_VERSION = 1;
const APP_VERSION = 'albait-erp-v5';

// ترتيب مهم: الجداول المرجعية قبل التي تشير إليها. الأعمدة قائمة بيضاء: أي حقل آخر يُرفض.
const TABLES = [
  ['meta', ['k', 'v']],
  ['users', ['id', 'name', 'role', 'pass_salt', 'pass_hash', 'iters', 'active', 'failed', 'locked_until']],
  ['role_perms', ['role', 'perm']],
  ['items', ['code', 'name', 'barcode']],
  ['rates', ['currency', 'date', 'rate', 'source']],
  ['refs', ['ref']],
  ['journal_entries', ['id', 'date', 'ref', 'memo', 'by_user', 'reversal_of']],
  ['journal_lines', ['entry_id', 'idx', 'account', 'side', 'currency', 'amount_minor', 'base_minor', 'rate', 'rate_date', 'rate_source']],
  ['documents', ['type', 'id', 'data']],
  ['ledger_moves', ['seq', 'ledger_key', 'party', 'currency', 'amount', 'base', 'date', 'ref']],
  ['stock', ['item', 'qty', 'value']],
  ['contracts', ['id', 'data']],
  ['exp_cats', ['name']],
  ['closures', ['id', 'through_date', 'from_date', 'by_user']],
  ['audit_log', ['seq', 'at', 'uid', 'user_name', 'action', 'ref', 'status', 'detail']],
];

// جداول اختيارية: تُصدَّر إن وُجدت، والنسخ القديمة التي لا تحويها تُستعاد بقائمة فارغة.
// إيصالات العمليات تمنع تكرار العملية بعد الاستعادة، لذا تُحفظ مع النسخة.
const OPTIONAL_TABLES = [
  ['op_receipts', ['client_op_id', 'uid', 'op', 'result', 'at']],
];
const ALL_TABLES = TABLES.concat(OPTIONAL_TABLES);
const OPTIONAL_NAMES = OPTIONAL_TABLES.map((t) => t[0]);

function httpErr(status, msg) { const e = new Error(msg); e.status = status; return e; }
function bad(msg) { return httpErr(422, msg); }
function stamp(ms) { return new Date(ms).toISOString().replace(/[:.]/g, '-'); }
function checksumOf(tables) { return crypto.createHash('sha256').update(JSON.stringify(tables)).digest('hex'); }

/** يقرأ كل الجداول من القاعدة الحالية ويعيد كائن النسخة. */
function exportBackup(D, { now }) {
  const tables = {};
  const counts = {};
  for (const [t, cols] of ALL_TABLES) {
    const sql = t === 'meta'
      ? "SELECT k, v FROM meta WHERE k <> 'secret' ORDER BY rowid"
      : `SELECT ${cols.join(', ')} FROM ${t} ORDER BY rowid`;
    const rows = D.prepare(sql).all().map((r) => Object.assign({}, r));
    tables[t] = rows;
    counts[t] = rows.length;
  }
  return {
    format: FORMAT,
    formatVersion: FORMAT_VERSION,
    appVersion: APP_VERSION,
    createdAt: new Date(now).toISOString(),
    counts,
    checksum: checksumOf(tables),
    tables,
  };
}

/** يتحقق من شكل الملف وبصمته قبل أي بناء. */
function parseBackup(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw bad('الملف ليس نسخة احتياطية صالحة');
  if (obj.format !== FORMAT) throw bad('الملف ليس نسخة احتياطية لنظام البيت الراقي');
  if (!Number.isInteger(obj.formatVersion) || obj.formatVersion !== FORMAT_VERSION) {
    throw bad('إصدار النسخة (' + obj.formatVersion + ') غير مدعوم في هذا الإصدار من النظام');
  }
  if (typeof obj.appVersion !== 'string' || !obj.appVersion.trim()) throw bad('رقم إصدار التطبيق غير موجود في النسخة');
  if (typeof obj.createdAt !== 'string' || !Number.isFinite(Date.parse(obj.createdAt))) throw bad('تاريخ إنشاء النسخة غير صالح');
  if (!obj.tables || typeof obj.tables !== 'object' || Array.isArray(obj.tables) ||
      !obj.counts || typeof obj.counts !== 'object' || Array.isArray(obj.counts)) {
    throw bad('النسخة لا تحوي جداول أو فهرساً صالحاً');
  }
  const known = TABLES.map((t) => t[0]);
  const allowed = known.concat(OPTIONAL_NAMES);
  const extra = Object.keys(obj.tables).filter((k) => allowed.indexOf(k) < 0);
  const missing = known.filter((k) => !Object.prototype.hasOwnProperty.call(obj.tables, k));
  const extraCounts = Object.keys(obj.counts).filter((k) => allowed.indexOf(k) < 0);
  const missingCounts = known.filter((k) => !Object.prototype.hasOwnProperty.call(obj.counts, k));
  if (extra.length) throw bad('النسخة تحوي جداول غير معروفة: ' + extra.join(', '));
  if (missing.length) throw bad('جداول ناقصة في النسخة: ' + missing.join(', '));
  if (extraCounts.length || missingCounts.length) throw bad('فهرس أعداد الجداول غير مكتمل أو يحتوي حقولاً غير معروفة');
  for (const [t, cols] of ALL_TABLES) {
    if (OPTIONAL_NAMES.indexOf(t) >= 0 && !Object.prototype.hasOwnProperty.call(obj.tables, t)) continue;
    if (!Array.isArray(obj.tables[t])) throw bad('جدول غير صالح في النسخة: ' + t);
    if (obj.counts[t] !== obj.tables[t].length) throw bad('عدد سجلات الجدول لا يطابق الفهرس: ' + t);
    for (const row of obj.tables[t]) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) throw bad('سجل غير صالح في ' + t);
      const missingCols = cols.filter((c) => !Object.prototype.hasOwnProperty.call(row, c));
      const extraCols = Object.keys(row).filter((c) => cols.indexOf(c) < 0);
      if (missingCols.length) throw bad('حقول ناقصة في ' + t + ': ' + missingCols.join(', '));
      if (extraCols.length) throw bad('حقول غير معروفة في ' + t + ': ' + extraCols.join(', '));
    }
  }
  if (obj.checksum !== checksumOf(obj.tables)) throw bad('الملف تالف: البصمة لا تطابق المحتوى');
  return obj;
}

function insertAll(D, parsed) {
  for (const [t, cols] of ALL_TABLES) {
    const ins = D.prepare(`INSERT INTO ${t} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`);
    for (const row of (parsed.tables[t] || [])) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) throw bad('سجل غير صالح في ' + t);
      const extra = Object.keys(row).filter((k) => cols.indexOf(k) < 0);
      if (extra.length) throw bad('حقول غير معروفة في ' + t + ': ' + extra.join(', '));
      if (t === 'meta' && row.k === 'secret') throw bad('النسخة لا يُفترض أن تحوي مفتاح التوقيع');
      ins.run(...cols.map((c) => {
        const v = row[c];
        if (v === undefined) return null;
        if (v !== null && typeof v !== 'string' && typeof v !== 'number') throw bad('قيمة غير صالحة في ' + t + '.' + c);
        return v;
      }));
    }
  }
  // مفتاح توقيع جديد: الجلسات القديمة تبطل تلقائياً بعد أي استعادة
  D.prepare("INSERT INTO meta (k, v) VALUES ('secret', ?)").run(crypto.randomBytes(32).toString('hex'));
}

/** فحوص السلامة المحاسبية على القاعدة المبنية. أي خلل يرمي خطأ فتُلغى العملية كلها. */
function checkDatabase(D, parsed) {
  const ic = Object.values(D.prepare('PRAGMA integrity_check').get())[0];
  if (ic !== 'ok') throw bad('قاعدة النسخة تالفة: ' + ic);
  const fk = D.prepare('PRAGMA foreign_key_check').all();
  if (fk.length) throw bad('النسخة تحتوي روابط مرجعية مكسورة بين الجداول');
  const S = loadState(D); // يرمي إن كانت الروابط بين الجداول مكسورة
  let totalDr = 0;
  let totalCr = 0;
  for (const e of S.book.entries) {
    let dr = 0;
    let cr = 0;
    for (const l of e.lines) { if (l.side === 'dr') dr += l.baseMinor; else cr += l.baseMinor; }
    if (dr !== cr) throw bad('قيد غير متوازن في النسخة: ' + e.id);
    totalDr += dr;
    totalCr += cr;
  }
  const tb = ERP.trialBalance(S.book);
  if (!tb.balanced) throw bad('ميزان المراجعة غير متوازن في النسخة');
  const owners = D.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'owner' AND active = 1").get().n;
  if (owners !== 1) throw bad('يجب أن تحوي النسخة مالكاً نشطاً واحداً');
  const dates = S.book.entries.map((e) => e.date).sort();
  let stockValue = 0;
  for (const k of Object.keys(S.stock)) stockValue += S.stock[k].value;
  const ledgerBalances = {};
  for (const m of S.ledger.moves) {
    const k = m.key + '|' + m.currency;
    if (!ledgerBalances[k]) ledgerBalances[k] = { key: m.key, party: m.party, currency: m.currency, amountMinor: 0, baseMinor: 0 };
    ledgerBalances[k].amountMinor += m.amount;
    ledgerBalances[k].baseMinor += m.base;
  }
  const cashBalances = D.prepare(`SELECT account, currency,
      SUM(CASE WHEN side = 'dr' THEN amount_minor ELSE -amount_minor END) AS amountMinor
    FROM journal_lines WHERE account LIKE 'cash.%' GROUP BY account, currency ORDER BY account, currency`).all();
  return {
    createdAt: parsed.createdAt,
    appVersion: parsed.appVersion,
    counts: parsed.counts,
    ledgerBalances: Object.values(ledgerBalances),
    cashBalances,
    entries: S.book.entries.length,
    sales: S.book.docs.filter((d) => d.type === 'sale').length,
    purchases: S.book.docs.filter((d) => d.type === 'purchase').length,
    items: Object.keys(S.items).length,
    users: parsed.counts.users,
    stockValueBase: stockValue,
    totalDebitBase: totalDr,
    totalCreditBase: totalCr,
    firstEntryDate: dates[0] || null,
    lastEntryDate: dates[dates.length - 1] || null,
    closedThrough: S.book.closedThrough,
  };
}

/** يبني قاعدة كاملة في الملف (أو الذاكرة لو ':memory:') ويفحصها. يحذف الملف المؤقت عند الفشل. */
function buildFile(file, parsed) {
  if (file !== ':memory:' && fs.existsSync(file)) fs.rmSync(file, { force: true });
  const D = dbFile.open(file);
  let ok = false;
  try {
    dbFile.migrate(D);
    D.exec('BEGIN IMMEDIATE');
    try {
      insertAll(D, parsed);
      const summary = checkDatabase(D, parsed);
      D.exec('COMMIT');
      ok = true;
      return summary;
    } catch (e) {
      try { D.exec('ROLLBACK'); } catch (_) { /* لا شيء يُتراجع */ }
      throw e;
    }
  } finally {
    D.close();
    if (!ok && file !== ':memory:') fs.rmSync(file, { force: true });
  }
}

/** التحقق دون أي تغيير على البيانات الحية. */
function verifyBackup(obj) {
  const parsed = parseBackup(obj);
  return buildFile(':memory:', parsed);
}

const SIDE_FILES = ['', '-journal', '-wal', '-shm'];

/** يستبدل ملف القاعدة. الملف الأصلي وملفات دعمه تُنقل إلى اسم محفوظ ولا تُحذف. */
function swapFiles(dbPath, tmpPath, nowMs) {
  const kept = dbPath + '.before-restore-' + stamp(nowMs) + '.sqlite';
  const moved = [];
  try {
    for (const s of SIDE_FILES) {
      if (fs.existsSync(dbPath + s)) { fs.renameSync(dbPath + s, kept + s); moved.push(s); }
    }
    fs.renameSync(tmpPath, dbPath);
  } catch (e) {
    // تراجع: أعد الملفات الأصلية إلى مكانها
    for (const s of moved) { if (fs.existsSync(kept + s)) fs.renameSync(kept + s, dbPath + s); }
    throw e;
  }
  return kept;
}

/**
 * الاستعادة الكاملة. state.cur هو المقبض الحالي للقاعدة، ويُستبدل بعد النجاح.
 * يعيد الملخص واسم الملف المحفوظ ومفتاح التوقيع الجديد.
 */
function restoreDatabase({ dbPath, obj, now, state }) {
  const parsed = parseBackup(obj);
  const tmp = dbPath + '.restore-tmp';
  const summary = buildFile(tmp, parsed); // يُلغى إن فشل الفحص، والقاعدة الحالية لم تُمس
  state.cur.close();
  let kept;
  try {
    kept = swapFiles(dbPath, tmp, now);
    state.cur = dbFile.open(dbPath);
  } catch (e) {
    // فشل بعد التبديل: أعد الملف الأصلي وافتح القاعدة من جديد قبل إعادة الخطأ
    if (kept && fs.existsSync(kept)) {
      fs.rmSync(dbPath, { force: true });
      fs.renameSync(kept, dbPath);
    }
    state.cur = dbFile.open(dbPath);
    throw e;
  }
  const secret = state.cur.prepare("SELECT v FROM meta WHERE k = 'secret'").get().v;
  return { summary, keptFile: kept, secret };
}

module.exports = { FORMAT, FORMAT_VERSION, TABLES, stamp, exportBackup, parseBackup, verifyBackup, restoreDatabase };
