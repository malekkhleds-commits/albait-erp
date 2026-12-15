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

  const warehouses = db.prepare('SELECT * FROM warehouses ORDER BY rowid').all().map((w) => ({
    id: w.id, name: w.name, location: w.location || '', active: !!w.active,
    createdAt: w.created_at, createdBy: w.created_by || '',
  }));

  const warehouseStocks = {};
  for (const w of warehouses) warehouseStocks[w.id] = {};
  for (const s of db.prepare('SELECT * FROM warehouse_stock').all()) {
    if (!warehouseStocks[s.warehouse_id]) warehouseStocks[s.warehouse_id] = {};
    warehouseStocks[s.warehouse_id][s.item] = { qty: s.qty, value: s.value };
  }

  const histories = {};
  const shortages = db.prepare('SELECT * FROM shortages ORDER BY id').all().map((r) => ({ id: r.id, requestId: r.request_id, warehouseId: r.warehouse_id, item: r.item, qty: r.qty, status: r.status, createdAt: r.created_at }));
  for (const h of db.prepare('SELECT * FROM warehouse_request_history ORDER BY seq').all()) {
    if (!histories[h.request_id]) histories[h.request_id] = [];
    histories[h.request_id].push({
      status: h.status, by: h.by_user || '', at: h.at, note: h.note || '',
    });
  }

  const warehouseRequests = db.prepare('SELECT * FROM warehouse_requests ORDER BY rowid').all().map((r) => ({
    id: r.id, date: r.date, item: r.item, qty: r.qty,
    from: r.from_warehouse, to: r.to_warehouse, status: r.status,
    requestedBy: r.requested_by || '', requestedAt: r.requested_at,
    approvedBy: r.approved_by || '', approvedAt: r.approved_at || '',
    dispatchedBy: r.dispatched_by || '', dispatchedAt: r.dispatched_at || '',
    receivedBy: r.received_by || '', receivedAt: r.received_at || '',
    receivedQty: r.received_qty, costBase: r.cost_base,
    history: histories[r.id] || [],
  }));

  const transfers = db.prepare('SELECT * FROM warehouse_transfers ORDER BY rowid').all().map((t) => ({
    id: t.id, requestId: t.request_id || '', date: t.date, item: t.item,
    qty: t.qty, from: t.from_warehouse, to: t.to_warehouse,
    costBase: t.cost_base, by: t.by_user || '', at: t.at, status: t.status,
  }));

  const stocktakeLines = {};
  for (const l of db.prepare('SELECT * FROM stocktake_lines ORDER BY stocktake_id, item').all()) {
    if (!stocktakeLines[l.stocktake_id]) stocktakeLines[l.stocktake_id] = [];
    stocktakeLines[l.stocktake_id].push({
      item: l.item, expected: l.expected, counted: l.counted, unitCost: l.unit_cost_base == null ? null : l.unit_cost_base,
    });
  }

  const stocktakes = db.prepare('SELECT * FROM stocktakes ORDER BY rowid').all().map((s) => ({
    id: s.id, date: s.date, warehouse: s.warehouse_id, note: s.note || '',
    status: s.status, by: s.by_user || '', createdAt: s.created_at,
    approvedBy: s.approved_by || '', approvedAt: s.approved_at || '',
    entry: s.entry_id || null, gainBase: s.gain_base, lossBase: s.loss_base,
    lines: stocktakeLines[s.id] || [],
  }));

  return {
    book, ledger, stock, items, rates, contracts, expCats,
    warehouses, warehouseStocks, warehouseRequests, transfers, stocktakes, shortages,
  };
}

function sameHistoryEvent(a, b) {
  return a.status === b.status
    && (a.by || '') === (b.by || '')
    && a.at === b.at
    && (a.note || '') === (b.note || '');
}

function sameStocktakeLines(a = [], b = []) {
  if (a.length !== b.length) return false;
  const mb = new Map(b.map((l) => [l.item, l]));
  return a.every((l) => {
    const r = mb.get(l.item);
    return r && r.expected === l.expected && r.counted === l.counted && (r.unitCost == null || (r.unitCost ?? null) === (l.unitCost ?? null));
  });
}

