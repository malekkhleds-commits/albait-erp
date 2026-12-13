'use strict';
/**
 * نواة محاسبية صرفة: قيد مزدوج متعدد العملات، تكلفة متوسطة مرجحة للمخزون،
 * فواتير شراء وبيع، ذمم العملاء والموردين مع فروقات الصرف، وقواعد عقود الشراكة.
 *
 * لا تخزين هنا ولا واجهة. النظام الحي (private/app.html) لا يستخدم هذه الوحدة بعد.
 * كل المبالغ أعداد صحيحة بأدنى وحدة للعملة، والمعادل بالريال اليمني يُحسب مرة
 * واحدة عند الترحيل ويُحفظ مع السطر، فلا يتغير سعر تاريخي لاحقاً.
 */

const BASE = 'YER';
const CURRENCIES = { YER: 0, SAR: 2, USD: 2, OMR: 3, AED: 2 };
const LOSS_POLICIES = ['share_by_pct', 'capital_absorbs', 'company_absorbs'];

function fail(msg) {
  const e = new Error(msg);
  e.code = 'ERP_RULE';
  throw e;
}
const isCur = (c) => Object.prototype.hasOwnProperty.call(CURRENCIES, c);
const clone = (o) => JSON.parse(JSON.stringify(o));

function toMinor(value, cur) {
  if (!isCur(cur)) fail('عملة غير معتمدة: ' + cur);
  const d = CURRENCIES[cur];
  const s = String(value == null ? '' : value).trim();
  if (!/^\d+(\.\d+)?$/.test(s)) fail('مبلغ غير صالح: ' + s);
  const [w, f = ''] = s.split('.');
  if (f.length > d) fail('عدد الكسور أكبر من المسموح لـ ' + cur);
  return Number(w) * 10 ** d + (d ? Number(f.padEnd(d, '0')) : 0);
}
const fromMinor = (m, cur) => (m / 10 ** CURRENCIES[cur]).toFixed(CURRENCIES[cur]);

/** سعر الصرف يجب أن يكون موثقاً لهذا التاريخ بالذات. لا يُستخدم سعر يوم آخر. */
function rateFor(rates, cur, date) {
  if (!isCur(cur)) fail('عملة غير معتمدة: ' + cur);
  if (cur === BASE) return { rate: 1, date, source: 'base' };
  const r = (rates || []).find((x) => x.currency === cur && x.date === date);
  if (!r) fail(`لا يوجد سعر صرف موثق لـ ${cur} بتاريخ ${date}. لا يُستخدم سعر يوم آخر.`);
  if (!(Number(r.rate) > 0)) fail('سعر الصرف يجب أن يكون أكبر من صفر');
  if (!r.source) fail('سعر الصرف بلا مصدر موثق');
  return { rate: Number(r.rate), date, source: String(r.source) };
}
const toBase = (minor, cur, rm) =>
  cur === BASE ? minor : Math.round((minor / 10 ** CURRENCIES[cur]) * rm.rate);

/* ---------------- دفتر القيود ---------------- */

function createBook() {
  return { entries: [], refs: new Set(), docs: [], closedThrough: null, closures: [] };
}

function line(account, side, cur, amountMinor, baseMinor, rm) {
  if (!account) fail('سطر بلا حساب');
  if (side !== 'dr' && side !== 'cr') fail('جانب القيد غير صالح');
  if (!Number.isInteger(amountMinor) || amountMinor <= 0) fail('مبلغ السطر يجب أن يكون أكبر من صفر');
  if (!Number.isInteger(baseMinor) || baseMinor <= 0) {
    fail('مبلغ السطر بالعملة الأساسية صفر بعد التحويل، والمبلغ صغير جداً أمام سعر الصرف');
  }
  return {
    account, side, currency: cur, amountMinor, baseMinor,
    rate: rm.rate, rateDate: rm.date, rateSource: rm.source,
  };
}

/** يرحّل قيداً واحداً متوازناً بالعملة الأساسية. المرجع فريد، والقيد المرحّل لا يُعدَّل. */
function commit(book, meta, lines) {
  const { ref, date, memo = '', by = '', reversalOf = null } = meta;
  if (!ref) fail('كل قيد يحتاج مصدراً (ref)');
  if (!date) fail('كل قيد يحتاج تاريخاً');
  if (book.refs.has(ref)) fail('تكرار: قيد هذا المستند مُسجَّل من قبل: ' + ref);
  if (book.closedThrough && date <= book.closedThrough) {
    fail(`الفترة مُقفلة حتى ${book.closedThrough}: لا يُرحَّل قيد بتاريخ ${date}. استخدم تاريخاً بعد الإقفال.`);
  }
  if (lines.length < 2) fail('القيد يحتاج سطرين على الأقل');
  let dr = 0;
  let cr = 0;
  for (const l of lines) {
    if (l.side === 'dr') dr += l.baseMinor;
    else cr += l.baseMinor;
  }
  if (dr !== cr) fail(`القيد غير متوازن: مدين ${dr} ≠ دائن ${cr}`);
  const id = 'JE' + String(book.entries.length + 1).padStart(6, '0');
  const e = Object.freeze({
    id, date, ref, memo, by, reversalOf,
    lines: Object.freeze(lines.map((l) => Object.freeze({ ...l }))),
  });
  book.entries.push(e);
  book.refs.add(ref);
  return e;
}

/** العكس يُنشئ قيداً معاكساً بالمبالغ التاريخية نفسها، ولا يحذف الأصل. */
function reverse(book, entryId, { date, by = '', reason }) {
  const orig = book.entries.find((e) => e.id === entryId);
  if (!orig) fail('القيد غير موجود');
  if (!reason) fail('سبب العكس مطلوب');
  if (book.refs.has('REV:' + entryId)) fail('هذا القيد مُعكوس من قبل');
  const lines = orig.lines.map((l) => ({ ...l, side: l.side === 'dr' ? 'cr' : 'dr' }));
  return commit(book, { ref: 'REV:' + entryId, date, memo: 'عكس: ' + reason, by, reversalOf: entryId }, lines);
}

function trialBalance(book) {
  const accounts = {};
  let dr = 0;
  let cr = 0;
  for (const e of book.entries) {
    for (const l of e.lines) {
      const sgn = l.side === 'dr' ? 1 : -1;
      accounts[l.account] = (accounts[l.account] || 0) + sgn * l.baseMinor;
      if (sgn > 0) dr += l.baseMinor;
      else cr += l.baseMinor;
    }
  }
  return { accounts, dr, cr, balanced: dr === cr };
}

/* ---------------- المخزون: متوسط مرجح ---------------- */

function createStock() {
  return {};
}

function receive(stock, item, qty, costBase) {
  if (!Number.isInteger(qty) || qty <= 0) fail('كمية الاستلام يجب أن تكون عدداً صحيحاً موجباً');
  if (!Number.isInteger(costBase) || costBase < 0) fail('تكلفة الاستلام غير صالحة');
  const s = stock[item] || { qty: 0, value: 0 };
  s.qty += qty;
  s.value += costBase;
  stock[item] = s;
}

/* ---------------- الرصيد الافتتاحي للأصناف ---------------- */

