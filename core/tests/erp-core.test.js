'use strict';
const assert = require('assert');
const C = require('../lib/erp-core.js');

let n = 0;
function check(name, fn) {
  fn();
  n++;
  console.log('PASS ' + name);
}
function throwsRule(fn, part) {
  let err = null;
  try { fn(); } catch (e) { err = e; }
  assert.ok(err, 'expected a rule error');
  assert.strictEqual(err.code, 'ERP_RULE');
  if (part) assert.ok(err.message.includes(part), 'message was: ' + err.message);
}

const RATES = [
  { currency: 'SAR', date: '2026-12-01', rate: 400, source: 'owner-manual' },
  { currency: 'SAR', date: '2026-12-05', rate: 410, source: 'owner-manual' },
];
function fund(c) {
  C.injectCapital(c, { id: 'INJ-S', date: '2026-12-01', amount: '100000', currency: 'SAR' });
  C.injectCapital(c, { id: 'INJ-Y', date: '2026-12-01', amount: '100000000', currency: 'YER' });
  return c;
}
function ctx() {
  return fund({ book: C.createBook(), stock: C.createStock(), ledger: { moves: [] }, rates: RATES });
}

// ---- المبالغ والعملات ----
check('money parses into minor units with per-currency decimals', () => {
  assert.strictEqual(C.toMinor('12.5', 'SAR'), 1250);
  assert.strictEqual(C.toMinor('1000', 'YER'), 1000);
  assert.strictEqual(C.toMinor('1.125', 'OMR'), 1125);
  assert.strictEqual(C.fromMinor(1125, 'OMR'), '1.125');
});
check('YER has no fractions and bad amounts are refused', () => {
  throwsRule(() => C.toMinor('1000.5', 'YER'));
  throwsRule(() => C.toMinor('-5', 'SAR'));
  throwsRule(() => C.toMinor('abc', 'SAR'));
  throwsRule(() => C.toMinor('1', 'EUR'), 'عملة غير معتمدة');
});

// ---- سعر الصرف: لا افتراض ولا تقريب من يوم آخر ----
check('missing exchange rate for the exact date blocks the operation', () => {
  throwsRule(() => C.rateFor(RATES, 'SAR', '2026-12-02'), 'لا يُستخدم سعر يوم آخر');
  throwsRule(() => C.rateFor([{ currency: 'USD', date: '2026-12-01', rate: 3700, source: 'x' }], 'SAR', '2026-12-01'));
});
check('rate without a source is refused', () => {
  throwsRule(() => C.rateFor([{ currency: 'SAR', date: '2026-12-01', rate: 400 }], 'SAR', '2026-12-01'), 'بلا مصدر');
});

// ---- القيد المزدوج ----
check('unbalanced entry is refused', () => {
  const b = C.createBook();
  throwsRule(() => C.commit(b, { ref: 'T1', date: '2026-12-01' }, [
    { account: 'a', side: 'dr', baseMinor: 100 },
    { account: 'b', side: 'cr', baseMinor: 90 },
  ]), 'غير متوازن');
});
check('the same document cannot post twice', () => {
  const c = ctx();
  C.purchase(c, { id: 'P1', date: '2026-12-01', party: 's1', currency: 'YER', lines: [{ item: 'A', qty: 1, unitPrice: '100' }], paid: '100' });
  throwsRule(() => C.purchase(c, { id: 'P1', date: '2026-12-01', party: 's1', currency: 'YER', lines: [{ item: 'A', qty: 1, unitPrice: '100' }] }), 'تكرار');
});
check('posted entries are frozen and reversal keeps the original', () => {
  const c = ctx();
  const doc = C.purchase(c, { id: 'P2', date: '2026-12-01', party: 's1', currency: 'YER', lines: [{ item: 'A', qty: 2, unitPrice: '50' }], paid: '100' });
  const e = c.book.entries.find((x) => x.id === doc.entry);
  assert.throws(() => { e.lines[0].baseMinor = 1; }, TypeError);
  const r = C.reverse(c.book, e.id, { date: '2026-12-02', reason: 'خطأ إدخال' });
  assert.strictEqual(c.book.entries.at(-1).id, r.id);
  assert.strictEqual(r.reversalOf, e.id);
  assert.ok(C.trialBalance(c.book).balanced);
  throwsRule(() => C.reverse(c.book, e.id, { date: '2026-12-02', reason: 'مرة ثانية' }), 'مُعكوس من قبل');
});

// ---- المتوسط المرجح ----
check('weighted average cost: 10@1000 + 10@2000, issue 4 costs 600', () => {
  const s = C.createStock();
  C.receive(s, 'A', 10, 1000);
  C.receive(s, 'A', 10, 2000);
  assert.strictEqual(C.issue(s, 'A', 4), 600);
  assert.deepStrictEqual(s.A, { qty: 16, value: 2400 });
});
check('issuing more than stock is refused and stock is untouched', () => {
  const s = C.createStock();
  C.receive(s, 'A', 3, 300);
  throwsRule(() => C.issue(s, 'A', 4), 'غير متوفرة');
  assert.deepStrictEqual(s.A, { qty: 3, value: 300 });
});

