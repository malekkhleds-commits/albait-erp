'use strict';
// عمليات الأعمال. كل عملية تأخذ الحالة (S) وتعيد النتيجة. النواة ترمي خطأ ERP_RULE عند المخالفة.
const { ERP } = require('./store.js');

const ctx = (S) => ({ book: S.book, stock: S.stock, ledger: S.ledger, rates: S.rates, warehouseStocks: S.warehouseStocks });
function nextId(S, prefix, type) {
  const n = S.book.docs.filter((d) => d.type === type).length + 1;
  return prefix + '-' + String(n).padStart(4, '0');
}
function nextSet(S) {
  const n = S.book.entries.filter((e) => e.ref.indexOf('SET:') === 0).length + 1;
  return 'SET-' + String(n).padStart(4, '0');
}
function findContract(S, id) {
  const c = S.contracts.filter((x) => x.id === String(id))[0];
  if (!c) { const e = new Error('العقد غير موجود'); e.code = 'ERP_RULE'; throw e; }
  return c;
}
function rule(msg) { const e = new Error(msg); e.code = 'ERP_RULE'; throw e; }
function str(v, name) {
  if (typeof v !== 'string' || !v.trim()) rule(name + ' مطلوب');
  return v.trim();
}

const OPS = {
  'request.supply': { perm: 'warehouse', fn(S, b, u) {
    const item = str(b.item, 'الصنف');
    if (!S.items[item]) rule('الصنف غير موجود');
    const qty = b.qty;
    if (!Number.isInteger(qty) || qty <= 0) rule('الكمية يجب أن تكون عدداً صحيحاً أكبر من صفر');
    const from = str(b.from, 'المستودع المصدر');
    const to = str(b.to, 'المستودع الهدف');
    if (from === to) rule('لا يمكن أن يكون المستودع المصدر والهدف واحداً');
    for (const wid of [from, to]) {
      const w = S.warehouses.find((x) => x.id === wid);
      if (!w) rule('المستودع غير موجود: ' + wid);
      if (!w.active) rule('المستودع غير نشط: ' + wid);
    }
    const now = new Date().toISOString();
    const id = 'REQ-' + String(S.warehouseRequests.length + 1).padStart(4, '0');
    const date = b.date || now.slice(0, 10);
    S.warehouseRequests.push({ id, date, item, qty, from, to, status: 'pending',
      requestedBy: u.name, requestedAt: now,
      history: [{ status: 'pending', by: u.name, at: now, note: '' }] });
    return { id, status: 'pending' };
  } },
  'request.approve': { perm: 'warehouse', fn(S, b, u) {
    const id = str(b.id, 'رقم الطلب');
    const q = S.warehouseRequests.find((x) => x.id === id);
    if (!q) rule('الطلب غير موجود');
    if (q.status !== 'pending') rule('لا يمكن اعتماد طلب حالته: ' + q.status);
    const now = new Date().toISOString();
    q.status = 'approved';
    q.approvedBy = u.name;
    q.approvedAt = now;
    q.history.push({ status: 'approved', by: u.name, at: now, note: str(b.note || 'معتمد', 'الملاحظة') });
    return { id, status: 'approved' };
  } },
  'request.dispatch': { perm: 'warehouse', fn(S, b, u) {
    const id = str(b.id, 'رقم الطلب');
    const q = S.warehouseRequests.find((x) => x.id === id);
    if (!q) rule('الطلب غير موجود');
    if (q.status !== 'approved') rule('لا يمكن صرف طلب حالته: ' + q.status);
    const src = S.warehouseStocks[q.from];
    if (!src) rule('مستودع المصدر غير موجود: ' + q.from);
    const cost = ERP.issue(src, q.item, q.qty);
    const now = new Date().toISOString();
    const tid = 'TR-' + String(S.transfers.length + 1).padStart(4, '0');
    S.transfers.push({ id: tid, requestId: q.id, date: q.date, item: q.item, qty: q.qty,
      from: q.from, to: q.to, costBase: cost, status: 'in_transit', by: u.name, at: now });
    q.status = 'dispatched';
    q.dispatchedBy = u.name;
    q.dispatchedAt = now;
    q.costBase = cost;
    q.history.push({ status: 'dispatched', by: u.name, at: now, note: '' });
    return { id, status: 'dispatched', transferId: tid };
  } },
  'request.receive': { perm: 'warehouse', fn(S, b, u) {
    const id = str(b.id, 'رقم الطلب');
    const q = S.warehouseRequests.find((x) => x.id === id);
    if (!q) rule('الطلب غير موجود');
    if (q.status !== 'dispatched') rule('لا يمكن استلام طلب حالته: ' + q.status);
    const recv = b.receivedQty;
    if (!Number.isInteger(recv) || recv < 0) rule('الكمية المستلمة يجب أن تكون عدداً صحيحاً غير سالب');
    if (recv > q.qty) rule('الكمية المستلمة لا يمكن أن تتجاوز المرسلة (' + q.qty + ')');
    const dest = S.warehouseStocks[q.to];
    if (!dest) rule('مستودع الهدف غير موجود: ' + q.to);
    const cost = Math.round((q.costBase * recv) / q.qty);
    if (recv > 0) ERP.receive(dest, q.item, recv, cost);
    const now = new Date().toISOString();
    const shortage = q.qty - recv;
    q.status = 'received';
    q.receivedBy = u.name;
    q.receivedAt = now;
    q.receivedQty = recv;
    q.history.push({ status: 'received', by: u.name, at: now, note: shortage > 0 ? 'نقص: ' + shortage : '' });
    if (shortage > 0) {
      S.shortages = S.shortages || [];
      S.shortages.push({ id: S.shortages.length + 1, requestId: q.id, warehouseId: q.to, item: q.item, qty: shortage, status: 'open', createdAt: now });
    }
    const t = S.transfers.find((x) => x.requestId === q.id);
    if (t) t.status = 'received';
    return { id, status: 'received', receivedQty: recv, shortage };
  } },
  'transfer.direct': { perm: 'warehouse', fn(S, b, u) {
    const item = str(b.item, 'الصنف');
    if (!S.items[item]) rule('الصنف غير موجود');
    const qty = b.qty;
    if (!Number.isInteger(qty) || qty <= 0) rule('الكمية يجب أن تكون عدداً صحيحاً أكبر من صفر');
    const from = str(b.from, 'المستودع المصدر');
    const to = str(b.to, 'المستودع الهدف');
    if (from === to) rule('لا يمكن أن يكون المستودع المصدر والهدف واحداً');
    for (const wid of [from, to]) {
      const w = S.warehouses.find((x) => x.id === wid);
      if (!w) rule('المستودع غير موجود: ' + wid);
      if (!w.active) rule('المستودع غير نشط: ' + wid);
    }
    const src = S.warehouseStocks[from];
    const dest = S.warehouseStocks[to];
    const cost = ERP.issue(src, item, qty);
    ERP.receive(dest, item, qty, cost);
    const now = new Date().toISOString();
    const tid = 'TR-' + String(S.transfers.length + 1).padStart(4, '0');
    const date = b.date || now.slice(0, 10);
    S.transfers.push({ id: tid, requestId: null, date, item, qty, from, to,
      costBase: cost, status: 'received', by: u.name, at: now });
    return { id: tid, status: 'received' };
  } },
  'stocktake.create': { perm: 'stocktake', fn(S, b, u) {
    const wh = str(b.warehouse, 'المستودع');
    const w = S.warehouses.find((x) => x.id === wh);
    if (!w) rule('المستودع غير موجود');
    if (!w.active) rule('المستودع غير نشط');
    if (!Array.isArray(b.lines) || b.lines.length === 0) rule('الجرد يحتاج سطراً واحداً على الأقل');
    const seen = new Set();
    const lines = b.lines.map((l) => {
      const item = str(l.item, 'الصنف');
      if (seen.has(item)) rule('صنف مكرر في الجرد: ' + item);
      seen.add(item);
      if (!S.items[item]) rule('الصنف غير موجود: ' + item);
      if (!Number.isInteger(l.counted) || l.counted < 0) rule('الكمية المعدودة يجب أن تكون عدداً صحيحاً غير سالب');
      const cur = (S.warehouseStocks[wh] || {})[item];
      return { item, expected: cur ? cur.qty : 0, counted: l.counted };
    });
    const needsReview = lines.some((l) => l.expected === 0 && l.counted > 0);
    const now = new Date().toISOString();
    const id = 'STK-' + String(S.stocktakes.length + 1).padStart(4, '0');
    const status = needsReview ? 'review' : 'pending';
    S.stocktakes.push({ id, date: b.date || now.slice(0, 10), warehouse: wh, note: b.note ? String(b.note).trim() : '',
      status, by: u.name, createdAt: now, approvedBy: '', approvedAt: '', entry: null, gainBase: 0, lossBase: 0, reviewItems: lines.filter((l) => l.expected === 0 && l.counted > 0).map((l) => l.item), lines });
    return { id, status };
  } },
  'stocktake.approve': { perm: 'stocktake_approve', fn(S, b, u) {
    const id = str(b.id, 'رقم الجرد');
    const s = S.stocktakes.find((x) => x.id === id);
    if (!s) rule('الجرد غير موجود');
    if (s.status === 'review') rule('الجرد معلّق للمراجعة المحاسبية. زيادة لصنف رصيده صفر: ' + s.lines.filter((l) => l.expected === 0 && l.counted > 0).map((l) => l.item).join('، ') + '. لا يُعتمد قبل تحديد السياسة المحاسبية');
    if (s.status !== 'pending') rule('لا يمكن اعتماد جرد حالته: ' + s.status);
    const diffLines = s.lines.filter((l) => l.counted !== l.expected).length;
    if (diffLines > 0) rule('الجرد يحتوي ' + diffLines + ' سطراً به فرق، ولا يُعتمد قبل مراجعته');
    s.status = 'approved';
    s.approvedBy = u.name;
    s.approvedAt = new Date().toISOString();
    return { id, status: 'approved' };
  } },
  'stocktake.setCost': { perm: 'stocktake_approve', fn(S, b, u) {
    const id = str(b.id, 'رقم الجرد');
    const item = str(b.item, 'الصنف');
    const s = S.stocktakes.find((x) => x.id === id);
    if (!s) rule('الجرد غير موجود');
    if (s.status !== 'review') rule('تُدخل التكلفة فقط للجرد المعلّق للمراجعة، وحالته: ' + s.status);
    if (!s.lines.some((l) => l.item === item && l.expected === 0 && l.counted > 0)) rule('الصنف ليس من أصناف المراجعة في هذا الجرد: ' + item);
    const line = s.lines.find((l) => l.item === item);
    if (!line) rule('الصنف غير موجود في أسطر الجرد: ' + item);
    if (line.unitCost != null) rule('التكلفة سبق إدخالها، ولا تُعدَّل بعد الحفظ');
    const cost = b.unitCost;
    if (!Number.isInteger(cost) || cost < 0) rule('التكلفة يجب أن تكون عدداً صحيحاً غير سالب');
    if (cost === 0) rule('تكلفة الوحدة لا يمكن أن تكون صفراً لصنف زيادته مرصودة');
    line.unitCost = cost;
    return { id, item, status: s.status };
  } },
  'warehouse.add': { perm: 'warehouse', fn(S, b, u) {
    const id = str(b.code, 'رمز المستودع');
    const name = str(b.name, 'اسم المستودع');
    if (S.warehouses.some((w) => w.id === id)) rule('الرمز مستخدم لمستودع آخر');
    const location = b.location ? String(b.location).trim() : '';
    S.warehouses.push({ id, name, location, active: true, createdAt: new Date().toISOString(), createdBy: u.name });
    S.warehouseStocks[id] = {};
    return { id, name };
  } },
  'rate.add': { perm: 'rates', fn(S, b) {
    const cur = str(b.currency, 'العملة');
    const d = str(b.date, 'التاريخ');
    const r = Number(b.rate);
    if (!(r > 0)) rule('السعر يجب أن يكون أكبر من صفر');
    if (S.rates.some((x) => x.currency === cur && x.date === d)) rule('يوجد سعر مسجل لهذه العملة في هذا التاريخ، ولا يُستبدل');
    S.rates.push({ currency: cur, date: d, rate: String(r), source: str(b.source, 'المصدر') });
    return { currency: cur, date: d, rate: String(r) };
  } },
  'opening.stock': { perm: 'stocktake_approve', fn(S, b, u) {
    const date = str(b.date, 'التاريخ');
    const ref = str(b.ref, 'المرجع');
    if (!Array.isArray(b.rows) || b.rows.length === 0) rule('الرصيد الافتتاحي يحتاج صفاً واحداً على الأقل');
    if (S.book.closedThrough && date <= S.book.closedThrough) rule('تاريخ الرصيد الافتتاحي ضمن فترة مقفلة');
    if ((S.book.entries || []).some((e) => e.ref === ref)) rule('هذا الرصيد الافتتاحي سبق ترحيله: ' + ref);
    const seen = new Set();
    const rows = b.rows.map((r) => {
      const item = str(r.item, 'الصنف');
      if (seen.has(item)) rule('صنف مكرر في الرصيد الافتتاحي: ' + item);
      seen.add(item);
      if (!S.items[item]) rule('الصنف غير موجود: ' + item);
      const cur = (S.warehouseStocks.main || {})[item];
      if (cur && cur.qty > 0) rule('الصنف له رصيد سابق، لا يُرحَّل افتتاحياً: ' + item);
      if (!Number.isInteger(r.qty) || r.qty < 0) rule('الكمية يجب أن تكون عدداً صحيحاً غير سالب');
      if (!Number.isInteger(r.costBase) || r.costBase < 0) rule('التكلفة يجب أن تكون عدداً صحيحاً غير سالب');
      return { item, qty: r.qty, costBase: r.costBase };
    });
    const wh = b.warehouse ? str(b.warehouse, 'المستودع') : 'main';
    if (!S.warehouses.some((w) => w.id === wh && w.active)) rule('المستودع غير موجود أو غير نشط: ' + wh);
    const res = ERP.openingStock(ctx(S), { date, by: u.name, ref, memo: b.memo ? String(b.memo).trim() : '', rows });
    S.warehouseStocks[wh] = S.warehouseStocks[wh] || {};
    for (const r of rows) {
      if (r.qty > 0) S.warehouseStocks[wh][r.item] = { qty: r.qty, value: r.costBase };
    }
    return { ref, total: res.total };
  } },
  'item.add': { perm: 'master', fn(S, b) {
    const code = str(b.code, 'الرمز');
    const name = str(b.name, 'اسم الصنف');
    const bc = b.barcode ? String(b.barcode).trim() : '';
    if (S.items[code]) rule('الرمز مستخدم لصنف آخر');
    if (bc && Object.keys(S.items).some((k) => S.items[k].barcode === bc)) rule('الباركود مستخدم لصنف آخر');
    S.items[code] = { code, name, barcode: bc };
    return { code };
  } },
  purchase: { perm: 'purchase', fn(S, b, u) {
    const id = nextId(S, 'PUR', 'purchase');
    return ERP.purchase(ctx(S), { id, date: b.date, party: b.party, currency: b.currency, lines: b.lines,
      discount: b.discount || '0', extra: b.extra || '0', paid: b.paid || '0', by: u.name, rates: S.rates });
  } },
  sale: { perm: 'sale', fn(S, b, u) {
    const id = nextId(S, 'SAL', 'sale');
    const sd = ERP.sale(ctx(S), { id, date: b.date, party: b.party, currency: b.currency, lines: b.lines,
      discount: b.discount || '0', paid: b.paid || '0', by: u.name });
    sd.at = new Date().toISOString();
    return sd;
  } },
  'return.sale': { perm: 'return', fn(S, b, u) {
    return ERP.saleReturn(ctx(S), { id: nextId(S, 'SRT', 'sale_return'), origin: b.origin, date: b.date,
      lines: b.lines, refund: b.refund || '0', by: u.name });
  } },
  'return.purchase': { perm: 'return', fn(S, b, u) {
    return ERP.purchaseReturn(ctx(S), { id: nextId(S, 'PRT', 'purchase_return'), origin: b.origin, date: b.date,
      lines: b.lines, refund: b.refund || '0', by: u.name });
  } },
  exchange: { perm: 'exchange', fn(S, b, u) {
    const en = ERP.exchange(ctx(S), { id: nextId(S, 'EXC', 'exchange'), date: b.date, sellCur: b.sellCur,
      sellAmount: b.sellAmount, buyCur: b.buyCur, buyAmount: b.buyAmount, by: u.name });
    return { entry: en.id };
  } },
  expense: { perm: 'expense', fn(S, b, u) {
    const en = ERP.expense(ctx(S), { id: nextId(S, 'EXP', 'expense'), date: b.date, category: b.category,
      amount: b.amount, currency: b.currency, paidNow: b.paidNow === true, payee: b.payee || '', note: b.note || '', by: u.name });
    return { entry: en.id };
  } },
  'expcat.add': { perm: 'expense', fn(S, b) {
    const c = str(b.name, 'اسم البند');
    if (S.expCats.indexOf(c) >= 0) rule('البند موجود');
    S.expCats.push(c);
    return { name: c };
  } },
  'withdraw.owner': { perm: 'owner_injection', fn(S, b, u) {
    const en = ERP.withdrawOwnerCash(ctx(S), { id: nextId(S, 'OWN', 'owner_withdrawal'), date: b.date, amount: b.amount, currency: b.currency, by: u.name });
    return { entry: en.id };
  } },
  'debt.adjust': { perm: 'settle', fn(S, b, u) {
    const r = ERP.debtAdjustment(ctx(S), { id: nextId(S, 'DADJ', 'debt_adjustment'), kind: b.kind, party: str(b.party, 'الطرف'), type: b.type,
      date: b.date, currency: b.currency, amount: b.amount, notes: b.notes || '', by: u.name });
    return { entry: r.entry.id };
  } },
  settle: { perm: 'settle', fn(S, b, u) {
    const en = ERP.settle(ctx(S), { kind: b.kind, party: b.party, id: nextSet(S), date: b.date, currency: b.currency,
      amount: b.amount, by: u.name });
    return { entry: en.id };
  } },
  inject: { perm: 'owner_injection', fn(S, b, u) {
    const en = ERP.injectCapital(ctx(S), { id: nextId(S, 'INJ', 'injection'), date: b.date, amount: b.amount, currency: b.currency, by: u.name });
    return { entry: en.id };
  } },
  count: { perm: 'close', fn(S, b, u) {
    return ERP.countCash(ctx(S), { id: nextId(S, 'CNT', 'count'), date: b.date, currency: b.currency, counted: b.counted, by: u.name });
  } },
  close: { perm: 'close', fn(S, b, u) {
    return ERP.closePeriod(ctx(S), { id: nextId(S, 'CLS', 'closure'), through: b.through, by: u.name });
  } },
  'contract.create': { perm: 'partner_create', fn(S, b) {
    const c = ERP.createContract({ id: b.id, partner: b.partner, currency: b.currency, capital: b.capital, profitPct: b.profitPct });
    c.lossPolicy = b.lossPolicy || null;
    c.partnerLossPct = b.partnerLossPct == null || b.partnerLossPct === '' ? null : b.partnerLossPct;
    c.startDate = b.startDate || ''; c.endDate = b.endDate || '';
    if (S.contracts.some((x) => x.id === c.id)) rule('رقم العقد مستخدم');
    S.contracts.push(c);
    return { id: c.id };
  } },
  'contract.activate': { perm: 'partner_activate', fn(S, b, u) {
    const i = S.contracts.findIndex((x) => x.id === String(b.id));
    if (i < 0) rule('العقد غير موجود');
    S.contracts[i] = ERP.activateContract(Object.assign({}, S.contracts[i]), { isOwner: u.role === 'owner', approvedBy: u.name });
    return { id: S.contracts[i].id };
  } },
  contribute: { perm: 'partner_money', fn(S, b, u) {
    const en = ERP.contribute(ctx(S), findContract(S, b.contract), { id: nextId(S, 'CAP', 'capital'), date: b.date, amount: b.amount, currency: b.currency, by: u.name });
    return { entry: en.id };
  } },
  'settle.partner': { perm: 'partner_money', fn(S, b, u) {
    const c = findContract(S, b.contract);
    const res = ERP.settleContract(c, { realized: b.realized === true,
      profitBase: ERP.toMinor(b.profitBase || '0', 'YER'), lossBase: ERP.toMinor(b.lossBase || '0', 'YER') });
    const en = ERP.postSettlement(ctx(S), c, res, { id: nextId(S, 'PST', 'partner_settlement'), date: b.date, by: u.name });
    return { entry: en.id, partnerProfitBase: res.partnerProfitBase, partnerLossBase: res.partnerLossBase };
  } },
  'pay.partner': { perm: 'partner_money', fn(S, b, u) {
    const en = ERP.payPartner(ctx(S), findContract(S, b.contract), { id: nextId(S, 'PAY', 'partner_payout'), date: b.date, amount: b.amount, currency: b.currency, by: u.name });
    return { entry: en.id };
  } },
};

module.exports = { OPS, nextId };