/** يكتب الفرق بين S0 (قبل العملية) وS1 (بعدها). */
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

  // المستودعات: تحديث بيانات التعريف دون حذف أي مستودع.
  const upWarehouse = db.prepare(`INSERT INTO warehouses (id, name, location, active, created_at, created_by)
    VALUES (?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET name=excluded.name, location=excluded.location, active=excluded.active`);
  const oldWarehouseIds = new Set(S0.warehouses.map((w) => w.id));
  for (const w of S1.warehouses) {
    if (!oldWarehouseIds.has(w.id) && !w.createdAt) throw new Error('تاريخ إنشاء المستودع مطلوب: ' + w.id);
    upWarehouse.run(w.id, w.name, w.location || null, w.active === false ? 0 : 1,
      w.createdAt || new Date().toISOString(), w.createdBy || null);
  }

  // أرصدة المستودعات قابلة للتحديث، ولا تُحذف مفاتيحها ضمن هذه العملية.
  const upWarehouseStock = db.prepare(`INSERT INTO warehouse_stock (warehouse_id, item, qty, value)
    VALUES (?,?,?,?)
    ON CONFLICT(warehouse_id, item) DO UPDATE SET qty=excluded.qty, value=excluded.value`);
  for (const [warehouseId, itemsMap] of Object.entries(S1.warehouseStocks)) {
    for (const [item, balance] of Object.entries(itemsMap)) {
      upWarehouseStock.run(warehouseId, item, balance.qty, balance.value);
    }
  }

  // الطلبات: إضافة الطلبات الجديدة وتحديث حقول الحالة للطلبات القائمة.
  const upRequest = db.prepare(`INSERT INTO warehouse_requests
    (id,date,item,qty,from_warehouse,to_warehouse,status,requested_by,requested_at,
     approved_by,approved_at,dispatched_by,dispatched_at,received_by,received_at,received_qty,cost_base)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET
     status=excluded.status, approved_by=excluded.approved_by, approved_at=excluded.approved_at,
     dispatched_by=excluded.dispatched_by, dispatched_at=excluded.dispatched_at,
     received_by=excluded.received_by, received_at=excluded.received_at,
     received_qty=excluded.received_qty, cost_base=excluded.cost_base`);
  for (const r of S1.warehouseRequests) {
    upRequest.run(r.id, r.date, r.item, r.qty, r.from, r.to, r.status,
      r.requestedBy || null, r.requestedAt, r.approvedBy || null, r.approvedAt || null,
      r.dispatchedBy || null, r.dispatchedAt || null, r.receivedBy || null,
      r.receivedAt || null, r.receivedQty == null ? null : r.receivedQty,
      r.costBase == null ? null : r.costBase);
  }

  // سجل التاريخ append-only: لا نسمح بتغيير الأحداث القديمة أو حذفها.
  const insHistory = db.prepare(`INSERT INTO warehouse_request_history
    (request_id,status,by_user,at,note) VALUES (?,?,?,?,?)`);
  const insShortage = db.prepare("INSERT INTO shortages (id, request_id, warehouse_id, item, qty, status, created_at) VALUES (?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING");
  for (const s of S1.shortages || []) insShortage.run(s.id, s.requestId, s.warehouseId, s.item, s.qty, s.status, s.createdAt);
  const oldRequestsById = new Map(S0.warehouseRequests.map((r) => [r.id, r]));
  for (const r of S1.warehouseRequests) {
    const old = oldRequestsById.get(r.id);
    const oldHistory = old ? (old.history || []) : [];
    const newHistory = r.history || [];
    if (newHistory.length < oldHistory.length) throw new Error('لا يمكن حذف تاريخ طلب التزويد: ' + r.id);
    for (let i = 0; i < oldHistory.length; i++) {
      if (!sameHistoryEvent(newHistory[i], oldHistory[i])) {
        throw new Error('لا يمكن تعديل حدث سابق في تاريخ الطلب: ' + r.id);
      }
    }
    for (const h of newHistory.slice(oldHistory.length)) {
      insHistory.run(r.id, h.status, h.by || null, h.at, h.note || null);
    }
  }

  // التحويل المباشر يكتمل فوراً، وتحويل الطلب يتغير إلى received عند الاستلام.
  const upTransfer = db.prepare(`INSERT INTO warehouse_transfers
    (id,request_id,date,item,qty,from_warehouse,to_warehouse,cost_base,status,by_user,at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET status=excluded.status`);
  for (const t of S1.transfers) {
    upTransfer.run(t.id, t.requestId || null, t.date, t.item, t.qty, t.from, t.to,
      t.costBase, t.status || (t.requestId ? 'in_transit' : 'received'), t.by || null, t.at);
  }

  // الجرد: تفاصيل الأسطر لا تُستبدل بعد إنشائها.
  const upStocktake = db.prepare(`INSERT INTO stocktakes
    (id,date,warehouse_id,note,status,by_user,created_at,approved_by,approved_at,entry_id,gain_base,loss_base)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET
      status=excluded.status, approved_by=excluded.approved_by, approved_at=excluded.approved_at,
      entry_id=excluded.entry_id, gain_base=excluded.gain_base, loss_base=excluded.loss_base`);
  const insStocktakeLine = db.prepare(`INSERT INTO stocktake_lines
    (stocktake_id,item,expected,counted,unit_cost_base) VALUES (?,?,?,?,?)`);
  const oldStocktakesById = new Map(S0.stocktakes.map((s) => [s.id, s]));
  for (const s of S1.stocktakes) {
    upStocktake.run(s.id, s.date, s.warehouse, s.note || null, s.status, s.by || null,
      s.createdAt, s.approvedBy || null, s.approvedAt || null, s.entry || null,
      s.gainBase || 0, s.lossBase || 0);
    const old = oldStocktakesById.get(s.id);
    if (!old) {
      for (const l of (s.lines || [])) insStocktakeLine.run(s.id, l.item, l.expected, l.counted, l.unitCost == null ? null : l.unitCost);
    } else if (!sameStocktakeLines(s.lines, old.lines)) {
      throw new Error('لا يمكن تعديل تفاصيل جرد محفوظ: ' + s.id);
    } else {
      const setCost = db.prepare('UPDATE stocktake_lines SET unit_cost_base = ? WHERE stocktake_id = ? AND item = ? AND unit_cost_base IS NULL');
      for (const l of (s.lines || [])) {
        if (l.unitCost != null) setCost.run(l.unitCost, s.id, l.item);
      }
    }
  }
}

module.exports = { loadState, persist, ERP };