// ---- الشراء ----
check('SAR purchase with discount and freight: cost, split payment, balanced journal', () => {
  const c = ctx();
  const doc = C.purchase(c, {
    id: 'P10', date: '2026-12-01', party: 'sup1', currency: 'SAR',
    lines: [{ item: 'A', qty: 2, unitPrice: '10.00' }, { item: 'B', qty: 1, unitPrice: '5.00' }],
    discount: '1.00', extra: '0.50', paid: '10.00',
  });
  // الصافي 24.50 ريال × 400 = 9800 ريال يمني. المدفوع 10 ريال = 4000. المتبقي 5800.
  assert.strictEqual(doc.totalBase, 9800);
  assert.strictEqual(doc.paidBase, 4000);
  assert.strictEqual(doc.restBase, 5800);
  assert.strictEqual(doc.restMinor, 1450);
  // توزيع الإجمالي بنسبة قيمة الأسطر: 2000 و500 من 2500
  assert.deepStrictEqual(doc.lines.map((l) => l.costBase), [7840, 1960]);
  assert.strictEqual(c.stock.A.value + c.stock.B.value, 9800);
  assert.ok(C.trialBalance(c.book).balanced);
  assert.strictEqual(c.ledger.moves[0].key, 'AP:sup1');
  assert.strictEqual(c.ledger.moves[0].amount, 1450);
});
check('a purchase on a date with no rate is blocked and nothing changes', () => {
  const c = ctx();
  const before = c.book.entries.length;
  throwsRule(() => C.purchase(c, { id: 'P11', date: '2026-12-02', party: 's', currency: 'SAR',
    lines: [{ item: 'A', qty: 1, unitPrice: '10' }] }), 'لا يوجد سعر صرف');
  assert.strictEqual(c.book.entries.length, before);
  assert.deepStrictEqual(c.stock, {});
});

// ---- البيع ----
check('sale takes cost from stock, posts revenue and COGS, and leaves AR in SAR', () => {
  const c = ctx();
  C.purchase(c, { id: 'P20', date: '2026-12-01', party: 's', currency: 'SAR',
    lines: [{ item: 'A', qty: 2, unitPrice: '10.00' }], paid: '20.00' });
  // المخزون: 2 قطعة بقيمة 8000 (20 ريال × 400)
  const doc = C.sale(c, { id: 'S1', date: '2026-12-01', party: 'cust1', currency: 'SAR',
    lines: [{ item: 'A', qty: 1, unitPrice: '30.00' }], paid: '0' });
  assert.strictEqual(doc.totalBase, 12000);
  assert.strictEqual(doc.cogsBase, 4000);
  assert.strictEqual(doc.grossProfitBase, 8000);
  assert.strictEqual(c.stock.A.qty, 1);
  assert.strictEqual(c.stock.A.value, 4000);
  assert.ok(C.trialBalance(c.book).balanced);
  assert.strictEqual(C.balance(c.ledger, 'AR:cust1', 'SAR'), 3000);
});
check('selling more than stock is blocked and no journal entry is written', () => {
  const c = ctx();
  C.purchase(c, { id: 'P21', date: '2026-12-01', party: 's', currency: 'YER',
    lines: [{ item: 'A', qty: 1, unitPrice: '100' }], paid: '100' });
  const before = c.book.entries.length;
  throwsRule(() => C.sale(c, { id: 'S2', date: '2026-12-01', party: 'x', currency: 'YER',
    lines: [{ item: 'A', qty: 2, unitPrice: '150' }] }), 'غير متوفرة');
  assert.strictEqual(c.book.entries.length, before);
  assert.strictEqual(c.stock.A.qty, 1);
});

// ---- الذمم والتسديد وفرق الصرف ----
check('customer cannot be overpaid in the same currency', () => {
  const c = ctx();
  C.purchase(c, { id: 'P30', date: '2026-12-01', party: 's', currency: 'SAR',
    lines: [{ item: 'A', qty: 1, unitPrice: '50' }], paid: '50' });
  C.sale(c, { id: 'S30', date: '2026-12-01', party: 'cust', currency: 'SAR',
    lines: [{ item: 'A', qty: 1, unitPrice: '60' }] });
  throwsRule(() => C.settle(c, { kind: 'AR', party: 'cust', id: 'R1', date: '2026-12-01', currency: 'SAR', amount: '61' }), 'أكبر من الرصيد');
  C.settle(c, { kind: 'AR', party: 'cust', id: 'R2', date: '2026-12-01', currency: 'SAR', amount: '60' });
  assert.strictEqual(C.balance(c.ledger, 'AR:cust', 'SAR'), 0);
  assert.ok(C.trialBalance(c.book).balanced);
});
check('receipt at a different rate posts the exchange difference to fx.gain', () => {
  const c = ctx();
  C.purchase(c, { id: 'P31', date: '2026-12-01', party: 's', currency: 'SAR',
    lines: [{ item: 'A', qty: 1, unitPrice: '50' }], paid: '50' });
  C.sale(c, { id: 'S31', date: '2026-12-01', party: 'cust', currency: 'SAR',
    lines: [{ item: 'A', qty: 1, unitPrice: '60' }] }); // مستحق 60 ريال = 24000 يمني
  C.settle(c, { kind: 'AR', party: 'cust', id: 'R3', date: '2026-12-05', currency: 'SAR', amount: '60' }); // 60 × 410 = 24600
  const tb = C.trialBalance(c.book);
  assert.strictEqual(tb.accounts['fx.gain'], -600); // دائن 600 يمني فرق لصالح المحل
  assert.ok(tb.balanced);
  assert.strictEqual(tb.accounts['ar:cust'] || 0, 0);
});
check('supplier payment in SAR settles the payable and keeps the books balanced', () => {
  const c = ctx();
  C.purchase(c, { id: 'P40', date: '2026-12-01', party: 'sup', currency: 'SAR',
    lines: [{ item: 'A', qty: 1, unitPrice: '50' }], paid: '0' });
  assert.strictEqual(C.balance(c.ledger, 'AP:sup', 'SAR'), 5000);
  C.settle(c, { kind: 'AP', party: 'sup', id: 'PAY1', date: '2026-12-01', currency: 'SAR', amount: '50' });
  assert.strictEqual(C.balance(c.ledger, 'AP:sup', 'SAR'), 0);
  assert.ok(C.trialBalance(c.book).balanced);
});