/**
 * rows: [{ item, qty, costBase }] حيث qty عدد صحيح غير سالب، وcostBase إجمالي تكلفة الصف بالريال اليمني (عدد صحيح).
 * قيد واحد متوازن: مدين المخزون / دائن «أرصدة افتتاحية للمخزون» بإجمالي التكلفة، ثم تُضاف الكميات بالمتوسط المرجح.
 * كل الصفوف تُتحقق قبل أي تعديل، وإن فشل القيد (فترة مُقفلة، مرجع مكرر) لا تتغير الكميات.
 * الصنف الذي كميته صفر لا يُقبل له تكلفة، والصنف بلا تكلفة يُضاف كميةً دون قيمة دفترية.
 */
function openingStock(ctx, { date, by = '', ref, memo = '', rows }) {
  if (!Array.isArray(rows) || rows.length === 0) fail('لا توجد صفوف لترحيلها');
  let total = 0;
  for (const r of rows) {
    if (!r.item) fail('صف بلا صنف');
    if (!Number.isInteger(r.qty) || r.qty < 0) fail('الكمية يجب أن تكون عدداً صحيحاً غير سالب للصنف ' + r.item);
    if (!Number.isInteger(r.costBase) || r.costBase < 0) fail('التكلفة غير صالحة للصنف ' + r.item);
    if (r.qty === 0 && r.costBase > 0) fail('لا تكلفة لصنف كميته صفر: ' + r.item);
    total += r.costBase;
  }
  let entry = null;
  if (total > 0) {
    const R1 = { rate: 1, date, source: 'base' };
    entry = commit(ctx.book, { ref, date, memo: memo || 'رصيد افتتاحي للمخزون', by }, [
      line('inventory', 'dr', BASE, total, total, R1),
      line('opening_balance', 'cr', BASE, total, total, R1),
    ]);
  }
  for (const r of rows) if (r.qty > 0) receive(ctx.stock, r.item, r.qty, r.costBase);
  return { entry, total };
}

/** يخرج الكمية بالمتوسط المرجح الحالي. لا يُقبل خروج يتجاوز الرصيد، ولا تكلفة يُدخلها العميل. */
function issue(stock, item, qty) {
  if (!Number.isInteger(qty) || qty <= 0) fail('كمية البيع يجب أن تكون عدداً صحيحاً موجباً');
  const s = stock[item];
  if (!s || s.qty < qty) fail(`الكمية غير متوفرة للصنف ${item} (المتوفر ${s ? s.qty : 0})`);
  const cost = qty === s.qty ? s.value : Math.round((s.value * qty) / s.qty);
  s.qty -= qty;
  s.value -= cost;
  return cost;
}

/* ---------------- الفواتير ---------------- */

function normLines(lines, cur) {
  if (!Array.isArray(lines) || !lines.length) fail('الفاتورة بلا أصناف');
  const out = [];
  const pos = {};
  for (const l of lines) {
    if (!l.item) fail('صنف بلا معرّف');
    if (!Number.isInteger(l.qty) || l.qty <= 0) fail('الكمية يجب أن تكون عدداً صحيحاً أكبر من صفر');
    const price = toMinor(l.unitPrice, cur);
    if (price <= 0) fail('سعر الوحدة يجب أن يكون أكبر من صفر (لا أصناف مجانية في هذه النواة)');
    const item = String(l.item);
    const net = price * l.qty;
    const warehouse = l.warehouse ? String(l.warehouse) : '';
    const key = item + '\u0000' + warehouse;
    if (pos[key] !== undefined) { out[pos[key]].qty += l.qty; out[pos[key]].net += net; }
    else { pos[key] = out.length; out.push({ item, warehouse, qty: l.qty, net }); }
  }
  return out;
}

/** توزيع إجمالي بالعملة الأساسية على الأسطر بنسبة قيمتها، والباقي يذهب للسطر الأخير. */
function allocate(total, weights) {
  const sum = weights.reduce((a, b) => a + b, 0);
  let acc = 0;
  return weights.map((w, i) => {
    if (i === weights.length - 1) return total - acc;
    const part = Math.round((total * w) / sum);
    acc += part;
    return part;
  });
}

function header(inv, partyLabel) {
  if (!inv.id) fail('رقم المستند مطلوب');
  if (!inv.date) fail('التاريخ مطلوب');
  if (!inv.party) fail(partyLabel + ' مطلوب');
  if (!isCur(inv.currency)) fail('عملة غير معتمدة: ' + inv.currency);
  return inv.currency;
}

/** المبالغ المشتركة لفاتورة الشراء والبيع: الإجمالي، والمدفوع، والمتبقي بالعملتين. */
function totals(inv, cur, lines, withExtra) {
  const sub = lines.reduce((s, l) => s + l.net, 0);
  const disc = toMinor(inv.discount || 0, cur);
  const extra = withExtra ? toMinor(inv.extra || 0, cur) : 0;
  const paid = toMinor(inv.paid || 0, cur);
  if (disc > sub) fail('الخصم أكبر من إجمالي الأصناف');
  const net = sub - disc + extra;
  if (net <= 0) fail('إجمالي الفاتورة يجب أن يكون أكبر من صفر');
  if (paid > net) fail('المدفوع أكبر من الإجمالي');
  const rm = rateFor(inv.rates, cur, inv.date);
  const totalBase = toBase(net, cur, rm);
  const paidBase = paid === net ? totalBase : toBase(paid, cur, rm);
  return {
    sub, disc, extra, net, paid, rm, totalBase, paidBase,
    restMinor: net - paid, restBase: totalBase - paidBase,
  };
}

function swapState(stock, work) {
  for (const k of Object.keys(stock)) delete stock[k];
  Object.assign(stock, work);
}

/** فاتورة شراء: المخزون بالتكلفة التاريخية بعد الخصم وإضافة المصاريف. */
function purchase(ctx, inv) {
  const { book, stock, ledger } = ctx;
  const cur = header(inv, 'المورد');
  const lines = normLines(inv.lines, cur);
  const t = totals({ ...inv, rates: ctx.rates }, cur, lines, true);
  const ref = 'PUR:' + inv.id;

  const work = clone(stock);
  const whWork = ctx.warehouseStocks ? clone(ctx.warehouseStocks) : null;
  const defaultWarehouse = String(inv.warehouse || 'main');
  if (whWork && !whWork[defaultWarehouse]) fail('المستودع الافتراضي المحدد غير موجود');
  const costs = allocate(t.totalBase, lines.map((l) => l.net));
  const lineWarehouses = lines.map((l) => String(l.warehouse || defaultWarehouse));
  if (whWork) lineWarehouses.forEach((warehouse) => {
    if (!whWork[warehouse]) fail('المستودع المحدد غير موجود: ' + warehouse);
  });
  lines.forEach((l, i) => {
    receive(work, l.item, l.qty, costs[i]);
    if (whWork) receive(whWork[lineWarehouses[i]], l.item, l.qty, costs[i]);
  });

  if (t.paid > 0) needCash(book, cur, t.paid, 'دفع فاتورة الشراء');
  const jl = [line('inventory', 'dr', cur, t.net, t.totalBase, t.rm)];
  if (t.paid > 0) jl.push(line('cash.' + cur, 'cr', cur, t.paid, t.paidBase, t.rm));
  if (t.restMinor > 0) jl.push(line('ap:' + inv.party, 'cr', cur, t.restMinor, t.restBase, t.rm));

  const e = commit(book, { ref, date: inv.date, memo: 'فاتورة شراء ' + inv.id, by: inv.by || '' }, jl);
  swapState(stock, work);
  if (whWork) swapState(ctx.warehouseStocks, whWork);
  if (t.restMinor > 0) {
    ledger.moves.push({ key: 'AP:' + inv.party, party: inv.party, currency: cur,
      amount: t.restMinor, base: t.restBase, date: inv.date, ref });
  }
  const doc = {
    type: 'purchase', id: inv.id, date: inv.date, party: inv.party, currency: cur,
    rate: t.rm, netMinor: t.net, totalBase: t.totalBase, paidMinor: t.paid,
    paidBase: t.paidBase, restMinor: t.restMinor, restBase: t.restBase, entry: e.id,
    subMinor: t.sub, retSubMinor: 0, retNetMinor: 0, retBase: 0,
    warehouse: defaultWarehouse, lines: lines.map((l, i) => ({ item: l.item, qty: l.qty, netMinor: l.net, costBase: costs[i], warehouse: lineWarehouses[i], retQty: 0, retNet: 0, retCost: 0 })),
  };
  book.docs.push(doc);
  return doc;
}

