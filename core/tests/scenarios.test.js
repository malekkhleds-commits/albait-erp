'use strict';
// سيناريو واقعي متعدد العملات لمتجر أدوات منزلية، مع فحص الثوابت بين الوحدات بعد كل مرحلة،
// وحالات سلبية (يجب أن تفشل بالرفض لا أن تمرّ بصمت).
const assert = require('assert');
const ERP = require('../lib/erp-core.js');

let pass = 0, fail = 0;
function check(name, fn) {
  try { fn(); pass++; console.log('PASS ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + ' :: ' + e.message); }
}
function rejects(name, fn, pattern) {
  check(name, () => {
    let err = null;
    try { fn(); } catch (e) { err = e; }
    assert.ok(err, 'كان يجب أن يُرفض');
    if (pattern) assert.ok(pattern.test(err.message), 'رسالة غير متوقعة: ' + err.message);
  });
}

const rates = [
  { currency: 'SAR', date: '2026-12-01', rate: '430', source: 'بنك-أ' },
  { currency: 'SAR', date: '2026-12-02', rate: '432', source: 'بنك-أ' },
  { currency: 'SAR', date: '2026-12-05', rate: '440', source: 'بنك-أ' },
  { currency: 'USD', date: '2026-12-03', rate: '1650', source: 'بنك-أ' },
  { currency: 'USD', date: '2026-12-05', rate: '1700', source: 'بنك-أ' },
  { currency: 'SAR', date: '2026-12-04', rate: '436', source: 'بنك-أ' },
  { currency: 'SAR', date: '2026-12-06', rate: '438', source: 'بنك-أ' },
  { currency: 'SAR', date: '2026-12-07', rate: '438', source: 'بنك-أ' },
  { currency: 'SAR', date: '2026-12-08', rate: '438', source: 'بنك-أ' },
  { currency: 'USD', date: '2026-12-06', rate: '1705', source: 'بنك-أ' },
  { currency: 'USD', date: '2026-12-07', rate: '1705', source: 'بنك-أ' },
  { currency: 'USD', date: '2026-12-08', rate: '1705', source: 'بنك-أ' },
];
const ctx = { book: ERP.createBook(), stock: ERP.createStock(), ledger: { moves: [] }, rates };

// الثوابت: تُفحص بعد كل مرحلة ولا يُقبل أي انحراف
function invariants(label) {
  const tb = ERP.trialBalance(ctx.book);
  assert.ok(tb.balanced, label + ': ميزان المراجعة غير متوازن ' + tb.dr + ' / ' + tb.cr);
  // المخزون في الدفتر = مجموع قيم المخزون الفعلية
  const stockValue = Object.values(ctx.stock).reduce((s, x) => s + x.value, 0);
  assert.strictEqual(ERP.accountBal(ctx.book, 'inventory'), stockValue, label + ': حساب المخزون لا يطابق قيمة المخزون');
  // كل ذمة في دفتر الذمم تطابق حسابها في القيود (بالريال الأساسي)
  const keys = new Set(ctx.ledger.moves.map((m) => m.key));
  for (const k of keys) {
    const cur = ctx.ledger.moves.find((m) => m.key === k).currency;
    const ledgerBase = ctx.ledger.moves.reduce((s, m) => (m.key === k && m.currency === cur ? s + m.base : s), 0);
    const acc = k.startsWith('AR:') ? k.replace('AR:', 'ar:') : k.replace('AP:', 'ap:');
    if (k.startsWith('AR:')) assert.strictEqual(ledgerBase, ERP.accountBal(ctx.book, acc), label + ': ذمة ' + k + ' لا تطابق القيود');
    else assert.strictEqual(ledgerBase, -ERP.accountBal(ctx.book, acc), label + ': ذمة ' + k + ' لا تطابق القيود');
  }
}

// 1) رصيد افتتاحي
ERP.openingStock(ctx, { date: '2026-12-01', ref: 'OPEN-1', rows: [
  { item: 'HAMMER-1', qty: 10, costBase: 50000 },
  { item: 'PAINT-1', qty: 6, costBase: 30000 },
] });
invariants('بعد الرصيد الافتتاحي');

// 2) ضخ رأس مال من المالك (لا يكفي الصندوق للشراء بدونه)
ERP.injectCapital(ctx, { id: 'INJ-1', date: '2026-12-01', amount: '500.00', currency: 'SAR' });
invariants('بعد إيداع المالك');

rejects('شراء نقدي يتجاوز الصندوق يُرفض', () => ERP.purchase(ctx, {
  id: 'PUR-X', date: '2026-12-02', party: 'مورد-أ', currency: 'SAR', lines: [{ item: 'HAMMER-1', qty: 1, unitPrice: '9999.00' }], paid: '9999.00', rates,
}), /الصندوق لا يكفي/);

// 3) شراء بالآجل مع دفعة جزئية: 12 مطرقة × 20 ريال، دفعنا 100 ريال
ERP.purchase(ctx, {
  id: 'PUR-1', date: '2026-12-02', party: 'مورد-أ', currency: 'SAR', warehouse: 'main',
  lines: [{ item: 'HAMMER-1', qty: 12, unitPrice: '20.00' }], paid: '100.00', rates,
});
invariants('بعد شراء PUR-1');
check('الدفعة الجزئية تُنشئ ذمة مورد بالمتبقي 140 ريالاً', () => {
  assert.strictEqual(ERP.balance(ctx.ledger, 'AP:مورد-أ', 'SAR'), 14000);
});

rejects('تكرار رقم الشراء يُرفض', () => ERP.purchase(ctx, {
  id: 'PUR-1', date: '2026-12-02', party: 'مورد-أ', currency: 'SAR', lines: [{ item: 'HAMMER-1', qty: 1, unitPrice: '1.00' }], rates,
}), /تكرار/);

rejects('سعر صرف غير موثق لليوم يُرفض ولا يُستعار من يوم آخر', () => ERP.purchase(ctx, {
  id: 'PUR-2', date: '2026-12-09', party: 'مورد-أ', currency: 'SAR', lines: [{ item: 'HAMMER-1', qty: 1, unitPrice: '20.00' }], rates,
}), /لا يوجد سعر صرف موثق/);

// 4) بيع نقدي بالريال اليمني
ERP.sale(ctx, {
  id: 'SAL-1', date: '2026-12-03', party: 'زبون-نقدي', currency: 'YER', saleType: 'cash',
  lines: [{ item: 'HAMMER-1', qty: 5, unitPrice: '9000' }], rates,
});
invariants('بعد بيع نقدي SAL-1');

rejects('بيع يتجاوز المتوفر يُرفض', () => ERP.sale(ctx, {
  id: 'SAL-X', date: '2026-12-03', party: 'زبون-نقدي', currency: 'YER', saleType: 'cash',
  lines: [{ item: 'PAINT-1', qty: 99, unitPrice: '5000' }], rates,
}), /غير متوفرة/);

// 5) بيع آجل بالدولار مع دفعة مقدمة
ERP.sale(ctx, {
  id: 'SAL-2', date: '2026-12-03', party: 'مقاول-ب', currency: 'USD', saleType: 'credit',
  lines: [{ item: 'PAINT-1', qty: 2, unitPrice: '12.50' }], paid: '5.00', rates,
});
invariants('بعد بيع آجل SAL-2');
check('الآجل بالدولار يُسجل ذمة 20 دولاراً بالعملة نفسها', () => {
  assert.strictEqual(ERP.balance(ctx.ledger, 'AR:مقاول-ب', 'USD'), 2000);
});

rejects('نقدي بدفعة جزئية يُرفض', () => ERP.sale(ctx, {
  id: 'SAL-3', date: '2026-12-03', party: 'زبون-نقدي', currency: 'YER', saleType: 'cash',
  lines: [{ item: 'PAINT-1', qty: 1, unitPrice: '5000' }], paid: '1000', rates,
}), /تُسدد بالكامل/);

// 6) تسديد جزئي بسعر صرف مختلف -> فرق صرف
ERP.settle(ctx, { kind: 'AR', party: 'مقاول-ب', id: 'SET-1', date: '2026-12-05', currency: 'USD', amount: '10.00', rates });
invariants('بعد تسديد جزئي SET-1');
rejects('تسديد أكبر من الرصيد بالعملة نفسها يُرفض', () => ERP.settle(ctx, {
  kind: 'AR', party: 'مقاول-ب', id: 'SET-X', date: '2026-12-05', currency: 'USD', amount: '999.00', rates,
}), /أكبر من الرصيد/);

// 7) مرتجع من بيع نقدي: استرداد كامل ضروري، والاسترداد الجزئي يُرفض
rejects('استرداد جزئي لمرتجع بيع نقدي يُرفض (لا ذمة للزبون النقدي)', () => ERP.saleReturn(ctx, {
  id: 'SRT-X', origin: 'SAL-1', date: '2026-12-04', lines: [{ item: 'HAMMER-1', qty: 1 }], refund: '1000', rates,
}), /المرتجع أكبر من رصيد العميل/);

ERP.saleReturn(ctx, { id: 'SRT-1', origin: 'SAL-1', date: '2026-12-04', lines: [{ item: 'HAMMER-1', qty: 2 }], refund: '18000', rates });
invariants('بعد مرتجع SRT-1 مع استرداد نقدي');

// مرتجع يتجاوز ما بيع من الصنف يُرفض
rejects('مرتجع أكبر من المباع يُرفض', () => ERP.saleReturn(ctx, {
  id: 'SRT-2', origin: 'SAL-1', date: '2026-12-04', lines: [{ item: 'HAMMER-1', qty: 4 }], refund: '36000', rates,
}), /أكبر من المتبقي/);

// 8) مرتجع مشتريات: يُعاد المخزون بالتكلفة الأصلية، وينقص الدائن
ERP.purchaseReturn(ctx, { id: 'PRT-1', origin: 'PUR-1', date: '2026-12-04', lines: [{ item: 'HAMMER-1', qty: 2 }], refund: '0', rates });
invariants('بعد مرتجع مشتريات PRT-1');

// 9) تحويل من الصندوق إلى المالك وإيداع منه، مع رفض تجاوز الصندوق
ERP.withdrawOwnerCash(ctx, { id: 'OWN-1', date: '2026-12-06', amount: '50.00', currency: 'SAR', by: 'محاسب' });
invariants('بعد تحويل إلى المالك');
rejects('تحويل أكبر من رصيد الصندوق يُرفض', () => ERP.withdrawOwnerCash(ctx, {
  id: 'OWN-X', date: '2026-12-06', amount: '99999.00', currency: 'SAR',
}), /الصندوق لا يكفي/);
check('التحويل للمالك لا يُسجَّل مصروفاً ولا إيراداً', () => {
  const pl = Object.keys(ERP.trialBalance(ctx.book).accounts).filter((a) => a.startsWith('expense') || a === 'revenue');
  assert.ok(!ctx.book.entries.some((e) => e.ref === 'OWNOUT:OWN-1' && e.lines.some((l) => l.account.startsWith('expense') || l.account === 'revenue')));
  void pl;
});

// 10) مصروف على الحساب ثم جرد الصندوق بعجز ثم إقفال
ERP.expense(ctx, { id: 'EXP-1', date: '2026-12-06', category: 'كهرباء', amount: '3000', currency: 'YER', paidNow: true });
invariants('بعد مصروف نقدي');
ERP.expense(ctx, { id: 'EXP-2', date: '2026-12-06', category: 'نقل', amount: '2000', currency: 'YER', paidNow: false, payee: 'شركة نقل' });
invariants('بعد مصروف على الحساب');

// 11) جرد صندوق SAR الفعلي أقل من الدفتر: يُقيَّد عجز
const bookSAR = ERP.cashBal(ctx.book, 'SAR');
ERP.countCash(ctx, { id: 'CNT-1', date: '2026-12-07', currency: 'SAR', counted: ERP.fromMinor(bookSAR - 500, 'SAR'), by: 'محاسب' });
invariants('بعد جرد SAR بعجز');
check('العجز يُقيَّد ولا يُعدَّل الرصيد صامتاً', () => {
  assert.strictEqual(ERP.cashBal(ctx.book, 'SAR'), bookSAR - 500);
  assert.ok(ERP.accountBal(ctx.book, 'cash_short') > 0);
});

ERP.countCash(ctx, { id: 'CNT-2', date: '2026-12-07', currency: 'YER', counted: ERP.fromMinor(ERP.cashBal(ctx.book, 'YER'), 'YER'), by: 'محاسب' });
ERP.countCash(ctx, { id: 'CNT-3', date: '2026-12-07', currency: 'USD', counted: ERP.fromMinor(ERP.cashBal(ctx.book, 'USD'), 'USD'), by: 'محاسب' });
ERP.countCash(ctx, { id: 'CNT-4', date: '2026-12-07', currency: 'SAR', counted: ERP.fromMinor(ERP.cashBal(ctx.book, 'SAR'), 'SAR'), by: 'محاسب' });

// 12) الإقفال يتطلب جرداً لكل عملة لها رصيد، وبعده تُرفض القيود داخل الفترة
ERP.closePeriod(ctx, { id: 'CLS-1', through: '2026-12-08', by: 'محاسب' });
invariants('بعد الإقفال');
rejects('قيد بتاريخ داخل فترة مُقفلة يُرفض', () => ERP.withdrawOwnerCash(ctx, {
  id: 'OWN-LATE', date: '2026-12-07', amount: '1.00', currency: 'SAR',
}), /مُقفلة/);
rejects('إقفال يتراجع عن إقفال سابق يُرفض', () => ERP.closePeriod(ctx, { id: 'CLS-0', through: '2026-12-01' }), /يتقدم للأمام/);

// 13) الفاتورة النقدية لا تنشئ ذمة، والآجلة تنشئ ذمة بقيمة المتبقي فقط
check('الفاتورة النقدية SAL-1 لا تُنشئ ذمة', () => {
  assert.strictEqual(ERP.balance(ctx.ledger, 'AR:زبون-نقدي', 'YER'), 0);
});

// 14) الفصل بين العملات: لا يُجمع الدولار مع الريال في رصيد واحد
check('أرصدة الذمم بعملة واحدة لا تختلط مع أخرى', () => {
  assert.strictEqual(ERP.balance(ctx.ledger, 'AR:مقاول-ب', 'SAR'), 0);
});

// 15) مرتجع بلا استرداد نقدي لا يحتاج سعر صرف ليوم المرتجع (يوم بلا سعر مسجل)
check('مرتجع مشتريات بلا استرداد يُقبل في يوم لا يوجد فيه سعر صرف', () => {
  ERP.purchaseReturn(ctx, { id: 'PRT-NORATE', origin: 'PUR-1', date: '2026-12-09', lines: [{ item: 'HAMMER-1', qty: 1 }], refund: '0', rates });
  invariants('بعد مرتجع مشتريات بلا نقد');
});

// 16) تسديد بعملة لا سعر موثق لليوم يُرفض (كان يُغطى من واجهة المتصفح وصار في نواة السيناريو)
rejects('تسديد بعملة بلا سعر صرف موثق لليوم يُرفض', () => ERP.settle(ctx, {
  kind: 'AR', party: 'مقاول-ب', id: 'SET-NR', date: '2026-12-09', currency: 'USD', amount: '1.00', rates,
}), /لا يوجد سعر صرف موثق/);

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