// ---- الشراكات ----
check('contract cannot be activated without owner approval and a loss policy', () => {
  const d = C.createContract({ id: 'K1', partner: 'شريك أ', currency: 'YER', capital: '5000000', profitPct: 30 });
  throwsRule(() => C.activateContract({ ...d, lossPolicy: 'share_by_pct', partnerLossPct: 40 }, { isOwner: false }), 'وحده');
  throwsRule(() => C.activateContract(d, { isOwner: true }), 'سياسة الخسارة');
  const a = C.activateContract({ ...d, lossPolicy: 'share_by_pct', partnerLossPct: 40 }, { isOwner: true });
  assert.strictEqual(a.status, 'active');
});
check('guaranteed fixed profit is refused at creation', () => {
  throwsRule(() => C.createContract({ id: 'K2', partner: 'p', currency: 'YER', capital: '1000', profitPct: 20, guaranteedAmount: '500' }), 'ضمان ربح');
});
check('partner gets a percentage of realized profit and loss only', () => {
  const d = C.createContract({ id: 'K3', partner: 'شريك ب', currency: 'YER', capital: '5000000', profitPct: 30 });
  const a = C.activateContract({ ...d, lossPolicy: 'share_by_pct', partnerLossPct: 40 }, { isOwner: true });
  const s = C.settleContract(a, { realized: true, profitBase: 1000000 });
  assert.strictEqual(s.partnerProfitBase, 300000);
  const l = C.settleContract(a, { realized: true, lossBase: 100000 });
  assert.strictEqual(l.partnerLossBase, 40000);
  assert.strictEqual(l.companyLossBase, 60000);
  throwsRule(() => C.settleContract(a, { realized: false, profitBase: 1000 }), 'غير محققة');
});
check('capital-absorbs loss rule is not invented: settlement is refused', () => {
  const d = C.createContract({ id: 'K4', partner: 'p', currency: 'YER', capital: '1000', profitPct: 10 });
  const a = C.activateContract({ ...d, lossPolicy: 'capital_absorbs', partnerLossPct: 50 }, { isOwner: true });
  throwsRule(() => C.settleContract(a, { realized: true, lossBase: 100 }), 'تحتاج قرار المالك');
});


// ---- المرتجعات والصرف والشراكات (الجولة 2) ----
const SRATES = [
  { currency: 'SAR', date: '2026-12-01', rate: 400, source: 'owner-manual' },
  { currency: 'SAR', date: '2026-12-05', rate: 410, source: 'owner-manual' },
  { currency: 'USD', date: '2026-12-05', rate: 3700, source: 'owner-manual' },
  { currency: 'SAR', date: '2026-12-06', rate: 410, source: 'owner-manual' },
];
function sctx() { return fund({ book: C.createBook(), stock: C.createStock(), ledger: { moves: [] }, rates: SRATES }); }

