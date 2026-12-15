'use strict';
// قاعدة البيانات: SQLite مدمجة في Node 22 (بلا اعتماديات). المخطط مكتوب ليُنقل إلى PostgreSQL لاحقاً.
const origEmit = process.emitWarning;
process.emitWarning = function (w, ...rest) {
  if (String(w).indexOf('SQLite') >= 0) return;
  return origEmit.call(process, w, ...rest);
};
const { DatabaseSync } = require('node:sqlite');

const APPEND_ONLY = ['journal_entries', 'journal_lines', 'ledger_moves', 'refs', 'audit_log', 'rates', 'closures', 'op_receipts', 'warehouse_request_history'];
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
CREATE TABLE IF NOT EXISTS warehouses (
  id TEXT PRIMARY KEY CHECK (length(id) > 0),
  name TEXT NOT NULL CHECK (length(name) > 0),
  location TEXT,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  created_at TEXT NOT NULL,
  created_by TEXT
);

CREATE TABLE IF NOT EXISTS warehouse_stock (
  warehouse_id TEXT NOT NULL REFERENCES warehouses(id),
  item TEXT NOT NULL REFERENCES items(code),
  qty INTEGER NOT NULL CHECK (qty >= 0),
  value INTEGER NOT NULL CHECK (value >= 0),
  PRIMARY KEY (warehouse_id, item)
);
CREATE INDEX IF NOT EXISTS warehouse_stock_item ON warehouse_stock(item);

CREATE TABLE IF NOT EXISTS warehouse_requests (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  item TEXT NOT NULL REFERENCES items(code),
  qty INTEGER NOT NULL CHECK (qty > 0),
  from_warehouse TEXT NOT NULL REFERENCES warehouses(id),
  to_warehouse TEXT NOT NULL REFERENCES warehouses(id),
  status TEXT NOT NULL CHECK (status IN ('pending','approved','dispatched','received')),
  requested_by TEXT,
  requested_at TEXT NOT NULL,
  approved_by TEXT,
  approved_at TEXT,
  dispatched_by TEXT,
  dispatched_at TEXT,
  received_by TEXT,
  received_at TEXT,
  received_qty INTEGER CHECK (received_qty IS NULL OR received_qty >= 0),
  cost_base INTEGER CHECK (cost_base IS NULL OR cost_base >= 0),
  CHECK (from_warehouse <> to_warehouse)
);
CREATE INDEX IF NOT EXISTS warehouse_requests_status ON warehouse_requests(status, date);

CREATE TABLE IF NOT EXISTS warehouse_transfers (
  id TEXT PRIMARY KEY,
  request_id TEXT UNIQUE REFERENCES warehouse_requests(id),
  date TEXT NOT NULL,
  item TEXT NOT NULL REFERENCES items(code),
  qty INTEGER NOT NULL CHECK (qty > 0),
  from_warehouse TEXT NOT NULL REFERENCES warehouses(id),
  to_warehouse TEXT NOT NULL REFERENCES warehouses(id),
  cost_base INTEGER NOT NULL CHECK (cost_base >= 0),
  status TEXT NOT NULL CHECK (status IN ('in_transit','received')),
  by_user TEXT,
  at TEXT NOT NULL,
  CHECK (from_warehouse <> to_warehouse)
);
CREATE INDEX IF NOT EXISTS warehouse_transfers_status ON warehouse_transfers(status, date);

CREATE TABLE IF NOT EXISTS warehouse_request_history (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id TEXT NOT NULL REFERENCES warehouse_requests(id),
  status TEXT NOT NULL CHECK (status IN ('pending','approved','dispatched','received')),
  by_user TEXT,
  at TEXT NOT NULL,
  note TEXT
);
CREATE INDEX IF NOT EXISTS warehouse_request_history_request ON warehouse_request_history(request_id, seq);
CREATE TABLE IF NOT EXISTS shortages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id TEXT NOT NULL REFERENCES warehouse_requests(id),
  warehouse_id TEXT NOT NULL REFERENCES warehouses(id),
  item TEXT NOT NULL,
  qty INTEGER NOT NULL CHECK (qty > 0),
  status TEXT NOT NULL CHECK (status IN ('open','resolved')),
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS shortages_status ON shortages(status, created_at);

CREATE TABLE IF NOT EXISTS stocktakes (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  warehouse_id TEXT NOT NULL REFERENCES warehouses(id),
  note TEXT,
  status TEXT NOT NULL CHECK (status IN ('pending','review','approved')),
  by_user TEXT,
  created_at TEXT NOT NULL,
  approved_by TEXT,
  approved_at TEXT,
  entry_id TEXT REFERENCES journal_entries(id),
  gain_base INTEGER NOT NULL DEFAULT 0 CHECK (gain_base >= 0),
  loss_base INTEGER NOT NULL DEFAULT 0 CHECK (loss_base >= 0)
);
CREATE INDEX IF NOT EXISTS stocktakes_status ON stocktakes(status, date);

CREATE TABLE IF NOT EXISTS stocktake_lines (
  stocktake_id TEXT NOT NULL REFERENCES stocktakes(id),
  item TEXT NOT NULL REFERENCES items(code),
  expected INTEGER NOT NULL CHECK (expected >= 0),
  counted INTEGER NOT NULL CHECK (counted >= 0),
  unit_cost_base INTEGER CHECK (unit_cost_base IS NULL OR unit_cost_base >= 0),
  PRIMARY KEY (stocktake_id, item)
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
  const slCols = db.prepare("PRAGMA table_info(stocktake_lines)").all().map((c) => c.name);
  if (!slCols.includes('unit_cost_base')) db.exec('ALTER TABLE stocktake_lines ADD COLUMN unit_cost_base INTEGER CHECK (unit_cost_base IS NULL OR unit_cost_base >= 0)');
  db.exec(triggers());
  db.prepare(
    "INSERT OR IGNORE INTO warehouses (id, name, location, active, created_at, created_by) VALUES ('main', 'المستودع الرئيسي', NULL, 1, ?, 'system')"
  ).run(new Date().toISOString());
}

module.exports = { open, migrate, APPEND_ONLY, NO_DELETE };