const SALE_TYPES = ['cash', 'credit'];

/**
 * فاتورة بيع: التكلفة تُحسب من المخزون نفسه، ولا تُقبل من المستخدم.
 * نوع الفاتورة: «cash» نقدية، تُسدد بالكامل وتدخل المقبوضات النقدية ولا تُنشئ ديناً.
 * «credit» آجلة، تُسجَّل ديناً على العميل مع دفعة مقدمة اختيارية يجب أن يبقى بعدها متبقٍ.
 * بلا نوع (للبيانات القديمة وللاستدعاءات السابقة): يُستنتج النوع من المدفوع.
 */
function sale(ctx, inv) {
  const { book, stock, ledger } = ctx;
  const cur = header(inv, 'العميل');
  const lines = normLines(inv.lines, cur);
  if (inv.saleType !== undefined && !SALE_TYPES.includes(inv.saleType)) {
    fail('نوع الفاتورة يجب أن يكون نقدية أو آجلة');
  }
  const probe = totals({ ...inv, rates: ctx.rates }, cur, lines, false);
  let saleType = inv.saleType;
  let t;
  if (saleType === 'cash') {
    if (probe.paid !== 0 && probe.paid !== probe.net) {
      fail('الفاتورة النقدية تُسدد بالكامل، ولا تُقبل فيها دفعة جزئية. للدفع الجزئي اختر فاتورة آجلة');
    }
    t = totals({ ...inv, rates: ctx.rates, paid: fromMinor(probe.net, cur) }, cur, lines, false);
  } else {
    t = probe;
    if (saleType === 'credit' && t.paid >= t.net) {
      fail('الفاتورة الآجلة يجب أن يبقى فيها متبقٍ. للدفع الكامل اختر فاتورة نقدية');
    }
    if (!saleType) saleType = t.paid >= t.net ? 'cash' : 'credit';
  }
  const refS = 'SAL:' + inv.id;
  const refC = 'COGS:' + inv.id;
  if (book.refs.has(refS) || book.refs.has(refC)) fail('تكرار: فاتورة البيع ' + inv.id + ' مُسجَّلة من قبل');

  const work = clone(stock);
  const whWork = ctx.warehouseStocks ? clone(ctx.warehouseStocks) : null;
  let cogs = 0;
  const detail = lines.map((l) => {
    let c, warehouse = l.warehouse || inv.warehouse || 'main';
    if (whWork) {
      if (!whWork[warehouse]) fail('المستودع المحدد غير موجود للصنف ' + l.item);
      c = issue(whWork[warehouse], l.item, l.qty);
      const aggregate = work[l.item];
      if (!aggregate || aggregate.qty < l.qty || aggregate.value < c) fail('رصيد المخزون الإجمالي غير متسق للصنف ' + l.item);
      aggregate.qty -= l.qty; aggregate.value -= c;
    } else c = issue(work, l.item, l.qty);
    cogs += c;
    return { item: l.item, qty: l.qty, warehouse, netMinor: l.net, costBase: c, retQty: 0, retNet: 0, retCost: 0 };
  });

  const jl = [];
  if (t.paid > 0) jl.push(line('cash.' + cur, 'dr', cur, t.paid, t.paidBase, t.rm));
  if (t.restMinor > 0) jl.push(line('ar:' + inv.party, 'dr', cur, t.restMinor, t.restBase, t.rm));
  jl.push(line('revenue', 'cr', cur, t.net, t.totalBase, t.rm));
  const e = commit(book, { ref: refS, date: inv.date, memo: 'فاتورة بيع ' + inv.id + (saleType === 'cash' ? ' (نقدية)' : ' (آجلة)'), by: inv.by || '' }, jl);
  if (cogs > 0) {
    const r1 = { rate: 1, date: inv.date, source: 'base' };
    commit(book, { ref: refC, date: inv.date, memo: 'تكلفة بضاعة مباعة ' + inv.id, by: inv.by || '' },
      [line('cogs', 'dr', BASE, cogs, cogs, r1), line('inventory', 'cr', BASE, cogs, cogs, r1)]);
  }
  swapState(stock, work);
  if (whWork) swapState(ctx.warehouseStocks, whWork);
  if (t.restMinor > 0) {
    ledger.moves.push({ key: 'AR:' + inv.party, party: inv.party, currency: cur,
      amount: t.restMinor, base: t.restBase, date: inv.date, ref: refS });
  }
  const doc = {
    type: 'sale', id: inv.id, date: inv.date, party: inv.party, currency: cur, saleType,
    rate: t.rm, netMinor: t.net, totalBase: t.totalBase, paidMinor: t.paid,
    paidBase: t.paidBase, restMinor: t.restMinor, restBase: t.restBase,
    cogsBase: cogs, grossProfitBase: t.totalBase - cogs, entry: e.id, lines: detail,
    subMinor: t.sub, retSubMinor: 0, retNetMinor: 0, retBase: 0,
  };
  book.docs.push(doc);
  return doc;
}

/**
 * حالة كل فاتورة بيع، مُشتقة من دفتر الذمم ولا تُخزَّن.
 * كل حركة سالبة على ذمة العميل بعملة الفاتورة (تسديد نقدي، أو مرتجع، أو خصم) تُوزَّع على أقدم
 * الفواتير الآجلة المفتوحة أولاً (FIFO). الرسوم الموجبة التي لا تُنسب إلى فاتورة تبقى رصيداً غير موزَّع.
 * الحالة: مدفوعة = لا متبقي عليها. مدفوعة جزئياً = حُصِّل أو خُفِّض جزء منها. غير مدفوعة = لم يُحصَّل شيء.
 * الفاتورة القديمة بلا نوع: آجلة إن كان لها متبقٍ عند الإصدار، ونقدية إن لم يكن.
 */