check('merged duplicate item rows inside one invoice', () => {
  const c = sctx();
  const d = C.purchase(c, { id: 'PM', date: '2026-12-01', party: 's', currency: 'YER', lines: [
    { item: 'A', qty: 1, unitPrice: '100' }, { item: 'A', qty: 2, unitPrice: '100' }], paid: '300' });
  assert.strictEqual(d.lines.length, 1); assert.strictEqual(d.lines[0].qty, 3);
});
check('sale return at historical price and cost: revenue, AR and stock restored exactly', () => {
  const c = sctx();
  C.purchase(c, { id: 'P1', date: '2026-12-01', party: 's', currency: 'SAR', lines: [{ item: 'A', qty: 2, unitPrice: '10.00' }], paid: '20.00' });
  // مخزون: 2 بقيمة 8000
  C.sale(c, { id: 'S1', date: '2026-12-01', party: 'cu', currency: 'SAR', lines: [{ item: 'A', qty: 2, unitPrice: '30.00' }] });
  // مبيع 2 بـ 60 ريال = 24000 يمني، تكلفة 8000، الذمة 60 ريال
  assert.strictEqual(c.stock.A.qty, 0); assert.strictEqual(c.stock.A.value, 0);
  const r = C.saleReturn(c, { id: 'R1', origin: 'S1', date: '2026-12-01', lines: [{ item: 'A', qty: 1 }], refund: '0' });
  assert.strictEqual(r.valueMinor, 3000);          // 30 ريال
  assert.strictEqual(r.revenueBase, 12000);
  assert.strictEqual(c.stock.A.qty, 1); assert.strictEqual(c.stock.A.value, 4000);
  assert.strictEqual(C.balance(c.ledger, 'AR:cu', 'SAR'), 3000);
  assert.ok(C.trialBalance(c.book).balanced);
  // الإرجاع الثاني بالمتبقي يُسوّى بالباقي تماماً
  const r2 = C.saleReturn(c, { id: 'R2', origin: 'S1', date: '2026-12-01', lines: [{ item: 'A', qty: 1 }], refund: '0' });
  assert.strictEqual(r2.revenueBase, 12000); assert.strictEqual(c.stock.A.value, 8000);
  assert.strictEqual(C.balance(c.ledger, 'AR:cu', 'SAR'), 0);
  throwsRule(() => C.saleReturn(c, { id: 'R3', origin: 'S1', date: '2026-12-01', lines: [{ item: 'A', qty: 1 }] }), 'المتبقي');
});
check('sale return with cash refund at a new rate books the difference to fx', () => {
  const c = sctx();
  C.purchase(c, { id: 'P2', date: '2026-12-01', party: 's', currency: 'SAR', lines: [{ item: 'A', qty: 1, unitPrice: '10.00' }], paid: '10.00' });
  C.sale(c, { id: 'S2', date: '2026-12-01', party: 'cu2', currency: 'SAR', lines: [{ item: 'A', qty: 1, unitPrice: '30.00' }], paid: '30.00' });
  // مدفوع نقداً 12000 يمني. استرداد 30 ريال على سعر 410 = 12300 (خسارة صرف 300)
  const r = C.saleReturn(c, { id: 'R4', origin: 'S2', date: '2026-12-05', lines: [{ item: 'A', qty: 1 }], refund: '30' });
  assert.strictEqual(r.refundMinor, 3000);
  assert.strictEqual(C.accountBal(c.book, 'fx.loss'), 300);
  assert.ok(C.trialBalance(c.book).balanced);
});
check('purchase return: supplier credit reduced and stock removed at original cost', () => {
  const c = sctx();
  C.purchase(c, { id: 'P3', date: '2026-12-01', party: 'sup', currency: 'SAR', lines: [{ item: 'A', qty: 2, unitPrice: '10.00' }], paid: '0' });
  // AP 20 ريال = 8000 يمني
  const r = C.purchaseReturn(c, { id: 'PR1', origin: 'P3', date: '2026-12-05', lines: [{ item: 'A', qty: 1 }], refund: '0' });
  assert.strictEqual(r.valueMinor, 1000);          // 10 ريال
  assert.strictEqual(C.balance(c.ledger, 'AP:sup', 'SAR'), 1000);
  assert.strictEqual(c.stock.A.qty, 1); assert.strictEqual(c.stock.A.value, 4000);
  assert.ok(C.trialBalance(c.book).balanced);
});
check('purchase return refused when the stock was already sold', () => {
  const c = sctx();
  C.purchase(c, { id: 'P4', date: '2026-12-01', party: 'sup', currency: 'YER', lines: [{ item: 'A', qty: 2, unitPrice: '100' }], paid: '200' });
  C.sale(c, { id: 'S4', date: '2026-12-01', party: 'x', currency: 'YER', lines: [{ item: 'A', qty: 2, unitPrice: '150' }] });
  throwsRule(() => C.purchaseReturn(c, { id: 'PR2', origin: 'P4', date: '2026-12-01', lines: [{ item: 'A', qty: 1 }], refund: '100' }), 'لا يكفي');
});
check('currency exchange records both sides and the difference', () => {
  const c = sctx();
  C.purchase(c, { id: 'P5', date: '2026-12-01', party: 's', currency: 'YER', lines: [{ item: 'A', qty: 1, unitPrice: '1000' }], paid: '1000' });
  // 20 ريال سعودي (8000 يمني بسعر 400) مقابل 7900 يمني فعلياً: خسارة 100
  C.exchange(c, { id: 'E1', date: '2026-12-01', sellCur: 'SAR', sellAmount: '20', buyCur: 'YER', buyAmount: '7900' });
  assert.strictEqual(C.accountBal(c.book, 'fx.loss'), 100);
  assert.ok(C.trialBalance(c.book).balanced);
  throwsRule(() => C.exchange(c, { id: 'E2', date: '2026-12-01', sellCur: 'SAR', sellAmount: '1', buyCur: 'SAR', buyAmount: '1' }), 'تختلفا');
  throwsRule(() => C.exchange(c, { id: 'E3', date: '2026-12-02', sellCur: 'SAR', sellAmount: '1', buyCur: 'YER', buyAmount: '400' }), 'لا يوجد سعر');
});
check('partner: contribution, settlement posting and payout limited to what is owed', () => {
  const c = sctx();
  let k = C.createContract({ id: 'K9', partner: 'ش', currency: 'YER', capital: '1000000', profitPct: 30 });
  k = C.activateContract({ ...k, lossPolicy: 'share_by_pct', partnerLossPct: 40 }, { isOwner: true });
  C.contribute(c, k, { id: 'CAP1', date: '2026-12-01', amount: '1000000', currency: 'YER' });
  assert.strictEqual(C.accountBal(c.book, 'partner_capital:K9'), -1000000);
  const res = C.settleContract(k, { realized: true, profitBase: 1000000 });
  C.postSettlement(c, k, res, { id: 'ST1', date: '2026-12-31' });
  assert.strictEqual(C.accountBal(c.book, 'partner_payable:K9'), -300000);
  throwsRule(() => C.payPartner(c, k, { id: 'PY0', date: '2026-12-31', amount: '300001', currency: 'YER' }), 'أكبر من نصيب');
  C.payPartner(c, k, { id: 'PY1', date: '2026-12-31', amount: '300000', currency: 'YER' });
  assert.strictEqual(C.accountBal(c.book, 'partner_payable:K9'), 0);
  assert.ok(C.trialBalance(c.book).balanced);
});

// ---- الجولة 3: الصندوق السالب، رأس مال المالك، المصاريف ----
check('cash cannot go negative: purchase paid from an empty cash box is refused', () => {
  const c = { book: C.createBook(), stock: C.createStock(), ledger: { moves: [] }, rates: RATES };
  throwsRule(() => C.purchase(c, { id: 'NC1', date: '2026-12-01', party: 's', currency: 'SAR',
    lines: [{ item: 'A', qty: 1, unitPrice: '10' }], paid: '10' }), 'لا يكفي');
  assert.strictEqual(C.cashBal(c.book, 'SAR'), 0);
});
check('owner injection puts cash in and credits owner capital', () => {
  const c = { book: C.createBook(), stock: C.createStock(), ledger: { moves: [] }, rates: RATES };
  C.injectCapital(c, { id: 'I1', date: '2026-12-01', amount: '500', currency: 'SAR' });
  assert.strictEqual(C.cashBal(c.book, 'SAR'), 50000);
  assert.strictEqual(C.accountBal(c.book, 'owner_capital'), -200000);
  assert.ok(C.trialBalance(c.book).balanced);
  throwsRule(() => C.injectCapital(c, { id: 'I1', date: '2026-12-01', amount: '1', currency: 'SAR' }), 'تكرار');
});
check('AP settlement and sale refund are limited by cash on hand', () => {
  const c = { book: C.createBook(), stock: C.createStock(), ledger: { moves: [] }, rates: RATES };
  C.injectCapital(c, { id: 'I2', date: '2026-12-01', amount: '20', currency: 'SAR' });
  C.purchase(c, { id: 'P90', date: '2026-12-01', party: 'sup', currency: 'SAR', lines: [{ item: 'A', qty: 1, unitPrice: '50' }], paid: '0' });
  throwsRule(() => C.settle(c, { kind: 'AP', party: 'sup', id: 'PAY9', date: '2026-12-01', currency: 'SAR', amount: '50' }), 'لا يكفي');
  C.settle(c, { kind: 'AP', party: 'sup', id: 'PAY10', date: '2026-12-01', currency: 'SAR', amount: '20' });
  assert.strictEqual(C.cashBal(c.book, 'SAR'), 0);
  assert.strictEqual(C.balance(c.ledger, 'AP:sup', 'SAR'), 3000);
});
check('expense paid now reduces cash; expense on credit creates a payable instead', () => {
  const c = sctx();
  const cash0 = C.cashBal(c.book, 'SAR');
  C.expense(c, { id: 'X1', date: '2026-12-01', category: 'كهرباء', amount: '10', currency: 'SAR', paidNow: true });
  assert.strictEqual(C.cashBal(c.book, 'SAR'), cash0 - 1000);
  assert.strictEqual(C.accountBal(c.book, 'expense:كهرباء'), 4000);
  C.expense(c, { id: 'X2', date: '2026-12-01', category: 'نقل', amount: '5', currency: 'SAR', paidNow: false, payee: 'شركة نقل' });
  assert.strictEqual(C.cashBal(c.book, 'SAR'), cash0 - 1000);
  assert.strictEqual(C.balance(c.ledger, 'AP:شركة نقل', 'SAR'), 500);
  throwsRule(() => C.expense(c, { id: 'X3', date: '2026-12-01', category: 'x', amount: '1', currency: 'SAR', paidNow: false }), 'الجهة');
  assert.ok(C.trialBalance(c.book).balanced);
});

