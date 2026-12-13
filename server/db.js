'use strict';
// قاعدة البيانات: SQLite مدمجة في Node 22 (بلا اعتماديات). المخطط مكتوب ليُنقل إلى PostgreSQL لاحقاً.
const origEmit = process.emitWarning;
process.emitWarning = function (w, ...rest) {
  if (String(w).indexOf('SQLite') >= 0) return;
  return origEmit.call(process, w, ...rest);
};
const { DatabaseSync } = require('node:sqlite');

const APPEND_ONLY = ['journal_entries', 'journal_lines', 'ledger_moves', 'refs', 'audit_log', 'rates', 'closures', 'op_receipts'];
const NO_DELETE = ['documents', 'items', 'contracts'];

const SCHEMA = `
CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(name) > 0),
  role TEXT NOT NULL CHECK (role IN ('owner','manager','accountant')),
  pass_salt TEXT NOT NULL, pass_hash TEXT NOT NULL, iters INTEGER NOT NULL,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  failed INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX IF NOT EXISTS one_owner ON users(role) WHERE role = 'owner';
CREATE TABLE IF NOT EXISTS role_perms (
  role TEXT NOT NULL CHECK (role IN ('manager','accountant')),
  perm TEXT NOT NULL,
  PRIMARY KEY (role, perm)
);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  uid TEXT NOT NULL REFERENCES users(id),
  exp INTEGER NOT NULL,
  revoked INTEGER NOT NULL DEFAULT 0 CHECK (revoked IN (0,1))
);
CREATE TABLE IF NOT EXISTS items (
  code TEXT PRIMARY KEY CHECK (length(code) > 0),
  name TEXT NOT NULL CHECK (length(name) > 0),
  barcode TEXT UNIQUE
);
CREATE TABLE IF NOT EXISTS rates (
  currency TEXT NOT NULL CHECK (currency IN ('SAR','USD','OMR','AED')),
  date TEXT NOT NULL,
  rate TEXT NOT NULL,
  source TEXT NOT NULL CHECK (length(source) > 0),
  PRIMARY KEY (currency, date)
);
CREATE TABLE IF NOT EXISTS refs (ref TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS journal_entries (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  ref TEXT NOT NULL UNIQUE,
  memo TEXT, by_user TEXT, reversal_of TEXT
);
CREATE TABLE IF NOT EXISTS journal_lines (
  entry_id TEXT NOT NULL REFERENCES journal_entries(id),
  idx INTEGER NOT NULL,
  account TEXT NOT NULL,
  side TEXT NOT NULL CHECK (side IN ('dr','cr')),
  currency TEXT NOT NULL,
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  base_minor INTEGER NOT NULL CHECK (base_minor > 0),
  rate REAL NOT NULL CHECK (rate > 0),
  rate_date TEXT NOT NULL,
  rate_source TEXT NOT NULL,
  PRIMARY KEY (entry_id, idx)
);
CREATE TABLE IF NOT EXISTS documents (
  type TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL,
  PRIMARY KEY (type, id)
);
CREATE TABLE IF NOT EXISTS ledger_moves (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  ledger_key TEXT NOT NULL, party TEXT NOT NULL, currency TEXT NOT NULL,
  amount INTEGER NOT NULL, base INTEGER NOT NULL, date TEXT NOT NULL, ref TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS stock (
  item TEXT PRIMARY KEY REFERENCES items(code),
  qty INTEGER NOT NULL CHECK (qty >= 0),
  value INTEGER NOT NULL CHECK (value >= 0)
);
CREATE TABLE IF NOT EXISTS contracts (id TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS exp_cats (name TEXT PRIMARY KEY CHECK (length(name) > 0));
CREATE TABLE IF NOT EXISTS closures (
  id TEXT PRIMARY KEY, through_date TEXT NOT NULL, from_date TEXT, by_user TEXT
);
-- إيصالات العمليات: تمنع تنفيذ العملية نفسها مرتين عند إعادة الإرسال بعد انقطاع الاتصال
CREATE TABLE IF NOT EXISTS op_receipts (
  client_op_id TEXT PRIMARY KEY,
  uid TEXT,
  op TEXT NOT NULL,
  result TEXT NOT NULL,
  at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS audit_log (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL, uid TEXT, user_name TEXT,
  action TEXT NOT NULL, ref TEXT, status TEXT NOT NULL, detail TEXT
);
`;

function triggers() {
  let s = '';
  for (const t of APPEND_ONLY) {
    s += `CREATE TRIGGER IF NOT EXISTS ${t}_no_update BEFORE UPDATE ON ${t} BEGIN SELECT RAISE(ABORT, 'append-only: التعديل ممنوع على ${t}'); END;\n`;
    s += `CREATE TRIGGER IF NOT EXISTS ${t}_no_delete BEFORE DELETE ON ${t} BEGIN SELECT RAISE(ABORT, 'append-only: الحذف ممنوع على ${t}'); END;\n`;
  }
  for (const t of NO_DELETE) {
    s += `CREATE TRIGGER IF NOT EXISTS ${t}_no_delete BEFORE DELETE ON ${t} BEGIN SELECT RAISE(ABORT, 'الحذف ممنوع على ${t}'); END;\n`;
  }
  return s;
}

function open(path) {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  return db;
}

function migrate(db) {
  db.exec(SCHEMA);
  db.exec(triggers());
}

module.exports = { open, migrate, APPEND_ONLY, NO_DELETE };