function invoiceStatuses(book, ledger) {
  const out = {};
  for (const d of book.docs) {
    if (d.type !== 'sale') continue;
    const saleType = d.saleType || (d.restMinor > 0 ? 'credit' : 'cash');
    const due = saleType === 'cash' ? 0 : d.restMinor;
    out[d.id] = {
      id: d.id, date: d.date, party: d.party, currency: d.currency, saleType,
      netMinor: d.netMinor, advanceMinor: d.paidMinor || 0,
      issuedRestMinor: due, issuedRestBase: saleType === 'cash' ? 0 : d.restBase,
      settledMinor: 0, reducedMinor: 0, remainingMinor: due, remainingBase: 0, status: '',
    };
  }
  const queues = {};
  for (const m of ledger.moves) {
    if (m.key.indexOf('AR:') !== 0) continue;
    const q = m.key + '|' + m.currency;
    queues[q] = queues[q] || [];
    if (m.amount > 0) {
      if (m.ref.indexOf('SAL:') === 0) queues[q].push(m.ref.slice(4));
      continue;
    }
    const isPayment = m.ref.indexOf('SET:') === 0;
    let left = -m.amount;
    while (left > 0 && queues[q].length) {
      const inv = out[queues[q][0]];
      if (!inv) break;
      const take = Math.min(left, inv.remainingMinor);
      inv.remainingMinor -= take;
      if (isPayment) inv.settledMinor += take; else inv.reducedMinor += take;
      left -= take;
      if (inv.remainingMinor === 0) queues[q].shift();
    }
  }
  for (const inv of Object.values(out)) {
    if (inv.remainingMinor === 0) inv.status = 'paid';
    else if (inv.advanceMinor > 0 || inv.settledMinor > 0 || inv.reducedMinor > 0) inv.status = 'partial';
    else inv.status = 'unpaid';
    inv.remainingBase = inv.issuedRestMinor > 0
      ? Math.round((inv.issuedRestBase * inv.remainingMinor) / inv.issuedRestMinor) : 0;
  }
  return out;
}

/* ---------------- ذمم العملاء والموردين ---------------- */

/** الرصيد المستحق لطرف بعملة واحدة. لا يُجمع بين عملتين. */
function balance(ledger, key, cur) {
  return ledger.moves.reduce((s, m) => (m.key === key && m.currency === cur ? s + m.amount : s), 0);
}
function baseBalance(ledger, key, cur) {
  return ledger.moves.reduce((s, m) => (m.key === key && m.currency === cur ? s + m.base : s), 0);
}

/**
 * تسديد دين عميل (AR) أو دفعة لمورد (AP). يمنع تجاوز الرصيد المستحق بالعملة نفسها،
 * ويحسب فرق الصرف بين سعر الاستحقاق وسعر التسديد ويقيّده في حساب مستقل.
 */
function settle(ctx, { kind, party, id, date, currency: cur, amount, by = '' }) {
  const { book, ledger } = ctx;
  if (kind !== 'AR' && kind !== 'AP') fail('نوع الذمة يجب أن يكون AR أو AP');
  if (!id || !party || !date) fail('التسديد يحتاج رقماً وطرفاً وتاريخاً');
  if (!isCur(cur)) fail('عملة غير معتمدة: ' + cur);
  const key = kind + ':' + party;
  const m = toMinor(amount, cur);
  if (m <= 0) fail('مبلغ التسديد يجب أن يكون أكبر من صفر');
  const bal = balance(ledger, key, cur);
  if (m > bal) fail(`المبلغ أكبر من الرصيد المستحق (${fromMinor(bal, cur)} ${cur})`);
  const rm = rateFor(ctx.rates, cur, date);
  const b = toBase(m, cur, rm);
  const bb = baseBalance(ledger, key, cur);
  const carry = m === bal ? bb : Math.round((bb * m) / bal);
  const gain = kind === 'AR' ? b - carry : carry - b;
  if (kind === 'AP') needCash(book, cur, m, 'سداد المورد');
  const ref = 'SET:' + id;

  const jl = kind === 'AR'
    ? [line('cash.' + cur, 'dr', cur, m, b, rm), line('ar:' + party, 'cr', cur, m, carry, rm)]
    : [line('ap:' + party, 'dr', cur, m, carry, rm), line('cash.' + cur, 'cr', cur, m, b, rm)];
  const r1 = { rate: 1, date, source: 'base' };
  if (gain > 0) jl.push(line('fx.gain', 'cr', BASE, gain, gain, r1));
  if (gain < 0) jl.push(line('fx.loss', 'dr', BASE, -gain, -gain, r1));

  const e = commit(book, { ref, date, memo: 'تسديد ' + (kind === 'AR' ? 'من عميل ' : 'لمورد ') + party, by }, jl);
  ledger.moves.push({ key, party, currency: cur, amount: -m, base: -carry, date, ref });
  return e;
}

/* ---------------- حركة أخرى على الذمم (بلا نقد) ----------------
 * كل نوع له اتجاه ثابت: «زيادة» ترفع ما على الطرف، و«تخفيض» يخفضه. الأثر المحاسبي يُشتق من النوع والطرف،
 * فلا يُقبل مبلغ يقلب الجهة. لا تمس الصندوق. التخفيض لا يتجاوز الرصيد، ويُحسب بسعر الاستحقاق نفسه كالتسديد،
 * فلا ينتج عنه فرق صرف، بل يذهب الجزء المخفَّض إلى حساب مستقل للتسويات. */
const DEBT_ADJ = {
  AR: [
    { key: 'charge', label: 'زيادة على مديونية العميل (رسوم أو تصحيح)', dir: 'increase' },
    { key: 'discount', label: 'خصم أو تخفيض ممنوح للعميل', dir: 'decrease' },
    { key: 'writeoff', label: 'شطب جزء من الدين', dir: 'decrease' },
  ],
  AP: [
    { key: 'charge', label: 'زيادة على مستحق المورد (رسوم أو تصحيح)', dir: 'increase' },
    { key: 'discount', label: 'خصم من المورد أو تخفيض المستحق', dir: 'decrease' },
  ],
};
const DEBT_ADJ_ACC = { income: 'debt_adj_income', expense: 'debt_adj_expense' };

function debtAdjustment(ctx, { id, kind, party, type, date, currency: cur, amount, notes = '', by = '' }) {
  const { book, ledger } = ctx;
  if (kind !== 'AR' && kind !== 'AP') fail('نوع الذمة يجب أن يكون AR أو AP');
  const t = (DEBT_ADJ[kind] || []).find((x) => x.key === type);
  if (!t) fail('نوع الحركة غير معرّف لهذه الذمة');
  if (!id || !party || !date) fail('الحركة تحتاج رقماً وطرفاً وتاريخاً');
  if (!isCur(cur)) fail('عملة غير معتمدة: ' + cur);
  const m = toMinor(amount, cur);
  if (m <= 0) fail('المبلغ يجب أن يكون أكبر من صفر');
  const key = kind + ':' + party;
  const rm = rateFor(ctx.rates, cur, date);
  const sign = t.dir === 'increase' ? 1 : -1;
  let carry;
  if (sign < 0) {
    const bal = balance(ledger, key, cur);
    if (m > bal) fail(`المبلغ أكبر من الرصيد المستحق (${fromMinor(bal, cur)} ${cur})`);
    const bb = baseBalance(ledger, key, cur);
    carry = m === bal ? bb : Math.round((bb * m) / bal);
  } else {
    carry = toBase(m, cur, rm);
  }
  // جهة الطرف: العميل يزيد مديونيته بالمدين، والمورد يزيد مستحقه بالدائن. التخفيض يعكس الجهة.
  const partyDr = (kind === 'AR') === (sign > 0);
  const partyAcc = (kind === 'AR' ? 'ar:' : 'ap:') + party;
  const adjAcc = partyDr ? DEBT_ADJ_ACC.income : DEBT_ADJ_ACC.expense;
  const ref = 'DADJ:' + id;
  const jl = [
    line(partyAcc, partyDr ? 'dr' : 'cr', cur, m, carry, rm),
    line(adjAcc, partyDr ? 'cr' : 'dr', cur, m, carry, rm),
  ];
  const en = commit(book, { ref, date, memo: t.label + (notes ? ' — ' + notes : ''), by }, jl);
  ledger.moves.push({ key, party, currency: cur, amount: sign * m, base: sign * carry, date, ref });
  book.docs.push({ type: 'debt_adjustment', id, date, party, kind, adjType: t.key, dir: t.dir, currency: cur,
    amountMinor: m, baseMinor: carry, notes, entry: en.id });
  return { id, entry: en };
}

