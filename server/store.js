'use strict';
// تحميل الحالة من قاعدة البيانات، وكتابة الفرق فقط بعد أن تطبّق النواة العملية.
const ERP = require('../core/lib/erp-core.js');

function loadState(db) {
  const book = ERP.createBook();
  const eRows = db.prepare('SELECT * FROM journal_entries ORDER BY rowid').all();
  const byId = {};
  book.entries = eRows.map((e) => {
    const o = { id: e.id, date: e.date, ref: e.ref, memo: e.memo || '', by: e.by_user || '', reversalOf: e.reversal_of || null, lines: [] };
    byId[e.id] = o;
    return o;
  });
  for (const l of db.prepare('SELECT * FROM journal_lines ORDER BY entry_id, idx').all()) {
    byId[l.entry_id].lines.push({
      account: l.account, side: l.side, currency: l.currency, amountMinor: l.amount_minor,
      baseMinor: l.base_minor, rate: l.rate, rateDate: l.rate_date, rateSource: l.rate_source,
    });
  }
  book.refs = new Set(db.prepare('SELECT ref FROM refs').all().map((r) => r.ref));
  book.docs = db.prepare('SELECT data FROM documents ORDER BY rowid').all().map((r) => JSON.parse(r.data));
  book.closures = db.prepare('SELECT * FROM closures ORDER BY rowid').all().map((c) => ({
    id: c.id, through: c.through_date, from: c.from_date, by: c.by_user,
  }));
  book.closedThrough = book.closures.length ? book.closures[book.closures.length - 1].through : null;

  const ledger = {
    moves: db.prepare('SELECT * FROM ledger_moves ORDER BY seq').all().map((m) => ({
      key: m.ledger_key, party: m.party, currency: m.currency, amount: m.amount, base: m.base, date: m.date, ref: m.ref,
    })),
  };
  const stock = {};
  for (const s of db.prepare('SELECT * FROM stock').all()) stock[s.item] = { qty: s.qty, value: s.value };
  const items = {};
  for (const i of db.prepare('SELECT * FROM items ORDER BY rowid').all()) {
    items[i.code] = { code: i.code, name: i.name, barcode: i.barcode || '' };
  }
  const rates = db.prepare('SELECT * FROM rates ORDER BY rowid').all().map((r) => ({
    currency: r.currency, date: r.date, rate: r.rate, source: r.source,
  }));
  const contracts = db.prepare('SELECT data FROM contracts ORDER BY rowid').all().map((r) => JSON.parse(r.data));
  const expCats = db.prepare('SELECT name FROM exp_cats ORDER BY rowid').all().map((r) => r.name);
  return { book, ledger, stock, items, rates, contracts, expCats };
}

/** يكتب الفرق بين S0 (قبل العملية) وS1 (بعدها). يتحقق من توازن كل قيد جديد قبل الكتابة. */
function persist(db, S0, S1) {
  const nOld = S0.book.entries.length;
  const newRefs = [...S1.book.refs].filter((r) => !S0.book.refs.has(r));
  const insRef = db.prepare('INSERT INTO refs (ref) VALUES (?)');
  for (const r of newRefs) insRef.run(r);

  const insE = db.prepare('INSERT INTO journal_entries (id, date, ref, memo, by_user, reversal_of) VALUES (?,?,?,?,?,?)');
  const insL = db.prepare(`INSERT INTO journal_lines (entry_id, idx, account, side, currency, amount_minor, base_minor, rate, rate_date, rate_source)
    VALUES (?,?,?,?,?,?,?,?,?,?)`);
  for (const e of S1.book.entries.slice(nOld)) {
    let dr = 0;
    let cr = 0;
    e.lines.forEach((l) => { if (l.side === 'dr') dr += l.baseMinor; else cr += l.baseMinor; });
    if (dr !== cr) throw new Error('قيد غير متوازن يرفضه الخادم: ' + e.id);
    insE.run(e.id, e.date, e.ref, e.memo || '', e.by || '', e.reversalOf || null);
    e.lines.forEach((l, i) => insL.run(e.id, i, l.account, l.side, l.currency, l.amountMinor, l.baseMinor, l.rate, l.rateDate, l.rateSource));
  }

  const upDoc = db.prepare(`INSERT INTO documents (type, id, data) VALUES (?,?,?)
    ON CONFLICT(type, id) DO UPDATE SET data = excluded.data`);
  for (const d of S1.book.docs) upDoc.run(d.type, d.id, JSON.stringify(d));

  const insM = db.prepare('INSERT INTO ledger_moves (ledger_key, party, currency, amount, base, date, ref) VALUES (?,?,?,?,?,?,?)');
  for (const m of S1.ledger.moves.slice(S0.ledger.moves.length)) insM.run(m.key, m.party, m.currency, m.amount, m.base, m.date, m.ref);

  for (const code of Object.keys(S1.items)) {
    if (!S0.items[code]) {
      const it = S1.items[code];
      db.prepare('INSERT INTO items (code, name, barcode) VALUES (?,?,?)').run(code, it.name, it.barcode || null);
    }
  }
  const oldRates = new Set(S0.rates.map((r) => r.currency + '|' + r.date));
  const insR = db.prepare('INSERT INTO rates (currency, date, rate, source) VALUES (?,?,?,?)');
  for (const r of S1.rates) if (!oldRates.has(r.currency + '|' + r.date)) insR.run(r.currency, r.date, r.rate, r.source);

  db.prepare('DELETE FROM stock').run();
  const insS = db.prepare('INSERT INTO stock (item, qty, value) VALUES (?,?,?)');
  for (const k of Object.keys(S1.stock)) insS.run(k, S1.stock[k].qty, S1.stock[k].value);

  const upC = db.prepare(`INSERT INTO contracts (id, data) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET data = excluded.data`);
  for (const c of S1.contracts) upC.run(c.id, JSON.stringify(c));

  const oldCats = new Set(S0.expCats);
  for (const n of S1.expCats) if (!oldCats.has(n)) db.prepare('INSERT INTO exp_cats (name) VALUES (?)').run(n);

  const insClo = db.prepare('INSERT INTO closures (id, through_date, from_date, by_user) VALUES (?,?,?,?)');
  for (const c of S1.book.closures.slice(S0.book.closures.length)) insClo.run(c.id, c.through, c.from || null, c.by || '');
}

module.exports = { loadState, persist, ERP };
