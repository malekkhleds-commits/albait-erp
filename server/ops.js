'use strict';
// عمليات الأعمال. كل عملية تأخذ الحالة (S) وتعيد النتيجة. النواة ترمي خطأ ERP_RULE عند المخالفة.
const { ERP } = require('./store.js');

const ctx = (S) => ({ book: S.book, stock: S.stock, ledger: S.ledger, rates: S.rates });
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
  'rate.add': { perm: 'rates', fn(S, b) {
    const cur = str(b.currency, 'العملة');
    const d = str(b.date, 'التاريخ');
    const r = Number(b.rate);
    if (!(r > 0)) rule('السعر يجب أن يكون أكبر من صفر');
    if (S.rates.some((x) => x.currency === cur && x.date === d)) rule('يوجد سعر مسجل لهذه العملة في هذا التاريخ، ولا يُستبدل');
    S.rates.push({ currency: cur, date: d, rate: String(r), source: str(b.source, 'المصدر') });
    return { currency: cur, date: d, rate: String(r) };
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