/** كشف حساب طرف: كل حركة مع رصيدها المتراكم بعملتها فقط. */
function statement(ledger, key) {
  const run = {};
  return ledger.moves
    .filter((m) => m.key === key)
    .map((m) => {
      run[m.currency] = (run[m.currency] || 0) + m.amount;
      return { date: m.date, ref: m.ref, currency: m.currency, amount: m.amount, balanceAfter: run[m.currency] };
    });
}

/* ---------------- الشراكات ---------------- */

function createContract(c) {
  if (!c.id || !c.partner) fail('العقد يحتاج معرّفاً واسم شريك');
  if (c.fixedProfit !== undefined || c.guaranteedProfit !== undefined || c.guaranteedAmount !== undefined) {
    fail('لا يجوز ضمان ربح بمبلغ ثابت');
  }
  if (!isCur(c.currency)) fail('عملة غير معتمدة: ' + c.currency);
  return {
    id: String(c.id), partner: String(c.partner), currency: c.currency,
    capital: c.capital, startDate: c.startDate || '', endDate: c.endDate || '',
    profitPct: c.profitPct, lossPolicy: c.lossPolicy || null,
    partnerLossPct: c.partnerLossPct == null ? null : c.partnerLossPct,
    status: 'draft', approvedBy: null,
  };
}

/** التفعيل يتطلب سياسة خسارة محددة ونسباً صالحة، وموافقة المالك صراحةً. */
function activateContract(contract, { isOwner, approvedBy }) {
  if (contract.status !== 'draft') fail('لا يُفعَّل إلا عقد مسودة');
  if (isOwner !== true) fail('تفعيل العقد للمالك وحده');
  const pct = Number(contract.profitPct);
  if (!(pct >= 0 && pct <= 100)) fail('نسبة الربح بين 0 و100');
  if (!LOSS_POLICIES.includes(contract.lossPolicy)) fail('سياسة الخسارة غير محددة: حدّدها قبل التفعيل');
  if (contract.lossPolicy !== 'company_absorbs') {
    const lp = Number(contract.partnerLossPct);
    if (contract.partnerLossPct == null || !(lp >= 0 && lp <= 100)) fail('نسبة خسارة الشريك مطلوبة بين 0 و100');
  }
  if (toMinor(contract.capital, contract.currency) <= 0) fail('رأس المال يجب أن يكون أكبر من صفر');
  return { ...contract, status: 'active', approvedBy: approvedBy || 'owner' };
}

/** تسوية الشريك على الأرباح والخسائر المحققة فقط. لا يُوزَّع غير المحقق. */
function settleContract(contract, { realized, profitBase = 0, lossBase = 0 }) {
  if (contract.status !== 'active') fail('التسوية لعقد نشط فقط');
  if (realized !== true) fail('لا تُوزَّع أرباح أو خسائر غير محققة');
  if (!Number.isInteger(profitBase) || !Number.isInteger(lossBase) || profitBase < 0 || lossBase < 0) {
    fail('المبالغ يجب أن تكون أعداداً صحيحة غير سالبة');
  }
  if (profitBase > 0 && lossBase > 0) fail('الفترة الواحدة إما ربح أو خسارة، لا الاثنان');
  if (contract.lossPolicy === 'capital_absorbs') {
    fail('قاعدة امتصاص الخسارة من رأس المال غير مُعرّفة بعد، وتحتاج قرار المالك');
  }
  const partnerProfit = Math.floor((profitBase * Number(contract.profitPct)) / 100);
  const partnerLoss = contract.lossPolicy === 'share_by_pct'
    ? Math.floor((lossBase * Number(contract.partnerLossPct)) / 100)
    : 0;
  return {
    contract: contract.id,
    partnerProfitBase: partnerProfit,
    partnerLossBase: partnerLoss,
    companyLossBase: lossBase - partnerLoss,
  };
}


/* ---------- الصندوق: منع الرصيد السالب ---------- */

/** رصيد الصندوق بالعملة نفسها (لا بالمعادل). */
function cashBal(book, cur) {
  let v = 0;
  for (const en of book.entries) for (const l of en.lines) {
    if (l.account === 'cash.' + cur) v += l.side === 'dr' ? l.amountMinor : -l.amountMinor;
  }
  return v;
}

/** كل خروج نقدي يمر من هنا: لا يُسمح بأن يصبح الصندوق سالباً. */
function needCash(book, cur, m, what) {
  const have = cashBal(book, cur);
  if (m > have) fail(`الصندوق لا يكفي ${what} (المتاح ${fromMinor(have, cur)} ${cur})`);
}

/* ---------- رأس مال المالك ---------- */

/** إيداع نقدي من المالك. يُقيَّد على حساب رأس مال المالك، فيبقى للنقد مصدر مسجّل. */
function injectCapital(ctx, p) {
  const { book, rates } = ctx;
  if (!p.id || !p.date) fail('رقم وتاريخ الإيداع مطلوبان');
  const ref = 'INJ:' + p.id;
  if (book.refs.has(ref)) fail('تكرار: ' + p.id);
  const cur = p.currency;
  const m = toMinor(p.amount, cur);
  if (m <= 0) fail('مبلغ الإيداع يجب أن يكون أكبر من صفر');
  const rm = rateFor(rates, cur, p.date);
  const b = toBase(m, cur, rm);
  const en = commit(book, { ref, date: p.date, memo: 'إيداع رأس مال من المالك', by: p.by || '' },
    [line('cash.' + cur, 'dr', cur, m, b, rm), line('owner_capital', 'cr', cur, m, b, rm)]);
  book.docs.push({ type: 'injection', id: p.id, date: p.date, currency: cur, amountMinor: m, baseMinor: b, entry: en.id });
  return en;
}

/** تحويل نقد من الصندوق إلى المالك؛ تخفيض صافي رأس مال المالك وليس مصروفاً. */
function withdrawOwnerCash(ctx, p) {
  const { book, rates } = ctx;
  if (!p.id || !p.date) fail('رقم وتاريخ التحويل مطلوبان');
  const ref = 'OWNOUT:' + p.id;
  if (book.refs.has(ref)) fail('تكرار: ' + p.id);
  const cur = p.currency;
  const m = toMinor(p.amount, cur);
  if (m <= 0) fail('مبلغ التحويل يجب أن يكون أكبر من صفر');
  needCash(book, cur, m, 'التحويل إلى المالك');
  const rm = rateFor(rates, cur, p.date);
  const b = toBase(m, cur, rm);
  const en = commit(book, { ref, date: p.date, memo: 'تحويل من الصندوق إلى المالك', by: p.by || '' },
    [line('owner_capital', 'dr', cur, m, b, rm), line('cash.' + cur, 'cr', cur, m, b, rm)]);
  book.docs.push({ type: 'owner_withdrawal', id: p.id, date: p.date, currency: cur, amountMinor: m, baseMinor: b, entry: en.id });
  return en;
}

/* ---------- المصاريف التشغيلية ---------- */