// ---- الجولة 4: الجرد والإقفال ----
check('cash count: shortage and surplus are posted, not silently adjusted', () => {
  const c = { book: C.createBook(), stock: C.createStock(), ledger: { moves: [] }, rates: RATES };
  C.injectCapital(c, { id: 'I9', date: '2026-12-01', amount: '1000', currency: 'SAR' });
  const r1 = C.countCash(c, { id: 'CNT1', date: '2026-12-01', currency: 'SAR', counted: '950' });
  assert.strictEqual(r1.diffMinor, -5000);
  assert.strictEqual(C.accountBal(c.book, 'cash_short'), 20000);      // 50 ريال × 400
  assert.strictEqual(C.cashBal(c.book, 'SAR'), 95000);
  const r2 = C.countCash(c, { id: 'CNT2', date: '2026-12-01', currency: 'SAR', counted: '960' });
  assert.strictEqual(r2.diffMinor, 1000);
  assert.strictEqual(C.accountBal(c.book, 'cash_over'), -4000);
  assert.ok(C.trialBalance(c.book).balanced);
  const r3 = C.countCash(c, { id: 'CNT3', date: '2026-12-01', currency: 'SAR', counted: '960' });
  assert.strictEqual(r3.entry, null);                                  // لا فرق = لا قيد
});
check('period closing: backdated postings refused, closing moves forward only', () => {
  const c = sctx();
  C.countCash(c, { id: 'CNT-A', date: '2026-12-05', currency: 'SAR', counted: String(C.cashBal(c.book, 'SAR') / 100) });
  C.countCash(c, { id: 'CNT-Y', date: '2026-12-05', currency: 'YER', counted: String(C.cashBal(c.book, 'YER')) });
  C.closePeriod(c, { id: 'CL1', through: '2026-12-05' });
  throwsRule(() => C.expense(c, { id: 'XB', date: '2026-12-01', category: 'نقل', amount: '1', currency: 'SAR', paidNow: true }), 'مُقفلة');
  throwsRule(() => C.injectCapital(c, { id: 'IB', date: '2026-12-01', amount: '1', currency: 'SAR' }), 'مُقفلة');
  C.expense(c, { id: 'XA', date: '2026-12-06', category: 'نقل', amount: '1', currency: 'SAR', paidNow: true });
  throwsRule(() => C.closePeriod(c, { id: 'CL2', through: '2026-12-05' }), 'للأمام فقط');
  throwsRule(() => C.reverse(c.book, c.book.entries.find((e) => e.date === '2026-12-01').id, { date: '2026-12-01', reason: 'x' }), 'مُقفلة');
});
check('closing needs a cash count for every currency that has cash', () => {
  const c = sctx();
  throwsRule(() => C.closePeriod(c, { id: 'CL0', through: '2026-12-05' }), 'لا يمكن الإقفال');
});

