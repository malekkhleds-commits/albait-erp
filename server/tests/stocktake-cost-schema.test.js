'use strict';
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const D = require('../db.js');

const old = new DatabaseSync(':memory:');
old.exec('PRAGMA foreign_keys = ON');
D.migrate(old);
old.exec('DROP TABLE stocktake_lines');
old.exec(`CREATE TABLE stocktake_lines (
  stocktake_id TEXT NOT NULL REFERENCES stocktakes(id),
  item TEXT NOT NULL REFERENCES items(code),
  expected INTEGER NOT NULL CHECK (expected >= 0),
  counted INTEGER NOT NULL CHECK (counted >= 0),
  PRIMARY KEY (stocktake_id, item)
)`);
old.exec("INSERT INTO items (code, name, barcode) VALUES ('Z1','صنف','')");
old.exec("INSERT INTO stocktakes (id, date, warehouse_id, status, by_user, created_at, gain_base, loss_base) VALUES ('ST-1','2026-12-14','main','pending','owner','2026-12-14T00:00:00Z',0,0)");
old.exec("INSERT INTO stocktake_lines (stocktake_id, item, expected, counted) VALUES ('ST-1','Z1',2,3)");

D.migrate(old);
D.migrate(old);
const cols = old.prepare('PRAGMA table_info(stocktake_lines)').all().map((c) => c.name);
assert.ok(cols.includes('unit_cost_base'), 'العمود يُضاف للقاعدة القديمة');
const row = old.prepare('SELECT counted, unit_cost_base FROM stocktake_lines').get();
assert.equal(row.counted, 3, 'البيانات القديمة سليمة');
assert.equal(row.unit_cost_base, null, 'العمود الجديد فارغ للبيانات القديمة');
assert.throws(() => old.exec('UPDATE stocktake_lines SET unit_cost_base = -1'), /CHECK/);
old.close();

const fresh = new DatabaseSync(':memory:');
fresh.exec('PRAGMA foreign_keys = ON');
D.migrate(fresh);
D.migrate(fresh);
assert.ok(fresh.prepare('PRAGMA table_info(stocktake_lines)').all().some((c) => c.name === 'unit_cost_base'));
fresh.close();

console.log('STOCKTAKE COST SCHEMA CHECKS PASSED');