/** مصروف مدفوع نقداً، أو على الحساب لمورد أو جهة (يصبح ديناً عليها). */
function expense(ctx, x) {
  const { book, ledger, rates } = ctx;
  if (!x.id || !x.date) fail('رقم وتاريخ المصروف مطلوبان');
  if (!x.category || !String(x.category).trim()) fail('بند المصروف مطلوب');
  const ref = 'EXP:' + x.id;
  if (book.refs.has(ref)) fail('تكرار: ' + x.id);
  const cur = x.currency;
  const m = toMinor(x.amount, cur);
  if (m <= 0) fail('مبلغ المصروف يجب أن يكون أكبر من صفر');
  const rm = rateFor(rates, cur, x.date);
  const b = toBase(m, cur, rm);
  const acc = 'expense:' + String(x.category).trim();
  const jl = [line(acc, 'dr', cur, m, b, rm)];
  if (x.paidNow) {
    needCash(book, cur, m, 'دفع المصروف');
    jl.push(line('cash.' + cur, 'cr', cur, m, b, rm));
  } else {
    if (!x.payee) fail('المصروف على الحساب يحتاج اسم الجهة الدائنة');
    jl.push(line('ap:' + x.payee, 'cr', cur, m, b, rm));
  }
  const en = commit(book, { ref, date: x.date, memo: 'مصروف: ' + x.category + (x.note ? ' — ' + x.note : ''), by: x.by || '' }, jl);
  if (!x.paidNow) {
    ledger.moves.push({ key: 'AP:' + x.payee, party: x.payee, currency: cur, amount: m, base: b, date: x.date, ref });
  }
  book.docs.push({ type: 'expense', id: x.id, date: x.date, category: x.category, payee: x.payee || '', currency: cur,
    amountMinor: m, baseMinor: b, paidNow: !!x.paidNow, entry: en.id });
  return en;
}

/* ---------- مرتجعات ---------- */

function findDoc(book, type, id) {
  const d = book.docs.find((x) => x.type === type && x.id === id);
  if (!d) fail('المستند الأصلي غير موجود: ' + id);
  return d;
}

/** كل سطر مرتجع يُقارن بالمتبقي من الأصل، فلا يُرجَع أكثر مما بيع أو اشتُري. */
function pickReturn(doc, lines) {
  if (!Array.isArray(lines) || !lines.length) fail('لا أصناف للإرجاع');
  return lines.map((l) => {
    const candidates = doc.lines.filter((x) => x.item === l.item && (!l.warehouse || (x.warehouse || 'main') === l.warehouse));
    const o = candidates.find((x) => x.qty > x.retQty) || candidates[0];
    if (!o) fail('الصنف ' + l.item + ' ليس في الفاتورة الأصلية');
    if (!Number.isInteger(l.qty) || l.qty <= 0) fail('كمية الإرجاع يجب أن تكون عدداً صحيحاً أكبر من صفر');
    const left = o.qty - o.retQty;
    if (left <= 0) fail(`المتبقي للإرجاع للصنف ${l.item} يساوي صفراً`);
    if (l.qty > left) fail(`الكمية المرتجعة أكبر من المتبقي للصنف ${l.item} (${left})`);
    const last = l.qty === left;
    return {
      o, item: l.item, qty: l.qty,
      net: last ? o.netMinor - o.retNet : Math.round((o.netMinor * l.qty) / o.qty),
      cost: last ? o.costBase - o.retCost : Math.round((o.costBase * l.qty) / o.qty),
    };
  });
}

/** قيمة المرتجع بالعملة بعد حصة الخصم/المصاريف من الفاتورة. الأخير يُسوّى بالباقي. */
function returnValue(doc, picks) {
  const part = picks.reduce((s, p) => s + p.net, 0);
  const final = doc.retSubMinor + part === doc.subMinor;
  const value = final ? doc.netMinor - doc.retNetMinor : Math.round((part * doc.netMinor) / doc.subMinor);
  return { part, value, final };
}

function applyReturnToDoc(doc, picks, fig, baseAdded) {
  picks.forEach((p) => {
    p.o.retQty += p.qty;
    p.o.retNet += p.net;
    p.o.retCost += p.cost;
  });
  doc.retSubMinor += fig.part;
  doc.retNetMinor += fig.value;
  doc.retBase += baseAdded;
}

/** مرتجع مبيعات: يعكس الإيراد بسعره التاريخي، ويعيد المخزون بتكلفته الأصلية، ويخفّض الذمة أو يُسترد نقداً. */
function saleReturn(ctx, r) {
  const { book, stock, ledger, rates } = ctx;
  if (!r.id || !r.date) fail('رقم التاريخ مطلوبان للمرتجع');
  const ref = 'SRET:' + r.id, refC = 'SRETC:' + r.id;
  if (book.refs.has(ref) || book.refs.has(refC)) fail('تكرار: مستند المرتجع ' + r.id + ' مُسجَّل من قبل');
  const doc = findDoc(book, 'sale', r.origin);
  const cur = doc.currency;
  const picks = pickReturn(doc, r.lines);
  const fig = returnValue(doc, picks);
  const refund = toMinor(r.refund || 0, cur);
  if (refund > fig.value) fail('مبلغ الاسترداد النقدي أكبر من قيمة المرتجع');
  const arMinor = fig.value - refund;
  const key = 'AR:' + doc.party;
  const bal = balance(ledger, key, cur);
  if (arMinor > bal) fail(`المرتجع أكبر من رصيد العميل المستحق (${fromMinor(bal, cur)} ${cur})`);
  // سعر يوم المرتجع لازم فقط إن كان هناك استرداد نقدي يُحوَّل. المرتجع بلا نقد لا يحتاج سعراً جديداً.
  const rmT = refund > 0 ? rateFor(rates, cur, r.date) : doc.rate;
  const bb = baseBalance(ledger, key, cur);
  const Rtot = fig.final ? doc.totalBase - doc.retBase : Math.round((doc.totalBase * fig.value) / doc.netMinor);
  const Rar = arMinor === 0 ? 0 : (arMinor === bal ? bb : Math.round((bb * arMinor) / bal));
  if (refund > 0) needCash(book, cur, refund, 'استرداد نقدي للعميل');
  const b = refund === 0 ? 0 : toBase(refund, cur, rmT);
  const cost = picks.reduce((s, p) => s + p.cost, 0);
  const work = clone(stock);
  const whWork = ctx.warehouseStocks ? clone(ctx.warehouseStocks) : null;
  picks.forEach((p) => { receive(work, p.item, p.qty, p.cost); if (whWork) receive(whWork[p.o.warehouse || 'main'], p.item, p.qty, p.cost); });

  const jl = [line('sales_returns', 'dr', cur, fig.value, Rtot, doc.rate)];
  if (arMinor > 0) jl.push(line('ar:' + doc.party, 'cr', cur, arMinor, Rar, doc.rate));
  if (refund > 0) jl.push(line('cash.' + cur, 'cr', cur, refund, b, rmT));
  const d = Rtot - Rar - b;
  const R1 = { rate: 1, date: r.date, source: 'base' };
  if (d > 0) jl.push(line('fx.gain', 'cr', BASE, d, d, R1));
  if (d < 0) jl.push(line('fx.loss', 'dr', BASE, -d, -d, R1));
  const e = commit(book, { ref, date: r.date, memo: 'مرتجع مبيعات ' + r.id + ' من ' + doc.id, by: r.by || '' }, jl);
  if (cost > 0) {
    commit(book, { ref: refC, date: r.date, memo: 'عكس تكلفة مرتجع ' + r.id, by: r.by || '' },
      [line('inventory', 'dr', BASE, cost, cost, R1), line('cogs', 'cr', BASE, cost, cost, R1)]);
  }
  swapState(stock, work);
  if (whWork) swapState(ctx.warehouseStocks, whWork);
  if (arMinor > 0) ledger.moves.push({ key, party: doc.party, currency: cur, amount: -arMinor, base: -Rar, date: r.date, ref });
  applyReturnToDoc(doc, picks, fig, Rtot);
  const out = {
    type: 'sale_return', id: r.id, origin: doc.id, date: r.date, party: doc.party, currency: cur, rate: rmT,
    valueMinor: fig.value, refundMinor: refund, arMinor, revenueBase: Rtot, cogsBase: cost, entry: e.id,
    lines: picks.map((p) => ({ item: p.item, qty: p.qty, warehouse: p.o.warehouse || 'main', costBase: p.cost })),
  };
  book.docs.push(out);
  return out;
}