/* ---------- الرصيد الافتتاحي للأصناف ---------- */
function ictx() { return { book: C.createBook(), stock: C.createStock() }; }
check('opening stock posts one balanced entry and sets quantity and value', () => {
  const c = ictx();
  C.openingStock(c, { date: '2026-12-01', ref: 'OPEN-1', rows: [{ item: 'A', qty: 10, costBase: 5000 }, { item: 'B', qty: 2, costBase: 300 }] });
  assert.strictEqual(c.book.entries.length, 1);
  const tb = C.trialBalance(c.book);
  assert.ok(tb.balanced);
  assert.strictEqual(tb.accounts.inventory, 5300);
  assert.strictEqual(tb.accounts.opening_balance, -5300);
  assert.deepStrictEqual(c.stock.A, { qty: 10, value: 5000 });
  assert.deepStrictEqual(c.stock.B, { qty: 2, value: 300 });
});
check('opening stock adds to existing stock by weighted average and keeps old balance', () => {
  const c = ictx();
  C.receive(c.stock, 'A', 4, 400);
  C.openingStock(c, { date: '2026-12-01', ref: 'OPEN-2', rows: [{ item: 'A', qty: 6, costBase: 600 }] });
  assert.deepStrictEqual(c.stock.A, { qty: 10, value: 1000 });
});
check('quantity without cost adds stock with no journal entry', () => {
  const c = ictx();
  const r = C.openingStock(c, { date: '2026-12-01', ref: 'OPEN-3', rows: [{ item: 'Z', qty: 7, costBase: 0 }] });
  assert.strictEqual(r.entry, null);
  assert.strictEqual(c.book.entries.length, 0);
  assert.deepStrictEqual(c.stock.Z, { qty: 7, value: 0 });
});
check('a bad row leaves books and stock untouched', () => {
  const c = ictx();
  C.receive(c.stock, 'A', 1, 100);
  const before = JSON.stringify([c.book.entries.length, c.stock]);
  throwsRule(() => C.openingStock(c, { date: '2026-12-01', ref: 'OPEN-4', rows: [{ item: 'A', qty: 2, costBase: 200 }, { item: 'B', qty: 1.5, costBase: 10 }] }), 'عدداً صحيحاً');
  throwsRule(() => C.openingStock(c, { date: '2026-12-01', ref: 'OPEN-5', rows: [{ item: 'C', qty: 0, costBase: 50 }] }), 'كميته صفر');
  assert.strictEqual(JSON.stringify([c.book.entries.length, c.stock]), before);
});
check('opening stock refuses a closed period and a reused reference without changing stock', () => {
  const c = ictx();
  C.openingStock(c, { date: '2026-12-01', ref: 'OPEN-6', rows: [{ item: 'A', qty: 1, costBase: 100 }] });
  c.book.closedThrough = '2026-12-05';
  throwsRule(() => C.openingStock(c, { date: '2026-12-02', ref: 'OPEN-7', rows: [{ item: 'A', qty: 5, costBase: 500 }] }), 'مُقفلة');
  throwsRule(() => C.openingStock(c, { date: '2026-12-09', ref: 'OPEN-6', rows: [{ item: 'A', qty: 5, costBase: 500 }] }), 'تكرار');
  assert.deepStrictEqual(c.stock.A, { qty: 1, value: 100 });
});
// ---- حركة أخرى على الذمم (بلا نقد) ----
check('other movement: customer charge raises the receivable, posts dr AR / cr income, cash untouched', () => {
  const c = ctx();
  const cashBefore = C.trialBalance(c.book).accounts['cash.SAR'] || 0;
  const r = C.debtAdjustment(c, { id: 'ADJ-1', kind: 'AR', party: 'cust2', type: 'charge', date: '2026-12-01', currency: 'SAR', amount: '50' });
  assert.strictEqual(r.entry.lines.length, 2);
  assert.strictEqual(C.balance(c.ledger, 'AR:cust2', 'SAR'), 5000);
  assert.strictEqual(C.baseBalance(c.ledger, 'AR:cust2', 'SAR'), 20000);
  const tb = C.trialBalance(c.book);
  assert.strictEqual(tb.balanced, true);
  assert.strictEqual(tb.accounts['ar:cust2'], 20000);
  assert.strictEqual(tb.accounts['debt_adj_income'], -20000);
  assert.strictEqual(tb.accounts['cash.SAR'] || 0, cashBefore, 'cash must not move');
});
check('other movement: customer discount lowers the receivable by its historical base, dr expense / cr AR', () => {
  const c = ctx();
  C.debtAdjustment(c, { id: 'ADJ-1', kind: 'AR', party: 'cust2', type: 'charge', date: '2026-12-01', currency: 'SAR', amount: '50' });
  C.debtAdjustment(c, { id: 'ADJ-2', kind: 'AR', party: 'cust2', type: 'discount', date: '2026-12-05', currency: 'SAR', amount: '20' });
  assert.strictEqual(C.balance(c.ledger, 'AR:cust2', 'SAR'), 3000);
  assert.strictEqual(C.baseBalance(c.ledger, 'AR:cust2', 'SAR'), 12000, 'base carried at the charge rate (20000 x 20/50)');
  const tb = C.trialBalance(c.book);
  assert.strictEqual(tb.balanced, true);
  assert.strictEqual(tb.accounts['ar:cust2'], 12000, 'journal and sub-ledger agree in base');
  assert.strictEqual(tb.accounts['debt_adj_expense'], 8000, 'discount expense at the carried base, no FX gain');
  assert.strictEqual(tb.accounts['fx.gain'] || 0, 0);
});
check('other movement: write-off of the remaining balance clears the account exactly', () => {
  const c = ctx();
  C.debtAdjustment(c, { id: 'ADJ-1', kind: 'AR', party: 'cust2', type: 'charge', date: '2026-12-01', currency: 'SAR', amount: '50' });
  C.debtAdjustment(c, { id: 'ADJ-2', kind: 'AR', party: 'cust2', type: 'writeoff', date: '2026-12-05', currency: 'SAR', amount: '50' });
  assert.strictEqual(C.balance(c.ledger, 'AR:cust2', 'SAR'), 0);
  assert.strictEqual(C.baseBalance(c.ledger, 'AR:cust2', 'SAR'), 0);
  assert.strictEqual(C.trialBalance(c.book).accounts['ar:cust2'] || 0, 0);
});
check('other movement: a decrease above the balance is refused and changes nothing', () => {
  const c = ctx();
  C.debtAdjustment(c, { id: 'ADJ-1', kind: 'AR', party: 'cust2', type: 'charge', date: '2026-12-01', currency: 'SAR', amount: '50' });
  const before = c.book.entries.length;
  throwsRule(() => C.debtAdjustment(c, { id: 'ADJ-2', kind: 'AR', party: 'cust2', type: 'discount', date: '2026-12-01', currency: 'SAR', amount: '51' }), 'أكبر من الرصيد');
  assert.strictEqual(c.book.entries.length, before);
  assert.strictEqual(C.balance(c.ledger, 'AR:cust2', 'SAR'), 5000);
});
check('other movement: supplier charge raises the payable; supplier discount lowers it, with correct sides', () => {
  const c = ctx();
  C.debtAdjustment(c, { id: 'ADJ-3', kind: 'AP', party: 'sup2', type: 'charge', date: '2026-12-01', currency: 'SAR', amount: '10' });
  let tb = C.trialBalance(c.book);
  assert.strictEqual(C.balance(c.ledger, 'AP:sup2', 'SAR'), 1000);
  assert.strictEqual(tb.accounts['ap:sup2'], -4000, 'payable is a credit');
  assert.strictEqual(tb.accounts['debt_adj_expense'], 4000);
  C.debtAdjustment(c, { id: 'ADJ-4', kind: 'AP', party: 'sup2', type: 'discount', date: '2026-12-01', currency: 'SAR', amount: '4' });
  tb = C.trialBalance(c.book);
  assert.strictEqual(C.balance(c.ledger, 'AP:sup2', 'SAR'), 600);
  assert.strictEqual(tb.accounts['ap:sup2'], -2400, 'remaining payable matches sub-ledger base');
  assert.strictEqual(tb.accounts['debt_adj_income'], -1600);
  assert.strictEqual(tb.balanced, true);
});
check('other movement: a type not valid for that party kind is refused (no supplier write-off)', () => {
  const c = ctx();
  throwsRule(() => C.debtAdjustment(c, { id: 'ADJ-5', kind: 'AP', party: 'sup2', type: 'writeoff', date: '2026-12-01', currency: 'SAR', amount: '1' }), 'غير معرّف');
});
check('other movement: a reused id posts nothing a second time (double submit is safe)', () => {
  const c = ctx();
  C.debtAdjustment(c, { id: 'ADJ-9', kind: 'AR', party: 'cust2', type: 'charge', date: '2026-12-01', currency: 'SAR', amount: '50' });
  const moves = c.ledger.moves.length, entries = c.book.entries.length;
  throwsRule(() => C.debtAdjustment(c, { id: 'ADJ-9', kind: 'AR', party: 'cust2', type: 'charge', date: '2026-12-01', currency: 'SAR', amount: '50' }), 'تكرار');
  assert.strictEqual(c.ledger.moves.length, moves);
  assert.strictEqual(c.book.entries.length, entries);
  assert.strictEqual(C.balance(c.ledger, 'AR:cust2', 'SAR'), 5000);
});
check('other movement: a closed period and a currency without a rate are refused', () => {
  const c = ctx();
  C.debtAdjustment(c, { id: 'ADJ-1', kind: 'AR', party: 'cust2', type: 'charge', date: '2026-12-01', currency: 'SAR', amount: '50' });
  c.book.closedThrough = '2026-12-03';
  throwsRule(() => C.debtAdjustment(c, { id: 'ADJ-2', kind: 'AR', party: 'cust2', type: 'discount', date: '2026-12-01', currency: 'SAR', amount: '5' }), 'مُقفلة');
  c.book.closedThrough = null;
  throwsRule(() => C.debtAdjustment(c, { id: 'ADJ-3', kind: 'AR', party: 'cust2', type: 'discount', date: '2026-12-09', currency: 'SAR', amount: '5' }), 'لا يوجد سعر صرف');
  assert.strictEqual(C.balance(c.ledger, 'AR:cust2', 'SAR'), 5000);
});
check('other movement: settlement still works after an adjustment, and balances stay consistent', () => {
  const c = ctx();
  C.debtAdjustment(c, { id: 'ADJ-1', kind: 'AR', party: 'cust2', type: 'charge', date: '2026-12-01', currency: 'SAR', amount: '50' });
  C.settle(c, { kind: 'AR', party: 'cust2', id: 'SET-X', date: '2026-12-01', currency: 'SAR', amount: '20' });
  assert.strictEqual(C.balance(c.ledger, 'AR:cust2', 'SAR'), 3000);
  assert.strictEqual(C.trialBalance(c.book).balanced, true);
  assert.strictEqual(C.baseBalance(c.ledger, 'AR:cust2', 'SAR'), C.trialBalance(c.book).accounts['ar:cust2']);
});
// ---- نوع الفاتورة (نقدية / آجلة) وحالة السداد ----
function stocked(c, qty = 10) {
  for (const d of ['2026-12-02', '2026-12-03']) c.rates.push({ currency: 'SAR', date: d, rate: 400, source: 'owner-manual' });
  C.purchase(c, { id: 'PT-' + Math.random().toString(36).slice(2), date: '2026-12-01', party: 's', currency: 'SAR',
    lines: [{ item: 'A', qty, unitPrice: '10.00' }], paid: String(10 * qty) + '.00' });
  return c;
}
check('cash invoice: paid in full, enters cash, creates no receivable, status paid', () => {
  const c = stocked(ctx());
  const cashBefore = C.balance(c.ledger, 'AR:cu', 'SAR');
  const doc = C.sale(c, { id: 'C1', date: '2026-12-01', party: 'cu', currency: 'SAR', saleType: 'cash',
    lines: [{ item: 'A', qty: 1, unitPrice: '30.00' }] });
  assert.strictEqual(doc.saleType, 'cash');
  assert.strictEqual(doc.paidMinor, 3000);
  assert.strictEqual(doc.restMinor, 0);
  assert.strictEqual(C.balance(c.ledger, 'AR:cu', 'SAR'), cashBefore);
  assert.strictEqual(C.trialBalance(c.book).accounts['cash.SAR'] > 0, true);
  const st = C.invoiceStatuses(c.book, c.ledger).C1;
  assert.strictEqual(st.status, 'paid');
  assert.strictEqual(st.remainingMinor, 0);
  assert.ok(C.trialBalance(c.book).balanced);
});
check('cash invoice refuses a partial payment and writes nothing', () => {
  const c = stocked(ctx());
  const before = c.book.entries.length;
  throwsRule(() => C.sale(c, { id: 'C2', date: '2026-12-01', party: 'cu', currency: 'SAR', saleType: 'cash',
    paid: '10.00', lines: [{ item: 'A', qty: 1, unitPrice: '30.00' }] }), 'تُسدد بالكامل');
  assert.strictEqual(c.book.entries.length, before);
  assert.strictEqual(c.stock.A.qty, 10);
});
check('credit invoice with an advance: receivable is the rest, cash gets the advance, status partial', () => {
  const c = stocked(ctx());
  const doc = C.sale(c, { id: 'K1', date: '2026-12-01', party: 'cu', currency: 'SAR', saleType: 'credit',
    paid: '40.00', lines: [{ item: 'A', qty: 2, unitPrice: '30.00' }] });
  assert.strictEqual(doc.netMinor, 6000);
  assert.strictEqual(doc.paidMinor, 4000);
  assert.strictEqual(doc.restMinor, 2000);
  assert.strictEqual(C.balance(c.ledger, 'AR:cu', 'SAR'), 2000);
  const st = C.invoiceStatuses(c.book, c.ledger).K1;
  assert.strictEqual(st.status, 'partial');
  assert.strictEqual(st.advanceMinor, 4000);
  assert.strictEqual(st.remainingMinor, 2000);
  assert.ok(C.trialBalance(c.book).balanced);
});
check('credit invoice refuses full payment (use cash instead) and an unknown type', () => {
  const c = stocked(ctx());
  const before = c.book.entries.length;
  throwsRule(() => C.sale(c, { id: 'K2', date: '2026-12-01', party: 'cu', currency: 'SAR', saleType: 'credit',
    paid: '30.00', lines: [{ item: 'A', qty: 1, unitPrice: '30.00' }] }), 'اختر فاتورة نقدية');
  throwsRule(() => C.sale(c, { id: 'K3', date: '2026-12-01', party: 'cu', currency: 'SAR', saleType: 'mixed',
    lines: [{ item: 'A', qty: 1, unitPrice: '30.00' }] }), 'نقدية أو آجلة');
  assert.strictEqual(c.book.entries.length, before);
  assert.strictEqual(c.stock.A.qty, 10);
});
check('payments are allocated to the oldest open credit invoice first (FIFO) and statuses follow', () => {
  const c = stocked(ctx());
  C.sale(c, { id: 'F1', date: '2026-12-01', party: 'cu', currency: 'SAR', saleType: 'credit',
    lines: [{ item: 'A', qty: 1, unitPrice: '30.00' }] });
  C.sale(c, { id: 'F2', date: '2026-12-02', party: 'cu', currency: 'SAR', saleType: 'credit',
    lines: [{ item: 'A', qty: 1, unitPrice: '50.00' }] });
  C.settle(c, { kind: 'AR', party: 'cu', id: 'SET-F1', date: '2026-12-03', currency: 'SAR', amount: '40.00' });
  let s = C.invoiceStatuses(c.book, c.ledger);
  assert.strictEqual(s.F1.status, 'paid');
  assert.strictEqual(s.F1.remainingMinor, 0);
  assert.strictEqual(s.F2.status, 'partial');
  assert.strictEqual(s.F2.settledMinor, 1000);
  assert.strictEqual(s.F2.remainingMinor, 4000);
  C.settle(c, { kind: 'AR', party: 'cu', id: 'SET-F2', date: '2026-12-03', currency: 'SAR', amount: '40.00' });
  s = C.invoiceStatuses(c.book, c.ledger);
  assert.strictEqual(s.F2.status, 'paid');
  assert.strictEqual(C.balance(c.ledger, 'AR:cu', 'SAR'), 0);
  assert.ok(C.trialBalance(c.book).balanced);
});
check('a sales return reduces the open invoice it belongs to; a customer charge is not pinned to an invoice', () => {
  const c = stocked(ctx());
  C.sale(c, { id: 'R1', date: '2026-12-01', party: 'cu', currency: 'SAR', saleType: 'credit',
    lines: [{ item: 'A', qty: 2, unitPrice: '30.00' }] });
  C.saleReturn(c, { id: 'SRT-1', origin: 'R1', date: '2026-12-02', lines: [{ item: 'A', qty: 1 }], refund: '0' });
  let s = C.invoiceStatuses(c.book, c.ledger).R1;
  assert.strictEqual(s.reducedMinor, 3000);
  assert.strictEqual(s.remainingMinor, 3000);
  assert.strictEqual(s.status, 'partial');
  C.debtAdjustment(c, { id: 'ADJ-C', kind: 'AR', party: 'cu', type: 'charge', date: '2026-12-02', currency: 'SAR', amount: '20' });
  C.settle(c, { kind: 'AR', party: 'cu', id: 'SET-R', date: '2026-12-03', currency: 'SAR', amount: '30.00' });
  s = C.invoiceStatuses(c.book, c.ledger).R1;
  assert.strictEqual(s.status, 'paid');
  assert.strictEqual(C.balance(c.ledger, 'AR:cu', 'SAR'), 2000, 'the charge stays as unallocated balance');
});
check('legacy invoice without a type: type is inferred from the rest, and totals are unchanged', () => {
  const c = stocked(ctx());
  C.sale(c, { id: 'L1', date: '2026-12-01', party: 'cu', currency: 'SAR', paid: '0',
    lines: [{ item: 'A', qty: 1, unitPrice: '30.00' }] });
  C.sale(c, { id: 'L2', date: '2026-12-01', party: 'cu', currency: 'SAR', paid: '30.00',
    lines: [{ item: 'A', qty: 1, unitPrice: '30.00' }] });
  const s = C.invoiceStatuses(c.book, c.ledger);
  assert.strictEqual(s.L1.saleType, 'credit');
  assert.strictEqual(s.L1.status, 'unpaid');
  assert.strictEqual(s.L2.saleType, 'cash');
  assert.strictEqual(s.L2.status, 'paid');
  assert.strictEqual(C.balance(c.ledger, 'AR:cu', 'SAR'), 3000);
});
check('remaining value in YER follows the invoice rate proportionally, and currencies are not mixed', () => {
  const c = stocked(ctx());
  C.sale(c, { id: 'M1', date: '2026-12-01', party: 'cu', currency: 'SAR', saleType: 'credit',
    lines: [{ item: 'A', qty: 1, unitPrice: '40.00' }] });
  C.settle(c, { kind: 'AR', party: 'cu', id: 'SET-M', date: '2026-12-01', currency: 'SAR', amount: '10.00' });
  const s = C.invoiceStatuses(c.book, c.ledger).M1;
  assert.strictEqual(s.remainingMinor, 3000);
  assert.strictEqual(s.remainingBase, Math.round((16000 * 3000) / 4000));
  assert.strictEqual(C.balance(c.ledger, 'AR:cu', 'YER'), 0);
});
console.log(`\nALL ERP CORE CHECKS PASSED (${n} incl. invoice types)`);