/** مرتجع مشتريات: يخرج الصنف من المخزون بتكلفته الأصلية، ويخفّض الدائن أو يُسترد نقداً من المورد. */
function purchaseReturn(ctx, r) {
  const { book, stock, ledger, rates } = ctx;
  if (!r.id || !r.date) fail('رقم وتاريخ المرتجع مطلوبان');
  const ref = 'PRET:' + r.id;
  if (book.refs.has(ref)) fail('تكرار: مستند المرتجع ' + r.id + ' مُسجَّل من قبل');
  const doc = findDoc(book, 'purchase', r.origin);
  const cur = doc.currency;
  const picks = pickReturn(doc, r.lines);
  const fig = returnValue(doc, picks);
  const refund = toMinor(r.refund || 0, cur);
  if (refund > fig.value) fail('مبلغ الاسترداد من المورد أكبر من قيمة المرتجع');
  const apMinor = fig.value - refund;
  const key = 'AP:' + doc.party;
  const bal = balance(ledger, key, cur);
  if (apMinor > bal) fail(`المرتجع أكبر من دين المورد المستحق (${fromMinor(bal, cur)} ${cur})`);
  const rmT = refund > 0 ? rateFor(rates, cur, r.date) : doc.rate;
  const bb = baseBalance(ledger, key, cur);
  const Rap = apMinor === 0 ? 0 : (apMinor === bal ? bb : Math.round((bb * apMinor) / bal));
  const b = refund === 0 ? 0 : toBase(refund, cur, rmT);
  const V = picks.reduce((s, p) => s + p.cost, 0);
  const work = clone(stock);
  const whWork = ctx.warehouseStocks ? clone(ctx.warehouseStocks) : null;
  picks.forEach((p) => {
    const st = work[p.item];
    if (!st || st.qty < p.qty || st.value < p.cost) {
      fail(`المخزون الحالي لا يكفي لإرجاع ${p.item} بتكلفته الأصلية (بيعت كمية منه)`);
    }
    if (whWork) {
      const wh = p.o.warehouse || doc.warehouse || 'main', ws = whWork[wh] && whWork[wh][p.item];
      if (!ws || ws.qty < p.qty || ws.value < p.cost) fail(`مخزون المستودع ${wh} لا يكفي لإرجاع ${p.item}`);
      ws.qty -= p.qty; ws.value -= p.cost;
    }
    st.qty -= p.qty; st.value -= p.cost;
  });
  const R1 = { rate: 1, date: r.date, source: 'base' };
  const jl = [];
  if (apMinor > 0) jl.push(line('ap:' + doc.party, 'dr', cur, apMinor, Rap, doc.rate));
  if (refund > 0) jl.push(line('cash.' + cur, 'dr', cur, refund, b, rmT));
  const d = V - Rap - b;
  if (d > 0) jl.push(line('fx.loss', 'dr', BASE, d, d, R1));
  if (d < 0) jl.push(line('fx.gain', 'cr', BASE, -d, -d, R1));
  jl.push(line('inventory', 'cr', BASE, V, V, R1));
  const e = commit(book, { ref, date: r.date, memo: 'مرتجع مشتريات ' + r.id + ' من ' + doc.id, by: r.by || '' }, jl);
  swapState(stock, work);
  if (whWork) swapState(ctx.warehouseStocks, whWork);
  if (apMinor > 0) ledger.moves.push({ key, party: doc.party, currency: cur, amount: -apMinor, base: -Rap, date: r.date, ref });
  applyReturnToDoc(doc, picks, fig, V);
  const out = {
    type: 'purchase_return', id: r.id, origin: doc.id, date: r.date, party: doc.party, currency: cur, rate: rmT,
    valueMinor: fig.value, refundMinor: refund, apMinor, costBase: V, entry: e.id,
    lines: picks.map((p) => ({ item: p.item, qty: p.qty, warehouse: p.o.warehouse || 'main', costBase: p.cost })),
  };
  book.docs.push(out);
  return out;
}

/* ---------- صرف العملات ---------- */

/** تحويل عملة مقابل أخرى بالمبالغ الفعلية. الفرق بين القيمة الرسمية والفعلية يُقيَّد فرق صرف. */
function exchange(ctx, e) {
  const { book, rates } = ctx;
  if (!e.id || !e.date) fail('رقم وتاريخ العملية مطلوبان');
  if (!isCur(e.sellCur) || !isCur(e.buyCur)) fail('عملة غير معتمدة');
  if (e.sellCur === e.buyCur) fail('العملتان يجب أن تختلفا');
  const ref = 'EXC:' + e.id;
  if (book.refs.has(ref)) fail('تكرار: ' + e.id);
  const sm = toMinor(e.sellAmount, e.sellCur);
  const bm = toMinor(e.buyAmount, e.buyCur);
  if (sm <= 0 || bm <= 0) fail('المبالغ يجب أن تكون أكبر من صفر');
  const rs = rateFor(rates, e.sellCur, e.date);
  const rb = rateFor(rates, e.buyCur, e.date);
  needCash(book, e.sellCur, sm, 'صرف العملة');
  const sb = toBase(sm, e.sellCur, rs);
  const bb = toBase(bm, e.buyCur, rb);
  const d = sb - bb;
  const R1 = { rate: 1, date: e.date, source: 'base' };
  const jl = [line('cash.' + e.buyCur, 'dr', e.buyCur, bm, bb, rb), line('cash.' + e.sellCur, 'cr', e.sellCur, sm, sb, rs)];
  if (d > 0) jl.push(line('fx.loss', 'dr', BASE, d, d, R1));
  if (d < 0) jl.push(line('fx.gain', 'cr', BASE, -d, -d, R1));
  const en = commit(book, { ref, date: e.date, memo: 'صرف عملة ' + e.id, by: e.by || '' }, jl);
  book.docs.push({ type: 'exchange', id: e.id, date: e.date, sell: { cur: e.sellCur, minor: sm }, buy: { cur: e.buyCur, minor: bm }, entry: en.id });
  return en;
}

/* ---------- الشراكات: قيود المساهمة والتسوية والصرف ---------- */

function accountBal(book, acc) {
  let v = 0;
  for (const en of book.entries) for (const l of en.lines) if (l.account === acc) v += l.side === 'dr' ? l.baseMinor : -l.baseMinor;
  return v;
}

function contribute(ctx, c, p) {
  const { book, rates } = ctx;
  if (c.status !== 'active') fail('المساهمة تُسجَّل على عقد نشط فقط');
  if (!p.id || !p.date) fail('رقم وتاريخ المساهمة مطلوبان');
  const cur = p.currency;
  const m = toMinor(p.amount, cur);
  const rm = rateFor(rates, cur, p.date);
  const b = toBase(m, cur, rm);
  const ref = 'CAP:' + p.id;
  if (book.refs.has(ref)) fail('تكرار: ' + p.id);
  const en = commit(book, { ref, date: p.date, memo: 'مساهمة شريك ' + c.partner + ' ' + c.id, by: p.by || '' },
    [line('cash.' + cur, 'dr', cur, m, b, rm), line('partner_capital:' + c.id, 'cr', cur, m, b, rm)]);
  book.docs.push({ type: 'capital', id: p.id, date: p.date, contract: c.id, currency: cur, amountMinor: m, baseMinor: b, entry: en.id });
  return en;
}

/** ترحيل نصيب الشريك المحسوب من settleContract. الخسارة الكاملة للمحل لا تُرحَّل هنا، لأنها مثبتة أصلاً في الحسابات. */
function postSettlement(ctx, c, res, p) {
  const { book } = ctx;
  if (c.status !== 'active') fail('التسوية لعقد نشط فقط');
  if (!p.id || !p.date) fail('رقم وتاريخ التسوية مطلوبان');
  const ref = 'PST:' + p.id;
  if (book.refs.has(ref)) fail('تكرار: ' + p.id);
  const pr = res.partnerProfitBase, pl = res.partnerLossBase;
  if (pr === 0 && pl === 0) fail('لا يوجد نصيب للشريك لترحيله');
  const R1 = { rate: 1, date: p.date, source: 'base' };
  const jl = [];
  if (pr > 0) {
    jl.push(line('profit_allocation', 'dr', BASE, pr, pr, R1));
    jl.push(line('partner_payable:' + c.id, 'cr', BASE, pr, pr, R1));
  }
  if (pl > 0) {
    jl.push(line('partner_loss:' + c.id, 'dr', BASE, pl, pl, R1));
    jl.push(line('partner_capital:' + c.id, 'cr', BASE, pl, pl, R1));
  }
  const en = commit(book, { ref, date: p.date, memo: 'تسوية شريك ' + c.id, by: p.by || '' }, jl);
  book.docs.push({ type: 'partner_settlement', id: p.id, date: p.date, contract: c.id, profitBase: pr, lossBase: pl, entry: en.id });
  return en;
}

/** دفع نصيب الربح المستحق للشريك. لا يُدفع أكثر من المستحق له. */
function payPartner(ctx, c, p) {
  const { book, rates } = ctx;
  if (!p.id || !p.date) fail('رقم وتاريخ الدفع مطلوبان');
  const ref = 'PAY:' + p.id;
  if (book.refs.has(ref)) fail('تكرار: ' + p.id);
  const cur = p.currency;
  const m = toMinor(p.amount, cur);
  const rm = rateFor(rates, cur, p.date);
  const b = toBase(m, cur, rm);
  const owed = -accountBal(book, 'partner_payable:' + c.id);
  needCash(book, cur, m, 'صرف ربح الشريك');
  if (b > owed) fail(`المبلغ أكبر من نصيب الربح المستحق للشريك (${fromMinor(owed, 'YER')} YER)`);
  const R1 = { rate: 1, date: p.date, source: 'base' };
  const en = commit(book, { ref, date: p.date, memo: 'دفع ربح للشريك ' + c.partner, by: p.by || '' },
    [line('partner_payable:' + c.id, 'dr', BASE, b, b, R1), line('cash.' + cur, 'cr', cur, m, b, rm)]);
  book.docs.push({ type: 'partner_payout', id: p.id, date: p.date, contract: c.id, currency: cur, amountMinor: m, baseMinor: b, entry: en.id });
  return en;
}

/* ---------- جرد الصندوق والإقفال ---------- */

/**
 * جرد فعلي للصندوق بعملة. الفرق يُقيَّد: العجز مصروف "عجز صندوق"، والزيادة إيراد "زيادة صندوق".
 * لا يُعدَّل الرصيد الدفتري بصمت: كل فرق له قيد.
 */
function countCash(ctx, c) {
  const { book } = ctx;
  if (!c.id || !c.date) fail('رقم وتاريخ الجرد مطلوبان');
  if (book.closedThrough && c.date <= book.closedThrough) fail('الجرد بتاريخ داخل فترة مُقفلة');
  const cur = c.currency;
  const ref = 'CNT:' + c.id;
  if (book.refs.has(ref)) fail('تكرار: ' + c.id);
  const counted = toMinor(c.counted, cur);
  const book0 = cashBal(book, cur);
  const diff = counted - book0; // موجب = زيادة، سالب = عجز
  const rm = rateFor(ctx.rates, cur, c.date);
  const R1 = { rate: 1, date: c.date, source: 'base' };
  let en = null;
  if (diff !== 0) {
    const b = toBase(Math.abs(diff), cur, rm);
    const jl = diff < 0
      ? [line('cash_short', 'dr', BASE, b, b, R1), line('cash.' + cur, 'cr', cur, -diff, b, rm)]
      : [line('cash.' + cur, 'dr', cur, diff, b, rm), line('cash_over', 'cr', BASE, b, b, R1)];
    en = commit(book, { ref, date: c.date, memo: 'جرد صندوق ' + cur + ' — فرق ' + (diff < 0 ? 'عجز' : 'زيادة'), by: c.by || '' }, jl);
  } else {
    book.refs.add(ref);
  }
  const rec = { type: 'count', id: c.id, date: c.date, currency: cur, bookMinor: book0, countedMinor: counted,
    diffMinor: diff, entry: en ? en.id : null };
  book.docs.push(rec);
  return rec;
}

/**
 * إقفال الفترة حتى تاريخ معين. يتطلب جرداً لكل عملة لها رصيد نقدي، وأن يكون التاريخ بعد الإقفال السابق.
 * بعد الإقفال لا يُرحَّل شيء بتاريخ داخل الفترة، والتصحيح يكون بقيد لاحق.
 */
function closePeriod(ctx, c) {
  const { book } = ctx;
  if (!c.id || !c.through) fail('رقم وتاريخ نهاية الفترة مطلوبان');
  if (book.closedThrough && c.through <= book.closedThrough) {
    fail(`الفترة مُقفلة حتى ${book.closedThrough} من قبل. الإقفال يتقدم للأمام فقط`);
  }
  const curs = Object.keys(CURRENCIES);
  for (const cur of curs) {
    const bal = cashBal(book, cur);
    if (bal === 0) continue;
    const cnt = book.docs.filter((d) => d.type === 'count' && d.currency === cur && d.date <= c.through && d.date >= (book.closedThrough || '0000'));
    if (!cnt.length) fail(`لا يمكن الإقفال: لا يوجد جرد لصندوق ${cur} ضمن هذه الفترة`);
  }
  const rec = { id: c.id, through: c.through, from: book.closedThrough, by: c.by || '', closedAtRef: book.entries.length };
  book.closedThrough = c.through;
  book.closures.push(rec);
  book.docs.push({ type: 'closure', id: c.id, date: c.through, entry: null });
  return rec;
}

module.exports = {
  BASE, CURRENCIES, LOSS_POLICIES,
  toMinor, fromMinor, rateFor, toBase,
  createBook, commit, reverse, trialBalance, accountBal,
  createStock, receive, issue, openingStock, debtAdjustment, DEBT_ADJ, DEBT_ADJ_ACC,
  purchase, sale, invoiceStatuses, SALE_TYPES, saleReturn, purchaseReturn, exchange,
  balance, baseBalance, settle, statement,
  createContract, activateContract, settleContract,
  contribute, postSettlement, payPartner,
  cashBal, injectCapital, withdrawOwnerCash, expense, countCash, closePeriod,
  _clone: clone,
};
