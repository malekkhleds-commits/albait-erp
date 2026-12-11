'use strict';
var KEY = 'albait-erp-TEST-v1';
var LOCKED = ['partner_activate', 'roles', 'owner_injection'];
var PERMS = [
  ['master', 'إدارة الأصناف'], ['rates', 'تسجيل أسعار الصرف'], ['purchase', 'فواتير الشراء'],
  ['sale', 'فواتير البيع'], ['return', 'المرتجعات'], ['exchange', 'صرف العملات'],
  ['settle', 'تسديد الديون'], ['partner_create', 'إنشاء العقود'], ['partner_activate', 'تفعيل العقود (المالك فقط)'],
  ['partner_money', 'مساهمات وتسويات ودفعات الشركاء'], ['reports', 'التقارير والقيود'],
  ['audit', 'عرض سجل التدقيق'], ['roles', 'الصلاحيات والمستخدمين (المالك فقط)'],
  ['expense', 'المصاريف التشغيلية'], ['close', 'جرد الصندوق والإقفال'], ['owner_injection', 'إيداع رأس المال من المالك (المالك فقط)']
];
var TABS = [
  ['dashboard', 'لوحة التحكم', null], ['items', 'الأصناف والأسعار', null], ['excel_import', 'استيراد الأصناف والكميات من Excel', 'master'], ['purchases', 'المشتريات', 'purchase'], ['sales', 'المبيعات', 'sale'],
  ['cash', 'الصندوق والتحويل', 'exchange'], ['expenses', 'المصاريف', 'expense'], ['close', 'الإقفال والجرد', 'close'], ['debts', 'الذمم', 'settle'], ['partners', 'الشراكات', 'partner_create'],
  ['reports', 'القيود والتقارير', 'reports'], ['users', 'الصلاحيات والتدقيق', null], ['backup', 'النسخ الاحتياطي', null], ['settings', 'الإعداد', null]
];
var TAB = 'dashboard';
var DASH = { f: 'all', q: '' };
var LOW_STOCK = 5; /* حد المخزون المنخفض لعرض الشارات فقط، ولا يؤثر على أي قيد */
var NAV_GROUPS = { dashboard: 'الرئيسية', purchases: 'العمليات اليومية', cash: 'الصندوق والمحاسبة', users: 'الإدارة' };
var ICONS = {
  dashboard: 'M4 13h6V4H4zM14 20h6V4h-6zM4 20h6v-3H4z', items: 'M3 7l9-4 9 4-9 4zM3 7v10l9 4 9-4V7', purchases: 'M6 6h15l-2 9H8zM6 6L5 3H2M9 20h.01M17 20h.01',
  sales: 'M3 17l6-6 4 4 8-8M15 7h6v6', excel_import: 'M4 4h16v16H4zM4 9h16M4 14h16M9 4v16', backup: 'M12 3v12M7 10l5 5 5-5M4 20h16', cash: 'M3 7h18v10H3zM12 12h.01M7 12h.01M17 12h.01', expenses: 'M12 3v18M17 7H9.5a2.5 2.5 0 0 0 0 5h5a2.5 2.5 0 0 1 0 5H6',
  close: 'M5 11V8a7 7 0 0 1 14 0v3M5 11h14v10H5z', debts: 'M4 5h16v14H4zM4 10h16M9 15h6', partners: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 11a3 3 0 1 0 0-6M2 20c0-3 3-5 6-5s6 2 6 5M16 15c3 0 6 2 6 5',
  reports: 'M6 3h9l4 4v14H6zM9 12h7M9 16h7', users: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z', settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2-1-2-4-2 1-2-1-1-2H9L8 7 6 8 4 7 2 11l2 1v2l-2 1 2 4 2-1 2 1 1 2h4l1-2 2-1 2 1 2-4-2-1z'
};
function ico(k) { return '<svg viewBox="0 0 24 24"><path d="' + (ICONS[k] || ICONS.reports) + '"/></svg>'; }
var ST = null;
var DEBT = { kind: 'AR', party: '', cur: 'SAR', from: '', to: '', status: 'all', q: '', pane: 'settle', entry: '', last: null };
var DEFAULT_EXP_CATS = ['إيجار', 'رواتب', 'كهرباء وماء', 'نقل', 'صيانة', 'متنوعة'];
var REP = { kind: 'pl', from: '', to: '', cur: 'SAR', group: 'day' };
var DEFAULT_ROLES = {
  manager: ['master', 'rates', 'purchase', 'sale', 'return', 'exchange', 'expense', 'settle', 'partner_create', 'reports'],
  accountant: ['rates', 'purchase', 'sale', 'return', 'exchange', 'expense', 'close', 'settle', 'partner_money', 'reports', 'audit']
};

var DEFAULT_SHOP = { name: 'محل البيت الراقي', tagline: 'للأدوات المنزلية', address: '', phone: '', taxNo: '', logo: '', defaultCur: 'SAR', units: { 'شدة': 0, 'كرتون': 0 } };
function $(s) { return document.querySelector(s); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
  return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function defaultUsers() {
  return [{ id: 'u1', name: 'المالك', role: 'owner' }, { id: 'u2', name: 'المدير', role: 'manager' }, { id: 'u3', name: 'المحاسب', role: 'accountant' }];
}
function fresh() {
  return { test: true, book: ERP.createBook(), stock: ERP.createStock(), ledger: { moves: [] },
    rates: [], items: {}, contracts: [], users: defaultUsers(), roles: JSON.parse(JSON.stringify(DEFAULT_ROLES)),
    audit: [], me: 'u1', expCats: DEFAULT_EXP_CATS.slice(), shop: JSON.parse(JSON.stringify(DEFAULT_SHOP)) };
}
function normalize(d) {
  var f = fresh();
  Object.keys(f).forEach(function (k) { if (d[k] === undefined) d[k] = f[k]; });
  return d;
}
function save() {
  localStorage.setItem(KEY, JSON.stringify(ST, function (k, v) { return v instanceof Set ? { __set: Array.from(v) } : v; }));
}
function load() {
  try {
    var raw = localStorage.getItem(KEY);
    if (!raw) return fresh();
    var d = JSON.parse(raw, function (k, v) { return v && v.__set ? new Set(v.__set) : v; });
    if (!d.test) return fresh();
    return normalize(d);
  } catch (e) { return fresh(); }
}
function ctx() { return { book: ST.book, stock: ST.stock, ledger: ST.ledger, rates: ST.rates }; }
function fmt(minor, cur) {
  var d = ERP.CURRENCIES[cur];
  return Number(ERP.fromMinor(minor, cur)).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
}
function todayIso() {
  var t = new Date();
  return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
}
function nextId(prefix, type) {
  var n = ST.book.docs.filter(function (d) { return d.type === type; }).length + 1;
  return prefix + '-' + String(n).padStart(4, '0');
}
function nextSet() {
  var n = ST.book.entries.filter(function (e) { return e.ref.indexOf('SET:') === 0; }).length + 1;
  return 'SET-' + String(n).padStart(4, '0');
}
function me() { return ST.users.filter(function (u) { return u.id === ST.me; })[0] || ST.users[0]; }
function can(p) {
  var u = me();
  if (!u) return false;
  if (u.role === 'owner') return true;
  if (LOCKED.indexOf(p) >= 0) return false;
  return (ST.roles[u.role] || []).indexOf(p) >= 0;
}
function audit(action, ref, status, extra) {
  var e = { id: 'A' + String(ST.audit.length + 1).padStart(5, '0'), at: new Date().toISOString(), user: me().name,
    action: action, ref: ref || '', status: status };
  Object.keys(extra || {}).forEach(function (k) { e[k] = extra[k]; });
  ST.audit.push(e);
}
function toast(msg, isErr) {
  var d = document.createElement('div');
  d.className = 't' + (isErr ? ' e' : '');
  d.textContent = msg;
  $('#toast').appendChild(d);
  setTimeout(function () { d.remove(); }, 4000);
}
/* كل عملية: صلاحية، ثم تنفيذ، ثم سجل تدقيق وحفظ. النواة تُلغي كل تغيير عند الخطأ، فالحالة تبقى سليمة. */
function run(fn, okMsg, perm, action) {
  if (perm && !can(perm)) {
    audit(action || perm, '', 'مرفوضة: لا صلاحية');
    save();
    toast('لا تملك صلاحية هذه العملية', true);
    return false;
  }
  try {
    var msg = fn();
    audit(action || 'عملية', typeof msg === 'string' ? msg : '', 'معتمدة');
    save();
    render();
    toast(okMsg || 'تم الحفظ');
    return true;
  } catch (e) {
    audit((action || 'عملية') + ' (رُفضت)', '', 'مرفوضة: ' + (e.message || e));
    save();
    toast(e.message || String(e), true);
    return false;
  }
}
function itemOpts(withStock) {
  var keys = Object.keys(ST.items);
  if (!keys.length) return '<option value="">— أضف صنفاً أولاً —</option>';
  return keys.map(function (k) {
    var it = ST.items[k], s = ST.stock[k];
    return '<option value="' + esc(k) + '">' + esc(it.name) + ' (' + esc(k) + ')' + (withStock ? ' · متوفر ' + (s ? s.qty : 0) : '') + '</option>';
  }).join('');
}
function lineRow(withStock) {
  return '<div class="ln"><select class="it">' + itemOpts(withStock) + '</select>' +
    '<input class="qt" type="number" min="1" step="1" placeholder="الكمية" style="width:110px">' +
    '<input class="pr" inputmode="decimal" placeholder="سعر الوحدة" style="width:130px">' +
    '<button type="button" class="x" onclick="this.parentNode.remove()">حذف</button></div>';
}
function retRow() {
  return '<div class="ln rt"><select class="it">' + itemOpts(false) + '</select>' +
    '<input class="qt" type="number" min="1" step="1" placeholder="كمية الإرجاع" style="width:140px">' +
    '<button type="button" class="x" onclick="this.parentNode.remove()">حذف</button></div>';
}
function readLines() {
  return Array.prototype.map.call(document.querySelectorAll('#lines .ln'), function (r) {
    return { item: r.querySelector('.it').value, qty: Number(r.querySelector('.qt').value), unitPrice: r.querySelector('.pr').value };
  });
}
function readRet() {
  return Array.prototype.map.call(document.querySelectorAll('#rlines .rt'), function (r) {
    return { item: r.querySelector('.it').value, qty: Number(r.querySelector('.qt').value) };
  });
}
function addLine(withStock) { $('#lines').insertAdjacentHTML('beforeend', lineRow(withStock)); }
function addRet() { $('#rlines').insertAdjacentHTML('beforeend', retRow()); }
function accLabel(a) {
  var map = { inventory: 'المخزون', revenue: 'إيرادات المبيعات', sales_returns: 'مردودات المبيعات', cogs: 'تكلفة البضاعة المباعة',
    'fx.gain': 'أرباح فروق الصرف', 'fx.loss': 'خسائر فروق الصرف', profit_allocation: 'تخصيص أرباح الشركاء' };
  if (map[a]) return map[a];
  if (a.indexOf('cash.') === 0) return 'الصندوق ' + a.slice(5);
  if (a.indexOf('expense:') === 0) return 'مصروف: ' + a.slice(8);
  if (a === 'owner_capital') return 'رأس مال المالك';
  if (a === 'cash_short') return 'عجز صندوق';
  if (a === 'cash_over') return 'زيادة صندوق';
  if (a === 'debt_adj_income') return 'إيرادات تسويات الذمم';
  if (a === 'debt_adj_expense') return 'مصروفات تسويات الذمم';
  if (a.indexOf('ar:') === 0) return 'ذمم عميل: ' + a.slice(3);
  if (a.indexOf('ap:') === 0) return 'ذمم مورد: ' + a.slice(3);
  if (a.indexOf('partner_capital:') === 0) return 'رأس مال الشريك ' + a.slice(16);
  if (a.indexOf('partner_payable:') === 0) return 'مستحق الشريك ' + a.slice(16);
  if (a.indexOf('partner_loss:') === 0) return 'خسارة الشريك ' + a.slice(13);
  return a;
}
function partyList(kind) {
  var s = {};
  ST.ledger.moves.forEach(function (m) { if (m.key.indexOf(kind + ':') === 0) s[m.party] = 1; });
  ST.book.docs.forEach(function (d) { if (kind === 'AP' && d.type === 'purchase') s[d.party] = 1; if (kind === 'AR' && d.type === 'sale') s[d.party] = 1; });
  return Object.keys(s);
}
function datalist(id, arr) {
  return '<datalist id="' + id + '">' + arr.map(function (x) { return '<option value="' + esc(x) + '">'; }).join('') + '</datalist>';
}
function denied(p) {
  return '<div class="card"><p class="note">لا تملك صلاحية هذا القسم (' + esc((PERMS.filter(function (x) { return x[0] === p; })[0] || [0, p])[1]) + '). اطلب من المالك تعديل صلاحياتك.</p></div>';
}
function setOf(t) { return ST.book.docs.filter(function (d) { return d.type === t; }); }

/* ---------- الباركود: توليد وتحقق وتعديل ورسم وملصقات ----------
   منطق هذا القسم يعمل على ST.items مباشرة ولا يعتمد على الواجهة، ليُختبر بمعزل عنها.
   لا يغيّر أي قيد محاسبي أو مخزوني: الباركود بيان وصفي فقط، والفواتير تربط بالرمز الداخلي. */
var BC_PREFIX = '200';                         // نطاق 200–299 مخصّص للاستخدام الداخلي حسب GS1
var BC_RE = /^[0-9A-Za-z\-]{1,32}$/;           // نفس قاعدة استيراد Excel
var LBL_SIZES = {
  l58: { name: '58 × 40 مم (ملصق كبير)', w: 58, h: 40 },
  m50: { name: '50 × 30 مم (ملصق متوسط)', w: 50, h: 30 },
  s38: { name: '38 × 25 مم (ملصق صغير)', w: 38, h: 25 },
  a4: { name: 'ورقة A4 بثلاثة أعمدة (63.5 × 33.9 مم لكل ملصق)', w: 63.5, h: 33.9, a4: true }
};
var LBL = { size: 'm50', copies: 1, price: true };
var BCUI = { q: '', sel: '' };
var C128 = ['212222','222122','222221','121223','121322','131222','122213','122312','132212','221213','221312','231212','112232','122132','122231','113222','123122','123221','223211','221132','221231','213212','223112','312131','311222','321122','321221','312212','322112','322211','212123','212321','232121','111323','131123','131321','112313','132113','132311','211313','231113','231311','112133','112331','132131','113123','113321','133121','313121','211331','231131','213113','213311','213131','311123','311321','331121','312113','312311','332111','314111','221411','431111','111224','111422','121124','121421','141122','141221','112214','112412','122114','122411','142112','142211','241211','221114','413111','241112','134111','111242','121142','121241','114212','124112','124211','411212','421112','421211','212141','214121','412121','111143','111341','131141','114113','114311','411113','411311','113141','114131','311141','411131','211412','211214','211232','2331112'];

function jsArg(v) { return esc(JSON.stringify(String(v))); }   // لتمرير نص آمن داخل onclick
function bcCheckDigit(d12) {
  var s = 0;
  for (var i = 0; i < 12; i++) s += Number(d12.charAt(i)) * (i % 2 ? 3 : 1);
  return String((10 - (s % 10)) % 10);
}
function bcOwner(v, exceptCode) {
  var keys = Object.keys(ST.items);
  for (var i = 0; i < keys.length; i++) {
    if (keys[i] !== exceptCode && ST.items[keys[i]].barcode === v) return keys[i];
  }
  return null;
}
function bcValidate(v, code) {
  if (!v) return '';
  if (!BC_RE.test(v)) throw new Error('الباركود يقبل أرقاماً وحروفاً لاتينية وشرطة فقط، وبحد أقصى 32 خانة');
  var owner = bcOwner(v, code);
  if (owner) throw new Error('الباركود مستخدم لصنف آخر (' + owner + ')');
  return v;
}
/* الباركود التالي: 13 خانة بصيغة EAN-13 برقم تحقق صحيح، ويتجاوز أي باركود مستخدم */
function bcNext() {
  var max = 0;
  Object.keys(ST.items).forEach(function (k) {
    var b = ST.items[k].barcode || '';
    if (/^200\d{10}$/.test(b)) max = Math.max(max, Number(b.slice(3, 12)));
  });
  for (var n = max + 1; n <= 999999999; n++) {
    var d12 = BC_PREFIX + String(n).padStart(9, '0');
    var v = d12 + bcCheckDigit(d12);
    if (!bcOwner(v, '')) return v;
  }
  throw new Error('نفدت الباركودات التلقائية');
}
/* تعديل باركود صنف موجود. يرفض التكرار والصيغة الخاطئة، ويعيد الباركود السابق */
function bcSet(code, v) {
  if (!ST.items[code]) throw new Error('الصنف غير موجود');
  v = String(v == null ? '' : v).trim();
  bcValidate(v, code);
  var old = ST.items[code].barcode || '';
  ST.items[code].barcode = v;
  return old;
}
/* يملأ الأصناف التي لا باركود لها فقط؛ لا يمس أي صنف لديه باركود */
function bcAssignMissing() {
  var n = 0;
  Object.keys(ST.items).forEach(function (k) {
    if (!ST.items[k].barcode) { ST.items[k].barcode = bcNext(); n++; }
  });
  return n;
}
function bcCodesWithBarcode() { return Object.keys(ST.items).filter(function (k) { return !!ST.items[k].barcode; }); }

/* Code 128 مجموعة B: تغطي كل الأرقام والحروف اللاتينية والرموز المطبوعة */
function code128Pattern(text) {
  var vals = [104];                                   // Start B
  for (var i = 0; i < text.length; i++) {
    var c = text.charCodeAt(i);
    if (c < 32 || c > 126) throw new Error('محرف غير مدعوم في الباركود: ' + text.charAt(i));
    vals.push(c - 32);
  }
  var sum = vals[0];                                  // المجموع يبدأ بقيمة Start B (104)
  for (var j = 1; j < vals.length; j++) sum += vals[j] * j;
  vals.push(sum % 103);
  return vals.map(function (v) { return C128[v]; }).join('') + C128[106];
}
function bcSvg(text, cls) {
  var pat = code128Pattern(String(text)), x = 10, rects = '';   // 10 وحدات منطقة هادئة
  for (var i = 0; i < pat.length; i++) {
    var w = Number(pat.charAt(i));
    if (i % 2 === 0) rects += '<rect x="' + x + '" y="0" width="' + w + '" height="60"/>';
    x += w;
  }
  return '<div class="' + cls + '"><svg viewBox="0 0 ' + (x + 10) + ' 60" preserveAspectRatio="none" role="img" aria-label="باركود ' +
    esc(text) + '"><g fill="#000">' + rects + '</g></svg></div>';
}

/* ---------- الأصناف: بحث وتفاصيل وتعديل الباركود ---------- */
function itemTableHtml() {
  var q = BCUI.q.trim().toLowerCase();
  var rows = Object.keys(ST.items).filter(function (k) {
    var it = ST.items[k];
    return !q || (it.name + ' ' + k + ' ' + (it.barcode || '')).toLowerCase().indexOf(q) >= 0;
  }).map(function (k) {
    var it = ST.items[k], s = ST.stock[k];
    var sale = it.sale ? fmt(it.sale.minor, it.sale.cur) + ' ' + it.sale.cur : '—';
    return '<tr' + (BCUI.sel === k ? ' class="sel"' : '') + '><td>' + esc(it.name) + '</td><td class="n">' + esc(k) +
      '</td><td class="n">' + esc(it.barcode || '—') + '</td><td>' + esc(it.unit || 'قطعة') + '</td><td class="n">' + esc(sale) +
      '</td><td class="n">' + (s ? s.qty : 0) + '</td><td><button type="button" onclick="bcSelect(' + jsArg(k) + ')">تفاصيل</button></td></tr>';
  }).join('');
  var empty = Object.keys(ST.items).length ? 'لا أصناف مطابقة للبحث' : 'لا توجد أصناف';
  return '<table><tr><th>الاسم</th><th class="n">الرمز</th><th class="n">الباركود</th><th>الوحدة</th><th class="n">سعر البيع</th>' +
    '<th class="n">المتوفر</th><th></th></tr>' + (rows || '<tr><td colspan="7" class="note">' + empty + '</td></tr>') + '</table>';
}
function itemSearch(v) {
  BCUI.q = v;
  var el = document.getElementById('itemTable');
  if (el) el.innerHTML = itemTableHtml();
}
function bcSelect(k) { BCUI.sel = k || ''; render(); }
function bcFill(id, v) {
  var el = document.getElementById(id);
  if (el) el.value = v === undefined ? bcNext() : v;
}
function itemDetail(code) {
  var it = ST.items[code], s = ST.stock[code];
  if (!it) return '';
  var sale = it.sale ? fmt(it.sale.minor, it.sale.cur) + ' ' + it.sale.cur : '—';
  var bc = it.barcode ? bcSvg(it.barcode, 'bc-img') + '<div class="num bc-txt">' + esc(it.barcode) + '</div>'
    : '<p class="note">لا يوجد باركود لهذا الصنف بعد.</p>';
  var edit = can('master') ?
    '<h3>تعديل الباركود</h3>' +
    '<form class="g" onsubmit="return saveItemBarcode(this)">' +
    '<label>الباركود<input name="bc" id="itemBcIn" value="' + esc(it.barcode || '') + '" style="width:200px"></label>' +
    '<button class="p">حفظ الباركود</button></form>' +
    '<div class="g" style="margin-bottom:8px"><button type="button" onclick="scanInto(\'#itemBcIn\')">مسح بالكاميرا</button>' +
    '<button type="button" onclick="bcFill(\'itemBcIn\')">توليد باركود جديد</button>' +
    '<button type="button" onclick="bcFill(\'itemBcIn\',\'\')">إفراغ الحقل</button></div>' +
    '<p class="note">تغيير الباركود لا يؤثر على الكمية أو القيود أو الفواتير السابقة، لأن الفواتير تربط بالرمز الداخلي للصنف. ويُسجَّل كل تغيير في سجل العمليات.</p>' : '';
  var packsEdit = can('master') && unitList().length > 1 ? '<h3>وحدات الشراء لهذا الصنف</h3>' +
    '<form class="g" onsubmit="return saveItemPacks(this)">' +
    unitList().slice(1).map(function (u, i) {
      return '<label>عدد الحبات في ' + esc(u) + '<input name="p' + i + '" inputmode="numeric" value="' + esc((it.packs && it.packs[u]) || '') + '" placeholder="الإعداد العام" style="width:130px"></label>';
    }).join('') +
    '<button class="p">حفظ الوحدات</button></form>' +
    '<p class="note">اتركه فارغاً ليطبَّق الإعداد العام (وحدات الكميات في الإعدادات). الحبة هي الوحدة الأساسية للمخزون والبيع، وتغيير العدد لا يغيّر المخزون الحالي.</p>' : '';
  return '<div class="card"><div class="g" style="justify-content:space-between;align-items:center">' +
    '<h2>تفاصيل الصنف: ' + esc(it.name) + '</h2><button type="button" onclick="bcSelect(\'\')">إغلاق التفاصيل</button></div>' +
    '<div class="split"><div><table><tr><th>الرمز الداخلي</th><td class="n">' + esc(code) + '</td></tr>' +
    '<tr><th>الوحدة</th><td>' + esc(it.unit || 'قطعة') + '</td></tr>' +
    '<tr><th>وحدات الشراء</th><td>' + esc(packText(it)) + '</td></tr>' +
    '<tr><th>سعر البيع</th><td class="n">' + esc(sale) + '</td></tr>' +
    '<tr><th>المتوفر</th><td class="n">' + (s ? s.qty : 0) + '</td></tr></table></div>' +
    '<div><h3>الباركود</h3>' + bc + '</div></div>' + edit + packsEdit +
    '<div class="g" style="margin-top:10px"><button class="p" type="button" onclick="printLabels([' + jsArg(code) + '])">طباعة ملصق هذا الصنف</button></div></div>';
}
function saveItemBarcode(f) {
  var code = BCUI.sel, v = f.bc.value.trim();
  run(function () {
    if (!ST.items[code]) throw new Error('الصنف غير موجود');
    var old = bcSet(code, v);
    return 'باركود الصنف ' + code + ': من «' + (old || '—') + '» إلى «' + (v || '—') + '»';
  }, 'تم حفظ الباركود', 'master', 'تعديل باركود صنف');
  return false;
}
function bcAssignAll() {
  run(function () {
    var n = bcAssignMissing();
    if (!n) throw new Error('كل الأصناف لديها باركود بالفعل');
    return 'إنشاء ' + n + ' باركود للأصناف التي لا باركود لها، دون تغيير أي باركود قائم';
  }, 'تم إنشاء الباركودات', 'master', 'إنشاء باركود للأصناف الموجودة');
  return false;
}
function printLabels(codes) {
  var list = (codes || []).filter(function (k) { return ST.items[k] && ST.items[k].barcode; });
  if (!list.length) { toast('لا يوجد صنف بباركود لطباعته', true); return; }
  pvOpen({ kind: 'labels', ref: pvRefNo('LBL'), lblItems: list });
}

/* ---------- البحث عن الصنف في الفاتورة ---------- */
/* الباركود مطابق تماماً أولاً، ثم الرمز، ثم الاسم (يحتوي النص) */
function bcFindItems(q) {
  q = String(q == null ? '' : q).trim();
  if (!q) return [];
  var ql = q.toLowerCase(), keys = Object.keys(ST.items);
  var exact = keys.filter(function (k) { return ST.items[k].barcode === q || k.toLowerCase() === ql; });
  if (exact.length) return exact;
  if (/^\d{8,}$/.test(q)) return [];   // رقم يشبه الباركود ولا يطابق صنفاً: لا تبحث في الأسماء
  return keys.filter(function (k) { return ST.items[k].name.toLowerCase().indexOf(ql) >= 0; });
}
function sbcSuggest(v) {
  var box = document.getElementById('saleBcRes');
  if (!box) return;
  box.innerHTML = bcFindItems(v).slice(0, 8).map(function (k) {
    return '<button type="button" onclick="bcAddToSale(' + jsArg(k) + ')">' + esc(ST.items[k].name) + ' (' + esc(k) + ')</button>';
  }).join('');
}
function lookupBc(v) {
  var m = bcFindItems(v);
  if (!m.length) {
    // تُفرغ الخانة دائماً: وإلا التصق المسح التالي بالقراءة الفاشلة وفشل هو أيضاً
    toast('لا يوجد صنف يطابق: ' + v, true);
    var i = document.getElementById('saleBc');
    if (i) { i.value = ''; sbcSuggest(''); i.focus(); }
    return;
  }
  if (m.length > 1) { sbcSuggest(v); toast('أكثر من صنف يطابق البحث، اختر من القائمة', true); return; }
  bcAddToSale(m[0]);
}
function saleCurr() {
  var l = document.getElementById('lines'), f = l && l.closest('form');   // الـdiv لا يملك .form، لذا نصعد إلى النموذج
  return f && f.c ? f.c.value : 'YER';   // البيع دائماً بالريال اليمني
}
/* يضيف الصنف إلى الفاتورة: إن كان موجوداً تزيد كميته، وإلا يُملأ سطر فارغ أو يُضاف سطر جديد.
   سعر البيع يُملأ تلقائياً إن كانت عملته هي عملة الفاتورة، ويبقى قابلاً للتعديل. */
function bcAddToSale(k) {
  var it = ST.items[k];
  if (!it) return;
  var cur = saleCurr();
  var same = Array.prototype.filter.call(document.querySelectorAll('#lines .ln'), function (r) { return r.querySelector('.it').value === k; })[0];
  var row = same;
  if (!row) {
    var all = document.querySelectorAll('#lines .ln'), last = all[all.length - 1];
    if (last && !last.querySelector('.qt').value && !last.querySelector('.pr').value) row = last;
    else { addLine(true); all = document.querySelectorAll('#lines .ln'); row = all[all.length - 1]; }
  }
  row.querySelector('.it').value = k;
  var q = row.querySelector('.qt'), p = row.querySelector('.pr');
  q.value = same ? (Number(q.value) || 0) + 1 : 1;
  var ym = itemYerPrice(it);
  if (!same && !p.value && cur === 'YER' && ym !== null) p.value = ERP.fromMinor(ym, 'YER');
  var i = document.getElementById('saleBc');
  if (i) { i.value = ''; i.focus(); }
  var b = document.getElementById('saleBcRes');
  if (b) b.innerHTML = '';
  toast('أُضيف: ' + it.name + ' × ' + q.value + (p.value ? '' : ' — أدخل سعر الوحدة'), !p.value);
}

/* ---------- ملصقات الطباعة ---------- */
function lblSet(k, v) {
  if (k === 'copies') LBL.copies = Math.max(1, Math.min(200, parseInt(v, 10) || 1));
  else LBL.price = !!v;
  pvRefresh();
}
function labelTools() {
  var opts = Object.keys(LBL_SIZES).map(function (k) {
    return '<option value="' + k + '"' + (LBL.size === k ? ' selected' : '') + '>' + LBL_SIZES[k].name + '</option>';
  }).join('');
  var warn = LBL_SIZES[LBL.size].w < 45 ? '<p class="note">الباركود على ملصق بعرض أقل من 45 مم يصبح دقيقاً، وقد لا تقرؤه بعض القارئات. اختر ملصقاً أكبر، أو اطبع ورقة A4 واختبرها أولاً.</p>' : '';
  return '<p class="note">تُطبع كل ملصقة بالمقاس المختار. للطابعات الحرارية (ملصقات لفائف) اختر المقاس المطابق لملصقك، واطبع دون هوامش.</p>' +
    '<div class="g"><label>مقاس الملصق<select onchange="LBL.size=this.value;pvDraw()">' + opts + '</select></label>' +
    '<label>عدد النسخ لكل صنف<input type="number" min="1" max="200" value="' + LBL.copies + '" oninput="lblSet(\'copies\',this.value)" style="width:110px"></label>' +
    '<label style="flex-direction:row;align-items:center"><input type="checkbox"' + (LBL.price ? ' checked' : '') + ' onchange="lblSet(\'price\',this.checked)"> إظهار سعر البيع بالريال اليمني</label></div>' + warn +
    '<p class="note">للطباعة من الهاتف أو الكمبيوتر: اضغط «طباعة» ثم اختر الطابعة، أو «حفظ PDF» لحفظه ملفاً.</p>';
}
function lblCell(it) {
  var ym = itemYerPrice(it);
  var price = LBL.price && ym !== null ? '<div class="lbl-p">' + esc(fmt(ym, 'YER')) + ' YER</div>' : '';
  return '<div class="lbl"><div class="lbl-n">' + esc(it.name) + '</div>' + bcSvg(it.barcode, 'lbl-bc') +
    '<div class="lbl-t">' + esc(it.barcode) + '</div>' + price + '</div>';
}
function pvLabelsSheet() {
  var sz = LBL_SIZES[LBL.size] || LBL_SIZES.m50, cells = [];
  (PV.lblItems || []).forEach(function (code) {
    var it = ST.items[code];
    if (!it || !it.barcode) return;
    for (var c = 0; c < LBL.copies; c++) cells.push(lblCell(it));
  });
  if (!cells.length) return '<p class="note">لا توجد أصناف لها باركود للطباعة.</p>';
  var style = '--gw:' + (sz.a4 ? 190.5 : sz.w) + 'mm;--lw:' + sz.w + 'mm;--lh:' + sz.h + 'mm';
  return '<div class="lbl-grid' + (sz.a4 ? '' : ' lbl-roll') + '" style="' + style + '">' + cells.join('') + '</div>';
}
function lblPageCss() {
  var sz = LBL_SIZES[LBL.size] || LBL_SIZES.m50;
  return sz.a4 ? '@page{size:A4;margin:10mm 7mm}' : '@page{size:' + sz.w + 'mm ' + sz.h + 'mm;margin:0}';
}

/* ---------- الأصناف والأسعار ---------- */
function vItems() {
  var rates = ST.rates.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
  var ratesRows = rates.map(function (r) {
    return '<tr><td>' + esc(r.date) + '</td><td>' + esc(r.currency) + '</td><td class="n">' + esc(r.rate) + '</td><td>' + esc(r.source) + '</td></tr>';
  }).join('');
  var missing = Object.keys(ST.items).filter(function (k) { return !ST.items[k].barcode; }).length;
  var addForm = can('master') ? '<form class="g" onsubmit="return addItem(this)">' +
      '<label>الاسم<input name="n" required placeholder="مثال: زيت"></label>' +
      '<label>الرمز الداخلي<input name="c" required placeholder="مثال: OIL1" style="width:120px"></label>' +
      '<label>الباركود<input name="b" id="barcodeIn" placeholder="فارغ = توليد تلقائي" style="width:190px"></label>' +
      '<label style="flex-direction:row;align-items:center"><input type="checkbox" name="auto" checked> توليد تلقائي إن ترك فارغاً</label>' +
      '<button class="p">إضافة الصنف</button></form>' +
      '<div class="g" style="margin-bottom:8px"><button type="button" onclick="scanInto(\'#barcodeIn\')">مسح بالكاميرا</button>' +
      '<button type="button" onclick="bcFill(\'barcodeIn\')">توليد باركود جديد</button></div>' +
      '<p class="note">المسح بالكاميرا يعمل فقط في متصفح يدعم BarcodeDetector (مثل Chrome على Android). في غيره أدخل الباركود يدوياً. إن أزلت خيار التوليد التلقائي يُحفظ الصنف دون باركود إن تُرك الحقل فارغاً.</p>' : '';
  var tools = '<div class="g" style="margin:8px 0">' +
    '<label>بحث بالاسم أو الرمز أو الباركود<input type="search" value="' + esc(BCUI.q) + '" oninput="itemSearch(this.value)" style="width:260px"></label>' +
    '<button type="button" onclick="printLabels(bcCodesWithBarcode())">طباعة ملصقات الأصناف المرمّزة</button>' +
    (can('master') && missing ? '<button type="button" onclick="bcAssignAll()">إنشاء باركود للأصناف غير المرمّزة (' + missing + ')</button>' : '') +
    '</div>';
  return (can('rates') ? '<div class="card"><h2>أسعار الصرف</h2>' +
    '<p class="note">سعر الصرف يُدخله المالك أو المحاسب يدوياً لكل عملة وتاريخ. لا يوجد سعر افتراضي، ولا يُستخدم سعر يوم آخر. الريال اليمني هو العملة الأساسية.</p>' +
    '<form class="g" onsubmit="return addRate(this)">' +
    '<label>العملة<select name="c"><option>SAR</option><option>USD</option><option>OMR</option><option>AED</option></select></label>' +
    '<label>التاريخ<input type="date" name="d" required value="' + todayIso() + '"></label>' +
    '<label>يمني لكل وحدة<input name="r" inputmode="decimal" required placeholder="مثال 400" style="width:130px"></label>' +
    '<label>المصدر<input name="s" required value="إدخال المالك"></label>' +
    '<button class="p">حفظ السعر</button></form>' : '') +
    '<table style="margin-top:10px"><tr><th>التاريخ</th><th>العملة</th><th class="n">سعر</th><th>المصدر</th></tr>' + (ratesRows || '<tr><td colspan="4" class="note">لا توجد أسعار بعد</td></tr>') + '</table></div>' +
    '<div class="card"><h2>الأصناف</h2>' + (BCUI.sel && ST.items[BCUI.sel] ? itemDetail(BCUI.sel) : '') +
    addForm + tools + '<div id="itemTable">' + itemTableHtml() + '</div></div>';
}
function addRate(f) {
  var r = String(f.r.value).trim(), cur = f.c.value, d = f.d.value;
  return run(function () {
    if (!(Number(r) > 0)) throw new Error('السعر يجب أن يكون أكبر من صفر');
    if (ST.rates.some(function (x) { return x.currency === cur && x.date === d; })) throw new Error('يوجد سعر مسجل لهذه العملة في هذا التاريخ، ولا يُستبدل');
    ST.rates.push({ currency: cur, date: d, rate: String(Number(r)), source: f.s.value.trim() });
    return 'سعر ' + cur + ' ' + d + ' = ' + Number(r);
  }, 'تم حفظ سعر الصرف', 'rates', 'تسجيل سعر صرف') || false;
}
function addItem(f) {
  var code = f.c.value.trim(), bc = f.b.value.trim();
  return run(function () {
    if (ST.items[code]) throw new Error('الرمز مستخدم لصنف آخر');
    if (!bc && f.auto && f.auto.checked) bc = bcNext();
    bcValidate(bc, code);
    ST.items[code] = { code: code, name: f.n.value.trim(), barcode: bc };
    return code;
  }, 'تمت إضافة الصنف', 'master', 'إضافة صنف') || false;
}
function scanInto(sel) {
  if (!('BarcodeDetector' in window) || !navigator.mediaDevices) {
    toast('المتصفح لا يدعم المسح بالكاميرا. أدخل الباركود يدوياً.', true); return;
  }
  var det = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'code_128', 'qr_code'] });
  navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then(function (stream) {
    var v = document.createElement('video');
    v.setAttribute('playsinline', ''); v.srcObject = stream; v.play().catch(function () {});
    var box = document.createElement('div');
    box.className = 'card'; box.style.position = 'fixed'; box.style.inset = '10px'; box.style.zIndex = 60;
    box.appendChild(v);
    var stop = document.createElement('button'); stop.textContent = 'إغلاق'; box.appendChild(stop);
    document.body.appendChild(box);
    function end() { stream.getTracks().forEach(function (t) { t.stop(); }); box.remove(); }
    stop.onclick = end;
    (function loop() {
      if (!box.isConnected) return;
      det.detect(v).then(function (codes) {
        if (codes.length) {
          var el = document.querySelector(sel);
          if (el) el.value = codes[0].rawValue;
          end(); toast('تم قراءة الباركود: ' + codes[0].rawValue);
          if (sel === '#saleBc') lookupBc(codes[0].rawValue);
        } else setTimeout(loop, 250);
      }).catch(function () { setTimeout(loop, 250); });
    })();
  }).catch(function () { toast('تعذّر الوصول إلى الكاميرا', true); });
}
/* ---------- المشتريات ---------- */
/* ---------- وحدات الشراء: حبة (الأساس) / شدة / كرتون ----------
   المخزون والبيع يبقيان بالحبة. الشراء بالشدة أو الكرتون يُحوَّل إلى حبات بعدد الحبات المسجّل للصنف،
   وسعر الوحدة يُقسم على هذا العدد ولا يُقبل إن لم يقبل القسمة بدقة عملة الفاتورة. */
function unitList() { return ['حبة'].concat(Object.keys(shopInfo().units || {})); }
function unitFactorGlobal(unit) { var n = Number((shopInfo().units || {})[unit]); return Number.isInteger(n) && n > 0 ? n : 0; }
var PUR_TAB = 'manual';          // manual | piece | excel
var PXI = null, PXI_LAST = null; // معاينة استيراد فواتير الشراء ونتيجته

function hasItem(k) { return Object.prototype.hasOwnProperty.call(ST.items, k); }
function unitFactor(k, unit) {
  unit = unit || 'حبة';
  if (unit === 'حبة') return 1;
  var it = hasItem(k) ? ST.items[k] : null, own = it && it.packs ? Number(it.packs[unit]) : 0;
  if (Number.isInteger(own) && own > 0) return own;   // تخصيص الصنف يتقدم على الإعداد العام
  return unitFactorGlobal(unit);
}
function unitOpts(sel) {
  return unitList().map(function (u) { return '<option' + (u === sel ? ' selected' : '') + '>' + u + '</option>'; }).join('');
}
function purchLineRow(piece) {
  var unitCell = piece ? '<span class="un-fixed" style="min-width:70px">حبة</span>' : '<select class="un">' + unitOpts('حبة') + '</select>';
  return '<div class="ln"><select class="it">' + itemOpts(false) + '</select>' + unitCell +
    '<input class="qt" type="number" min="1" step="1" placeholder="الكمية" style="width:110px">' +
    '<input class="pr" inputmode="decimal" placeholder="سعر الوحدة" style="width:150px">' +
    '<button type="button" class="x" onclick="this.parentNode.remove()">حذف</button></div>';
}
function purchAddLine(piece) { $('#lines').insertAdjacentHTML('beforeend', purchLineRow(piece)); }
function readPurchLines() {
  return Array.prototype.map.call(document.querySelectorAll('#lines .ln'), function (r) {
    var u = r.querySelector('.un');
    return { item: r.querySelector('.it').value, unit: u ? u.value : 'حبة', qty: Number(r.querySelector('.qt').value), unitPrice: r.querySelector('.pr').value };
  });
}
/* يحوّل أسطر النموذج إلى أسطر النواة بالحبة. يرمي خطأً مفهوماً عند أي خلل. */
function purchPrepare(raw, cur) {
  return raw.map(function (l, i) {
    var no = 'السطر ' + (i + 1);
    if (!l.item) throw new Error(no + ': اختر الصنف');
    var unit = l.unit || 'حبة', f = unitFactor(l.item, unit);
    var nm = hasItem(l.item) ? ST.items[l.item].name : l.item;
    if (!f) throw new Error(no + ': لم يُحدَّد عدد الحبات للوحدة «' + unit + '» للصنف «' + nm + '». حدّده في الإعدادات (وحدات الكميات) أو من تفاصيل الصنف.');
    if (!Number.isInteger(l.qty) || l.qty <= 0) throw new Error(no + ': الكمية يجب أن تكون عدداً صحيحاً أكبر من صفر');
    var pm = ERP.toMinor(l.unitPrice, cur);
    if (pm <= 0) throw new Error(no + ': السعر يجب أن يكون أكبر من صفر');
    if (pm % f !== 0) throw new Error(no + ': سعر ' + unit + ' لا يُقسم على ' + f + ' حبة بدقة كسور ' + cur + '. أدخل سعر الحبة مباشرة في تبويب «بالحبة».');
    return { item: l.item, qty: l.qty * f, unitPrice: ERP.fromMinor(pm / f, cur), unit: unit, factor: f };
  });
}
function purchTabs() {
  var tabs = [['manual', 'فاتورة شراء'], ['piece', 'بالحبة'], ['excel', 'استيراد من Excel']];
  return '<div class="g" style="margin-bottom:10px">' + tabs.map(function (t) {
    return '<button type="button" class="' + (PUR_TAB === t[0] ? 'p' : '') + '" onclick="pmTab(\'' + t[0] + '\')">' + t[1] + '</button>';
  }).join('') + '</div>';
}
function pmTab(t) { PUR_TAB = t; PXI_LAST = null; render(); }

/* ---------- استيراد فواتير الشراء من Excel ---------- */
var PX_COLS = [
  { key: 'inv', label: 'رقم الفاتورة*', req: true, aliases: ['رقم الفاتورة', 'الفاتورة', 'invoice', 'invoice no'], help: 'إلزامي. كل الصفوف التي لها الرقم نفسه تكوّن فاتورة واحدة.' },
  { key: 'party', label: 'المورد*', req: true, aliases: ['المورد', 'اسم المورد', 'supplier', 'party'], help: 'إلزامي. يجب أن يتطابق في كل أسطر الفاتورة.' },
  { key: 'date', label: 'التاريخ*', req: true, aliases: ['التاريخ', 'date'], help: 'إلزامي. بصيغة 2026-12-01. يجب وجود سعر صرف موثق لهذا التاريخ وللعملة.' },
  { key: 'cur', label: 'العملة*', req: true, aliases: ['العملة', 'currency', 'cur'], help: 'إلزامي. YER أو SAR أو USD أو OMR أو AED.' },
  { key: 'item', label: 'الصنف*', req: true, aliases: ['الصنف', 'اسم الصنف', 'الرمز', 'الباركود', 'item', 'code', 'barcode'], help: 'إلزامي. الرمز الداخلي أو الباركود أو الاسم الكامل للصنف.' },
  { key: 'unit', label: 'الوحدة', req: false, aliases: ['الوحدة', 'unit'], help: 'حبة أو إحدى وحدات الإعدادات. الفارغ يعني حبة. أي وحدة تحتاج عدد حبات محدداً في الإعدادات أو للصنف.' },
  { key: 'qty', label: 'الكمية*', req: true, aliases: ['الكمية', 'qty', 'quantity'], help: 'إلزامي. عدد صحيح أكبر من صفر، بالوحدة المكتوبة في العمود.' },
  { key: 'price', label: 'سعر الوحدة*', req: true, aliases: ['سعر الوحدة', 'السعر', 'price', 'unit price'], help: 'إلزامي. سعر الوحدة المكتوبة (شدة أو كرتون أو حبة) بعملة الفاتورة.' },
  { key: 'disc', label: 'الخصم', req: false, aliases: ['الخصم', 'discount'], help: 'اختياري. خصم الفاتورة كاملة، يُقرأ من أي سطر فيها ويجب أن يتطابق.' },
  { key: 'extra', label: 'مصاريف إضافية', req: false, aliases: ['مصاريف إضافية', 'المصاريف', 'extra'], help: 'اختياري. مصاريف الفاتورة كاملة، تُقرأ مثل الخصم.' },
  { key: 'paid', label: 'المدفوع الآن', req: false, aliases: ['المدفوع', 'المدفوع الآن', 'paid'], help: 'اختياري. المدفوع من الفاتورة كاملة، والمتبقي يصبح ديناً على المحل للمورد.' }
];
var PX_HEADER_KEYS = ['disc', 'extra', 'paid'];

function pxTemplate() {
  if (!can('purchase')) { toast('لا تملك صلاحية الشراء', true); return; }
  var help = [['العمود', 'الوصف']].concat(PX_COLS.map(function (c) { return [c.label.replace('*', ' (إلزامي)'), c.help]; }));
  help.push(['ملاحظة', 'احذف صف الشرح إن أردت، لكن أبقِ أسماء الأعمدة كما هي. لا تُدخل أسطراً وهمية.']);
  var bytes = xlsxWrite([
    { name: 'الفواتير', rows: [PX_COLS.map(function (c) { return c.label; })], header: true, widths: [16, 22, 14, 10, 18, 12, 10, 14, 10, 14, 14] },
    { name: 'تعليمات', rows: help, header: true, widths: [26, 90] }
  ]);
  xiDownloadBytes(bytes, 'albait-purchases-template.xlsx');
  PXI_LAST = { ok: true, title: 'تم تحميل القالب', lines: ['املأ الورقة «الفواتير» ثم ارفعها هنا.'] };
  render();
}

/* تاريخ بصيغة 2026-12-01 أو 2026/12/1 أو رقم تسلسلي من Excel. يُعاد بصيغة ISO أو فارغ */
function pxDate(s) {
  s = String(s == null ? '' : s).trim();
  var y, mo, d, m = s.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})$/);
  if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else if (/^\d{5}$/.test(s)) {
    var dt = new Date(Date.UTC(1899, 11, 30) + (+s) * 86400000);
    y = dt.getUTCFullYear(); mo = dt.getUTCMonth() + 1; d = dt.getUTCDate();
  } else return '';
  var chk = new Date(Date.UTC(y, mo - 1, d));
  if (chk.getUTCMonth() + 1 !== mo || chk.getUTCDate() !== d) return '';
  return y + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0');
}
/* صنف بالرمز أو الباركود أو الاسم الكامل فقط. لا بحث بالجزء، لأن الاستيراد يجب ألا يختار صنفاً خاطئاً */
function pxFindItem(v) {
  v = String(v == null ? '' : v).trim();
  if (!v) return { err: 'الصنف فارغ' };
  if (hasItem(v)) return { code: v };
  var keys = Object.keys(ST.items);
  var bc = keys.filter(function (k) { return ST.items[k].barcode === v; });
  if (bc.length === 1) return { code: bc[0] };
  var n = v.toLowerCase();
  var nm = keys.filter(function (k) { return String(ST.items[k].name).trim().toLowerCase() === n; });
  if (nm.length === 1) return { code: nm[0] };
  if (nm.length > 1) return { err: 'الاسم يطابق أكثر من صنف، استخدم الرمز أو الباركود' };
  return { err: 'الصنف غير موجود (الرمز أو الباركود أو الاسم)' };
}

function pxParseGrid(grid) {
  var hi = -1;
  for (var h = 0; h < grid.length; h++) if (grid[h].some(function (c) { return c !== ''; })) { hi = h; break; }
  if (hi < 0) throw bkErr('الورقة فارغة');
  var hdr = grid[hi], map = {}, unknown = [];
  hdr.forEach(function (name, ci) {
    if (!name) return;
    var n = xiNorm(name), hit = null;
    PX_COLS.forEach(function (c) { if (c.aliases.some(function (a) { return xiNorm(a) === n; })) hit = c.key; });
    if (hit && map[hit] === undefined) map[hit] = ci; else unknown.push(name);
  });
  var need = PX_COLS.filter(function (c) { return c.req && map[c.key] === undefined; }).map(function (c) { return c.label.replace('*', ''); });
  if (need.length) throw bkErr('أعمدة إلزامية غير موجودة في الصف الأول: ' + need.join('، ') + '. أسماء الأعمدة يجب أن تطابق القالب، أو حمّل القالب.');
  var rows = [];
  for (var i = hi + 1; i < grid.length; i++) {
    var row = grid[i];
    if (!row.some(function (c) { return c !== ''; })) continue;
    if (rows.length >= XI_MAX) throw bkErr('الملف يحوي أكثر من ' + XI_MAX + ' سطر. قسّمه إلى ملفات أصغر.');
    var get = function (k) { return map[k] === undefined ? '' : String(row[map[k]] == null ? '' : row[map[k]]).trim(); };
    var f = {};
    PX_COLS.forEach(function (c) { f[c.key] = get(c.key); });
    rows.push({ n: i + 1, f: f, errors: [], item: null, unitF: 0, baseQty: 0, perPiece: '', lineMinor: 0 });
  }
  if (!rows.length) throw bkErr('لا توجد أسطر بيانات تحت صف العناوين');
  return { rows: rows, unknown: unknown };
}

async function pxLoadBuffer(buffer, fileName) {
  var g = await xlsxRead(buffer), p = pxParseGrid(g.grid);
  PXI = { fileName: fileName, sheetName: g.sheetName, rows: p.rows, unknown: p.unknown, groups: [] };
  pxValidate();
  return PXI;
}

function pxPickFile(input) {
  var file = input.files && input.files[0];
  input.value = '';
  if (!file) return;
  if (!can('purchase')) { toast('لا تملك صلاحية الشراء', true); return; }
  var reject = function (msg) {
    PXI = null; PXI_LAST = { ok: false, title: 'الملف مرفوض ولم تُرحَّل أي فاتورة', lines: [msg, 'لم يتغير شيء في المخزون أو الدفاتر.'] };
    audit('استيراد فواتير شراء من Excel', file.name, 'مرفوضة: ' + msg); bkPersist(); render();
  };
  if (!/\.xlsx$/i.test(file.name)) return reject(/\.xls$/i.test(file.name) ? 'ملف .xls القديم غير مدعوم. احفظه بصيغة .xlsx من Excel ثم أعد الرفع.' : 'صيغة الملف غير مدعومة: يُقبل .xlsx فقط');
  if (file.size > 20 * 1024 * 1024) return reject('الملف أكبر من 20 ميغابايت');
  var r = new FileReader();
  r.onerror = function () { reject('تعذّر قراءة الملف من الجهاز'); };
  r.onload = function () {
    pxLoadBuffer(r.result, file.name).then(function () { PXI_LAST = null; render(); }, function (e) { reject(e.message || String(e)); });
  };
  r.readAsArrayBuffer(file);
}

/* الفحص: أخطاء كل سطر، ثم تشغيل كل فاتورة سليمة على نسخة من البيانات بمحرك المحاسبة نفسه،
   فتظهر الأخطاء المحاسبية (مثل رفض الصرف أو المدفوع الأكبر من الإجمالي) قبل الاعتماد. */
function pxValidate() {
  var rows = PXI.rows, byInv = {}, order = [];
  rows.forEach(function (r) {
    var f = r.f, e = r.errors = [];
    if (!f.inv) e.push('رقم الفاتورة مطلوب');
    if (!f.party) e.push('اسم المورد مطلوب');
    var date = pxDate(f.date);
    if (!date) e.push('التاريخ يجب أن يكون بصيغة 2026-12-01');
    f.dateIso = date;
    var curOk = Object.prototype.hasOwnProperty.call(ERP.CURRENCIES, f.cur);
    if (!curOk) e.push('العملة يجب أن تكون YER أو SAR أو USD أو OMR أو AED');
    var it = pxFindItem(f.item);
    if (it.err) e.push(it.err); else r.item = it.code;
    var unit = f.unit || 'حبة';
    f.unit = unit;
    if (unitList().indexOf(unit) < 0) e.push('الوحدة يجب أن تكون حبة أو إحدى وحدات الإعدادات');
    else if (r.item) {
      r.unitF = unitFactor(r.item, unit);
      if (!r.unitF) e.push('لم يُحدَّد عدد الحبات للوحدة «' + unit + '». حدّده في الإعدادات (وحدات الكميات) أو من تفاصيل الصنف.');
    }
    if (!/^\d+$/.test(f.qty) || Number(f.qty) <= 0) e.push('الكمية يجب أن تكون عدداً صحيحاً أكبر من صفر');
    else if (r.unitF) r.baseQty = Number(f.qty) * r.unitF;
    if (curOk) {
      try {
        var pm = ERP.toMinor(f.price, f.cur);
        if (pm <= 0) e.push('السعر يجب أن يكون أكبر من صفر');
        else if (r.unitF && pm % r.unitF !== 0) e.push('سعر ' + unit + ' لا يُقسم على ' + r.unitF + ' حبة بدقة كسور ' + f.cur + '. أدخل سعر الحبة مباشرة في سطر بوحدة حبة.');
        else if (r.unitF) { r.perPiece = ERP.fromMinor(pm / r.unitF, f.cur); r.lineMinor = pm * Number(f.qty); }
      } catch (err) { e.push(err.message || String(err)); }
    }
    if (f.inv) {
      if (!byInv[f.inv]) { byInv[f.inv] = []; order.push(f.inv); }
      byInv[f.inv].push(r);
    }
  });
  // بيانات الفاتورة يجب أن تتطابق في كل أسطرها
  order.forEach(function (inv) {
    var g = byInv[inv], h = g[0].f;
    g.forEach(function (r) {
      var f = r.f;
      var same = f.party === h.party && f.dateIso === h.dateIso && f.cur === h.cur &&
        (f.disc || '0') === (h.disc || '0') && (f.extra || '0') === (h.extra || '0') && (f.paid || '0') === (h.paid || '0');
      if (!same) r.errors.push('المورد والتاريخ والعملة والخصم والمصاريف والمدفوع يجب أن تتطابق في كل أسطر الفاتورة ' + inv);
    });
  });
  PXI.groups = order.map(function (inv) {
    var g = byInv[inv], h = g[0].f;
    return { inv: inv, party: h.party, date: h.dateIso, cur: h.cur, disc: h.disc || '0', extra: h.extra || '0', paid: h.paid || '0', rows: g, error: '', doc: null };
  });
  // تشغيل تجريبي على نسخة من البيانات. الحالة الحقيقية لا تُمس
  var real = ST;
  try {
    ST = bkParse(bkStringify(real));
    PXI.groups.forEach(function (g) {
      if (g.rows.some(function (r) { return r.errors.length; })) return;
      try {
        g.doc = ERP.purchase(ctx(), pxInvoiceArgs(g));
      } catch (err) {
        g.error = err.message || String(err);
        g.rows.forEach(function (r) { r.errors.push('الفاتورة ' + g.inv + ': ' + g.error); });
      }
    });
  } finally { ST = real; }
  PXI.ok = PXI.groups.length > 0 && PXI.groups.every(function (g) { return !g.error && g.rows.every(function (r) { return !r.errors.length; }); });
}
function pxInvoiceArgs(g) {
  return {
    id: nextId('PUR', 'purchase'), date: g.date, party: g.party, currency: g.cur, rates: ST.rates,
    discount: g.disc, extra: g.extra, paid: g.paid, by: me().name,
    lines: g.rows.map(function (r) { return { item: r.item, qty: r.baseQty, unitPrice: r.perPiece }; })
  };
}

function pxCommit() {
  if (!can('purchase')) { toast('لا تملك صلاحية الشراء', true); return; }
  if (!PXI || !PXI.ok) { toast('أصلح الأخطاء أولاً', true); return; }
  if (!confirm('سيُرحَّل ' + PXI.groups.length + ' فاتورة شراء (' + PXI.rows.length + ' سطراً) وتدخل المخزون والدفاتر. تُرحَّل كلها أو لا شيء. متابعة؟')) return;
  var snap = bkParse(bkStringify(ST)), ref = 'PXL-' + Date.now().toString(36).toUpperCase(), made = [];
  try {
    PXI.groups.forEach(function (g) { made.push(ERP.purchase(ctx(), pxInvoiceArgs(g)).id + ' (' + g.inv + ')'); });
    audit('استيراد فواتير شراء من Excel', ref, 'معتمدة', { detail: 'الملف: ' + PXI.fileName + ' — الفواتير: ' + made.join('، '), count: PXI.groups.length });
    bkPersist();
    PXI_LAST = { ok: true, title: 'تم ترحيل ' + PXI.groups.length + ' فاتورة شراء', lines: [
      'الفواتير: ' + made.join('، '),
      'مرجع العملية: ' + ref,
      'تُضاف الكميات بالحبة إلى المخزون، وتُسجل المدفوعات والديون على الموردين.'] };
    PXI = null;
  } catch (e) {
    ST = snap;
    audit('استيراد فواتير شراء من Excel', ref, 'مرفوضة: ' + (e.message || e), { detail: PXI.fileName });
    bkPersist();
    PXI_LAST = { ok: false, title: 'فشل الترحيل ولم يتغير شيء', lines: [e.message || String(e), 'أُعيدت المخزون والدفاتر إلى ما كانت عليه قبل المحاولة.'] };
  }
  render();
}
function pxCancel() { PXI = null; PXI_LAST = null; render(); }

function pxPreview() {
  var rowsHtml = PXI.rows.map(function (r) {
    var f = r.f, bad = r.errors.length > 0;
    var notes = r.errors.map(function (x) { return '<div style="color:var(--bad)">✖ ' + esc(x) + '</div>'; }).join('');
    return '<tr style="' + (bad ? 'background:var(--badbg)' : '') + '"><td class="n">' + r.n + '</td><td>' + (bad ? 'خطأ' : 'سليم') + '</td>' +
      '<td class="n">' + esc(f.inv) + '</td><td>' + esc(f.party) + '</td><td class="n">' + esc(f.dateIso || f.date) + '</td><td>' + esc(f.cur) + '</td>' +
      '<td>' + esc(r.item ? ST.items[r.item].name : f.item) + '</td><td>' + esc(f.unit) + '</td><td class="n">' + esc(f.qty) + '</td>' +
      '<td class="n">' + esc(f.price) + '</td><td class="n">' + (r.baseQty || '') + '</td><td class="n">' + esc(r.perPiece) + '</td></tr>' +
      (notes ? '<tr><td></td><td colspan="11">' + notes + '</td></tr>' : '');
  }).join('');
  var groupsHtml = PXI.groups.map(function (g) {
    var d = g.doc;
    var sum = d ? 'الإجمالي ' + fmt(d.netMinor, g.cur) + ' ' + g.cur + ' — المدفوع ' + fmt(d.paidMinor, g.cur) + ' — المتبقي ' + fmt(d.restMinor, g.cur) : 'لم تُحسب';
    return '<li>' + esc(g.inv) + ' — ' + esc(g.party) + ' — ' + esc(g.date) + ' — ' + g.rows.length + ' سطراً — ' + esc(sum) + (g.error ? ' <span style="color:var(--bad)">✖ ' + esc(g.error) + '</span>' : '') + '</li>';
  }).join('');
  return '<div class="card"><h2>معاينة فواتير الشراء قبل الترحيل</h2>' +
    '<p class="note">الملف: ' + esc(PXI.fileName) + ' — الورقة: ' + esc(PXI.sheetName) + ' — الأسطر: ' + PXI.rows.length + ' — الفواتير: ' + PXI.groups.length +
    (PXI.unknown && PXI.unknown.length ? ' — أعمدة غير مستخدمة: ' + esc(PXI.unknown.join('، ')) : '') + '</p>' +
    '<ul style="padding-inline-start:20px">' + groupsHtml + '</ul>' +
    '<div style="overflow-x:auto"><table><tr><th class="n">السطر</th><th>الحالة</th><th class="n">الفاتورة</th><th>المورد</th><th class="n">التاريخ</th><th>العملة</th><th>الصنف</th><th>الوحدة</th><th class="n">الكمية</th><th class="n">سعر الوحدة</th><th class="n">بالحبات</th><th class="n">سعر الحبة</th></tr>' +
    rowsHtml + '</table></div>' +
    '<div class="g" style="margin-top:12px"><button class="p" onclick="pxCommit()"' + (PXI.ok ? '' : ' disabled') + '>اعتماد وترحيل ' + PXI.groups.length + ' فاتورة</button>' +
    '<button onclick="pxCancel()">إلغاء</button></div>' +
    (PXI.ok ? '' : '<p class="note" style="color:var(--bad)">لا يمكن الترحيل قبل تصحيح الأسطر الخاطئة في الملف ثم إعادة رفعه.</p>') + '</div>';
}
function pxView() {
  if (!can('purchase')) return denied('purchase');
  var help = PX_COLS.map(function (c) { return '<tr><td>' + esc(c.label) + '</td><td>' + esc(c.help) + '</td></tr>'; }).join('');
  return (PXI_LAST ? xiResultBox(PXI_LAST) : '') +
    '<div class="card"><h2>استيراد فواتير شراء من Excel</h2>' +
    '<p class="note">كل الأسطر التي لها «رقم الفاتورة» نفسه تكوّن فاتورة واحدة. الكمية والسعر يُكتبان بالوحدة المختارة في السطر (حبة أو شدة أو كرتون). الترحيل إما يُرحِّل كل الفواتير أو لا يُرحِّل شيئاً.</p>' +
    '<div class="g"><button class="p" onclick="pxTemplate()">تحميل قالب فواتير الشراء</button>' +
    '<label>رفع الملف (.xlsx)<input type="file" accept=".xlsx" onchange="pxPickFile(this)"></label></div>' +
    '<table style="margin-top:10px"><tr><th>العمود</th><th>الوصف</th></tr>' + help + '</table></div>' +
    (PXI ? pxPreview() : '');
}

/* ---------- وحدات الصنف: عدد الحبات في الشدة والكرتون ---------- */
function saveItemPacks(f) {
  var code = BCUI.sel;
  run(function () {
    if (!hasItem(code)) throw new Error('الصنف غير موجود');
    var packs = {}, names = unitList().slice(1);
    names.forEach(function (u, i) {
      var v = (f['p' + i] && f['p' + i].value || '').trim();
      if (!v) return;
      if (!/^\d+$/.test(v) || Number(v) < 2) throw new Error('عدد الحبات في ' + u + ' يجب أن يكون عدداً صحيحاً أكبر من 1');
      packs[u] = Number(v);
    });
    ST.items[code].packs = packs;
    var txt = Object.keys(packs).map(function (u) { return u + ' = ' + packs[u] + ' حبة'; }).join('، ');
    return 'وحدات الصنف ' + code + ': ' + (txt || 'تطبيق الإعداد العام') ;
  }, 'تم حفظ وحدات الصنف', 'master', 'تعديل وحدات صنف');
  return false;
}
function packText(it) {
  var names = unitList().slice(1);
  if (!names.length) return 'حبة فقط';
  return names.map(function (u) {
    var f = unitFactor(it.code, u), own = it.packs && it.packs[u];
    return f ? u + ' = ' + f + ' حبة' + (own ? ' (خاص بالصنف)' : ' (الإعداد العام)') : u + ': لم يُحدَّد';
  }).join('، ');
}

/* ---------- إعداد وحدات الكميات (عام لكل الأصناف) ---------- */
function unitsCard() {
  var units = shopInfo().units || {}, names = Object.keys(units);
  if (!can('master')) {
    return '<div class="card"><h2>وحدات الكميات</h2>' + (names.length ? '<p class="note">' + names.map(function (u) { return esc(u) + ' = ' + esc(units[u] || 'غير محدد') + ' حبة'; }).join(' — ') + '</p>' : '<p class="note">لم تُعرَّف وحدات بعد.</p>') + '</div>';
  }
  var rows = names.map(function (u) {
    return '<form class="g" onsubmit="return setUnit(this)" style="margin-bottom:6px"><input type="hidden" name="n" value="' + esc(u) + '">' +
      '<label>' + esc(u) + '<input name="v" inputmode="numeric" value="' + esc(units[u] || '') + '" placeholder="كم حبة؟" style="width:120px"></label>' +
      '<button class="p">حفظ</button> <button type="button" onclick="delUnit(this.form.n.value)">حذف الوحدة</button></form>';
  }).join('');
  return '<div class="card"><h2>وحدات الكميات</h2>' +
    '<p class="note">حدّد كم حبة تحتوي كل وحدة. يُستخدم هذا العدد في الشراء لكل الأصناف، ويمكن تخصيص عدد لصنف معين من تفاصيله. الحبة هي الوحدة الأساسية ولا تتغير.</p>' +
    (rows || '<p class="note">لا توجد وحدات بعد. أضف الأولى من الأسفل.</p>') +
    '<h3>إضافة وحدة جديدة</h3><form class="g" onsubmit="return addUnit(this)">' +
    '<label>اسم الوحدة<input name="n" required placeholder="مثال: علبة" style="width:150px"></label>' +
    '<label>كم حبة فيها<input name="v" inputmode="numeric" required style="width:120px"></label><button class="p">إضافة الوحدة</button></form></div>';
}
function unitCount(v) {
  v = String(v == null ? '' : v).trim();
  if (!/^\d+$/.test(v) || Number(v) < 2) throw new Error('عدد الحبات يجب أن يكون عدداً صحيحاً أكبر من 1');
  return Number(v);
}
function setUnit(f) {
  run(function () {
    var n = f.n.value, units = Object.assign({}, shopInfo().units || {});
    if (!Object.prototype.hasOwnProperty.call(units, n)) throw new Error('الوحدة غير موجودة');
    units[n] = unitCount(f.v.value);
    ST.shop = Object.assign({}, shopInfo(), { units: units });
    return 'الوحدة ' + n + ' = ' + units[n] + ' حبة';
  }, 'تم حفظ الوحدة', 'master', 'تعديل وحدة كمية');
  return false;
}
function addUnit(f) {
  run(function () {
    var n = String(f.n.value || '').trim(), units = Object.assign({}, shopInfo().units || {});
    if (!n) throw new Error('اكتب اسم الوحدة');
    if (n === 'حبة') throw new Error('الحبة هي الوحدة الأساسية ولا تُضاف');
    if (n.length > 20) throw new Error('اسم الوحدة أطول من 20 حرفاً');
    if (Object.prototype.hasOwnProperty.call(units, n)) throw new Error('الوحدة موجودة سابقاً');
    units[n] = unitCount(f.v.value);
    ST.shop = Object.assign({}, shopInfo(), { units: units });
    return 'أُضيفت الوحدة ' + n + ' = ' + units[n] + ' حبة';
  }, 'تمت إضافة الوحدة', 'master', 'إضافة وحدة كمية');
  return false;
}
function delUnit(n) {
  if (!confirm('حذف الوحدة «' + n + '»؟ التخصيصات الخاصة بالأصناف تبقى كما هي.')) return;
  run(function () {
    var units = Object.assign({}, shopInfo().units || {});
    delete units[n];
    ST.shop = Object.assign({}, shopInfo(), { units: units });
    return 'حُذفت الوحدة ' + n;
  }, 'تم حذف الوحدة', 'master', 'حذف وحدة كمية');
}

/* ---------- فواتير الشراء: الأقسام الثلاثة ---------- */
function vPurchases() {
  if (!can('purchase')) return denied('purchase');
  var rows = setOf('purchase').slice().reverse().map(function (d) {
    return '<tr><td class="n">' + esc(d.id) + '</td><td class="n">' + esc(d.date) + '</td><td>' + esc(d.party) +
      '</td><td class="n">' + d.currency + ' ' + fmt(d.netMinor, d.currency) + '</td><td class="n">' + fmt(d.totalBase, 'YER') +
      '</td><td class="n">' + fmt(d.paidBase, 'YER') + '</td><td class="n">' + fmt(d.restBase, 'YER') + '</td><td class="n">' + esc(d.rate.rate) + '</td></tr>';
  }).join('');
  var rets = setOf('purchase_return').slice().reverse().map(function (d) {
    return '<tr><td class="n">' + esc(d.id) + '</td><td class="n">' + esc(d.date) + '</td><td class="n">' + esc(d.origin) +
      '</td><td class="n">' + d.currency + ' ' + fmt(d.valueMinor, d.currency) + '</td><td class="n">' + fmt(d.refundMinor, d.currency) + '</td></tr>';
  }).join('');
  var piece = PUR_TAB === 'piece';
  var main = PUR_TAB === 'excel' ? pxView() :
    '<div class="card"><h2>' + (piece ? 'فاتورة شراء بالحبة' : 'فاتورة شراء جديدة') + '</h2>' +
    '<p class="note">' + (piece ? 'كل الكميات بالحبة، وسعر الوحدة لكل حبة.' : 'اختر الوحدة لكل صنف (حبة أو إحدى وحدات الإعدادات). الكمية والسعر بالوحدة المختارة، ويُحوَّلان تلقائياً إلى حبات.') + '</p>' +
    '<form onsubmit="return addPurchase(this)">' +
    '<div class="g"><label>المورد<input name="p" list="sups" required placeholder="اسم المورد"></label>' +
    '<label>التاريخ<input type="date" name="d" required value="' + todayIso() + '"></label>' +
    '<label>العملة<select name="c">' + curOptions() + '</select></label></div>' +
    datalist('sups', partyList('AP')) +
    '<h3>الأصناف</h3><div id="lines">' + purchLineRow(piece) + '</div>' +
    '<button type="button" onclick="purchAddLine(' + piece + ')">+ صنف</button>' +
    '<div class="g" style="margin-top:10px"><label>خصم<input name="dis" inputmode="decimal" value="0" style="width:110px"></label>' +
    '<label>مصاريف إضافية<input name="ex" inputmode="decimal" value="0" style="width:130px"></label>' +
    '<label>المدفوع الآن<input name="pd" inputmode="decimal" value="0" style="width:130px"></label>' +
    '<button class="p">حفظ الفاتورة</button></div>' +
    '<p class="note">المتبقي يصبح ديناً على المحل للمورد. سعر الصرف يُؤخذ من أسعار اليوم المسجلة لهذه العملة. إن لم يوجد سعر لهذا التاريخ تُرفض الفاتورة. الشدة والكرتون يحتاجان عدد الحبات المسجّل للصنف من تفاصيله.</p>' +
    '</form></div>';
  return purchTabs() + main +
    '<div class="card"><h2>فواتير الشراء</h2><table><tr><th class="n">رقم</th><th class="n">التاريخ</th><th>المورد</th>' +
    '<th class="n">الإجمالي (عملة الفاتورة)</th><th class="n">الإجمالي يمني</th><th class="n">المدفوع يمني</th><th class="n">المتبقي يمني</th><th class="n">السعر</th></tr>' +
    (rows || '<tr><td colspan="8" class="note">لا توجد فواتير شراء</td></tr>') + '</table></div>' +
    (can('return') ? '<div class="card"><h2>مرتجع مشتريات</h2>' +
      '<p class="note">المرتجع يخرج الأصناف من المخزون بتكلفتها الأصلية. الجزء المسترد نقداً من المورد يُدخل الصندوق، والباقي يخفّض الدين عليه.</p>' +
      '<form onsubmit="return addPReturn(this)"><div class="g">' +
      '<label>رقم فاتورة الشراء الأصلية<input name="o" required placeholder="PUR-0001" style="width:150px"></label>' +
      '<label>التاريخ<input type="date" name="d" required value="' + todayIso() + '"></label>' +
      '<label>المسترد نقداً<input name="rf" inputmode="decimal" value="0" style="width:130px"></label></div>' +
      '<div id="rlines">' + retRow() + '</div><button type="button" onclick="addRet()">+ صنف</button> ' +
      '<button class="p">حفظ المرتجع</button></form>' +
      '<table style="margin-top:10px"><tr><th class="n">رقم</th><th class="n">الأصلية</th><th class="n">التاريخ</th><th class="n">القيمة</th><th class="n">مسترد نقداً</th></tr>' +
      (rets || '<tr><td colspan="5" class="note">لا مرتجعات</td></tr>') + '</table></div>' : '');
}
function addPurchase(f) {
  return run(function () {
    var cur = f.c.value;
    var lines = purchPrepare(readPurchLines(), cur).map(function (l) { return { item: l.item, qty: l.qty, unitPrice: l.unitPrice }; });
    var id = nextId('PUR', 'purchase');
    ERP.purchase(ctx(), { id: id, date: f.d.value, party: f.p.value.trim(), currency: cur, lines: lines,
      discount: f.dis.value || '0', extra: f.ex.value || '0', paid: f.pd.value || '0', by: me().name });
    TAB = 'purchases';
    return id;
  }, 'تم حفظ فاتورة الشراء وترحيلها', 'purchase', 'فاتورة شراء') || false;
}
function addPReturn(f) {
  var lines = readRet();
  return run(function () {
    var r = ERP.purchaseReturn(ctx(), { id: nextId('PRT', 'purchase_return'), origin: f.o.value.trim(), date: f.d.value,
      lines: lines, refund: f.rf.value || '0', by: me().name });
    return r.id;
  }, 'تم ترحيل مرتجع المشتريات', 'return', 'مرتجع مشتريات') || false;
}

/* ---------- المبيعات ---------- */
var SALE_STATUS_TXT = { paid: ['مدفوعة', 'ok'], partial: ['مدفوعة جزئياً', 'warn'], unpaid: ['غير مدفوعة', 'bad'] };
var SALE_NOTE = {
  '': 'اختر نوع الفاتورة أولاً. النقدية تُسجَّل مدفوعة بالكامل وتدخل المقبوضات النقدية، والآجلة تُسجَّل ديناً على الزبون.',
  cash: 'فاتورة نقدية: تُسجَّل مدفوعة بالكامل وتدخل المقبوضات النقدية، ولا تُنشئ ديناً على الزبون.',
  credit: 'فاتورة آجلة: تُسجَّل ديناً على الزبون. الدفعة المقدمة (إن وُجدت) تُستلم الآن، والمتبقي يصبح رصيداً مستحقاً على الزبون.'
};
function invTypeTag(t) {
  var cash = t === 'cash';
  return '<span class="tag" style="background:' + (cash ? 'var(--soft)' : '#EDE9FE') + ';color:' + (cash ? 'var(--acc)' : '#6D28D9') + '">' +
    (cash ? 'نقدية' : 'آجلة') + '</span>';
}
function invStatusTag(s) { var m = SALE_STATUS_TXT[s] || ['—', '']; return '<span class="tag ' + m[1] + '">' + m[0] + '</span>'; }
function saleTypeUI(f) {
  var t = f.st.value;
  f.pd.disabled = t !== 'credit';
  if (t !== 'credit') f.pd.value = '0';
  var n = $('#saleTypeNote');
  if (n) n.textContent = SALE_NOTE[t] || SALE_NOTE[''];
}
/* ---------- العملة في البيع والطباعة ----------
   البيع بالريال اليمني دائماً. المعادل بالعملة الرسمية يُحسب بسعر صرف تاريخ المستند، ويظهر في السجل ونسخة الإدارة فقط. */
function rateOnDate(cur, date) { var r = ST.rates.filter(function (x) { return x.currency === cur && x.date === date; })[0]; return r ? Number(r.rate) : 0; }
function latestRate(cur, onOrBefore) {
  var best = null;
  ST.rates.forEach(function (x) { if (x.currency === cur && x.date <= onOrBefore && (!best || x.date > best.date)) best = x; });
  return best ? Number(best.rate) : 0;
}
function sarFromYer(yerMinor, date) { var r = rateOnDate('SAR', date); return r > 0 ? Number(ERP.fromMinor(yerMinor, 'YER')) / r : null; }
function fmtSar(yerMinor, date) {
  var v = sarFromYer(yerMinor, date);
  return v === null ? '—' : v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
/* سعر الصنف بالريال اليمني للمعاينة والملصقات: من سعره المسجل بأحدث سعر صرف لا يتجاوز اليوم، أو null */
function itemYerPrice(it) {
  if (!it || !it.sale) return null;
  if (it.sale.cur === 'YER') return it.sale.minor;
  var r = latestRate(it.sale.cur, todayIso());
  if (!r) return null;
  return Math.round(Number(ERP.fromMinor(it.sale.minor, it.sale.cur)) * r * Math.pow(10, ERP.CURRENCIES.YER));
}
function vSales() {
  if (!can('sale')) return denied('sale');
  var INV = ERP.invoiceStatuses(ST.book, ST.ledger);
  var sales = setOf('sale');
  var sum = { cashN: 0, cash: 0, credN: 0, cred: 0, adv: 0, rem: 0 };
  sales.forEach(function (d) {
    var s = INV[d.id];
    if (s.saleType === 'cash') { sum.cashN++; sum.cash += d.totalBase; }
    else { sum.credN++; sum.cred += d.totalBase; sum.adv += d.paidBase; sum.rem += s.remainingBase; }
  });
  var rows = sales.slice().reverse().map(function (d) {
    var s = INV[d.id];
    return '<tr><td class="n">' + esc(d.id) + '</td><td class="n">' + esc(d.date) + '</td><td>' + esc(d.party) +
      '</td><td>' + invTypeTag(s.saleType) + '</td><td class="n">' + fmt(d.totalBase, 'YER') + '</td><td class="n">' + fmtSar(d.totalBase, d.date) + '</td><td class="n">' + fmt(d.cogsBase, 'YER') +
      '</td><td class="n">' + fmt(d.grossProfitBase, 'YER') + '</td><td class="n">' + fmt(s.remainingBase, 'YER') +
      '</td><td>' + invStatusTag(s.status) + '</td></tr>';
  }).join('');
  var rets = setOf('sale_return').slice().reverse().map(function (d) {
    return '<tr><td class="n">' + esc(d.id) + '</td><td class="n">' + esc(d.date) + '</td><td class="n">' + esc(d.origin) +
      '</td><td class="n">' + d.currency + ' ' + fmt(d.valueMinor, d.currency) + '</td><td class="n">' + fmt(d.refundMinor, d.currency) +
      '</td><td class="n">' + fmt(d.revenueBase, 'YER') + '</td></tr>';
  }).join('');
  var stock = Object.keys(ST.items).map(function (k) {
    var s = ST.stock[k] || { qty: 0, value: 0 };
    return '<tr><td>' + esc(ST.items[k].name) + '</td><td class="n">' + s.qty + '</td><td class="n">' + fmt(s.qty ? Math.round(s.value / s.qty) : 0, 'YER') + '</td></tr>';
  }).join('');
  var kpi = '<div class="kpi">' +
    '<div><small>مبيعات نقدية (' + sum.cashN + ' فاتورة)</small><b class="n">' + fmt(sum.cash, 'YER') + ' يمني</b></div>' +
    '<div><small>مبيعات آجلة (' + sum.credN + ' فاتورة)</small><b class="n">' + fmt(sum.cred, 'YER') + ' يمني</b></div>' +
    '<div><small>الدفعات المقدمة على الآجل</small><b class="n">' + fmt(sum.adv, 'YER') + ' يمني</b></div>' +
    '<div><small>المتبقي الحالي على الآجل</small><b class="n">' + fmt(sum.rem, 'YER') + ' يمني</b></div></div>';
  return lastSaleCard() + '<div class="card"><h2>فاتورة بيع جديدة</h2>' +
    '<div class="g" style="margin-bottom:6px"><label>امسح الباركود أو ابحث بالرمز أو الاسم<input id="saleBc" placeholder="امسح أو اكتب ثم Enter" oninput="sbcSuggest(this.value)" onkeydown="if(event.key===\'Enter\'){event.preventDefault();lookupBc(this.value)}" style="width:260px"></label>' +
    '<button type="button" onclick="scanInto(\'#saleBc\')">مسح بالكاميرا</button></div>' +
    '<div id="saleBcRes" class="g" style="margin-bottom:10px"></div>' +
    '<form onsubmit="return addSale(this)">' +
    '<div class="g"><label>العميل<input name="p" list="custs" required placeholder="اسم العميل"></label>' +
    '<label>التاريخ<input type="date" name="d" required value="' + todayIso() + '"></label>' +
    '<input type="hidden" name="c" value="YER"><label>العملة<input value="الريال اليمني (البيع دائماً بالمحلي)" disabled style="width:260px"></label>' +
    '<label>نوع الفاتورة<select name="st" required onchange="saleTypeUI(this.form)" style="min-width:230px"><option value="">— اختر نوع الفاتورة —</option>' +
    '<option value="cash">نقدية: مدفوعة بالكامل</option><option value="credit">آجلة: دين على الزبون</option></select></label></div>' +
    datalist('custs', partyList('AR')) +
    '<h3>الأصناف</h3><div id="lines">' + lineRow(true) + '</div>' +
    '<button type="button" onclick="addLine(true)">+ صنف</button>' +
    '<div class="g" style="margin-top:10px"><label>خصم<input name="dis" inputmode="decimal" value="0" style="width:110px"></label>' +
    '<label>الدفعة المقدمة<input id="saleAdv" name="pd" inputmode="decimal" value="0" disabled style="width:150px"></label>' +
    '<button class="p">حفظ الفاتورة</button></div>' +
    '<p class="note" id="saleTypeNote">' + SALE_NOTE[''] + '</p>' +
    '<p class="note">التكلفة تُحسب تلقائياً من المتوسط المرجح للمخزون، ولا يمكن إدخالها. البيع الذي يتجاوز المتوفر يُرفض.</p>' +
    '</form></div>' +
    kpi +
    '<div class="card"><h2>المخزون (المتوسط المرجح)</h2><table><tr><th>الصنف</th><th class="n">الكمية</th><th class="n">متوسط التكلفة يمني</th></tr>' +
    (stock || '<tr><td colspan="3" class="note">لا أصناف</td></tr>') + '</table></div>' +
    '<div class="card"><h2>سجل فواتير البيع</h2><div style="overflow-x:auto"><table><tr><th class="n">رقم</th><th class="n">التاريخ</th><th>العميل</th><th>النوع</th>' +
    '<th class="n">الإجمالي يمني</th><th class="n">المعادل SAR (تقريبي)</th><th class="n">التكلفة يمني</th><th class="n">الربح الإجمالي</th><th class="n">المتبقي الحالي يمني</th><th>حالة السداد</th></tr>' +
    (rows || '<tr><td colspan="10" class="note">لا توجد فواتير بيع</td></tr>') + '</table></div>' +
    '<p class="note">الحالة والمتبقي يُحسبان من دفتر الذمم. التسديد يُوزَّع على أقدم الفواتير الآجلة المفتوحة أولاً.</p></div>' +
    (can('return') ? '<div class="card"><h2>مرتجع مبيعات</h2>' +
      '<p class="note">المرتجع يعيد الأصناف للمخزون بتكلفتها الأصلية، ويُسترد نقداً الجزء الذي دفعه العميل، والباقي يخفّض دينه.</p>' +
      '<form onsubmit="return addSReturn(this)"><div class="g">' +
      '<label>رقم فاتورة البيع الأصلية<input name="o" required placeholder="SAL-0001" style="width:150px"></label>' +
      '<label>التاريخ<input type="date" name="d" required value="' + todayIso() + '"></label>' +
      '<label>المسترد نقداً<input name="rf" inputmode="decimal" value="0" style="width:130px"></label></div>' +
      '<div id="rlines">' + retRow() + '</div><button type="button" onclick="addRet()">+ صنف</button> ' +
      '<button class="p">حفظ المرتجع</button></form>' +
      '<table style="margin-top:10px"><tr><th class="n">رقم</th><th class="n">الأصلية</th><th class="n">التاريخ</th><th class="n">القيمة</th><th class="n">مسترد نقداً</th><th class="n">إيراد معكوس يمني</th></tr>' +
      (rets || '<tr><td colspan="6" class="note">لا مرتجعات</td></tr>') + '</table></div>' : '');
}
var LAST_SALE = '';
function lastSaleCard() {
  if (!LAST_SALE) return '';
  var d = ST.book.docs.filter(function (x) { return x.id === LAST_SALE; })[0];
  if (!d) return '';
  return '<div class="card pv-bar"><b>تم حفظ الفاتورة ' + esc(d.id) + '</b><span class="note">يمكنك طباعتها الآن</span>' +
    '<button class="p" onclick="printInvoice(\'' + esc(d.id) + '\')">طباعة الفاتورة</button></div>';
}
function addSale(f) {
  var st = f.st.value;
  if (st !== 'cash' && st !== 'credit') { toast('اختر نوع الفاتورة أولاً: نقدية أو آجلة', true); return false; }
  var lines = readLines();
  return run(function () {
    var id = nextId('SAL', 'sale');
    LAST_SALE = '';
    var sd = ERP.sale(ctx(), { id: id, date: f.d.value, party: f.p.value.trim(), currency: f.c.value, lines: lines,
      discount: f.dis.value || '0', saleType: st, paid: st === 'credit' ? (f.pd.value || '0') : undefined, by: me().name });
    sd.at = new Date().toISOString();
    LAST_SALE = id;
    return id;
  }, st === 'cash' ? 'تم حفظ الفاتورة النقدية وإدخال مقبوضاتها' : 'تم حفظ الفاتورة الآجلة وتسجيل الدين على العميل',
  'sale', st === 'cash' ? 'فاتورة بيع نقدية' : 'فاتورة بيع آجلة') || false;
}
function addSReturn(f) {
  var lines = readRet();
  return run(function () {
    var r = ERP.saleReturn(ctx(), { id: nextId('SRT', 'sale_return'), origin: f.o.value.trim(), date: f.d.value,
      lines: lines, refund: f.rf.value || '0', by: me().name });
    return r.id;
  }, 'تم ترحيل مرتجع المبيعات وإعادة المخزون', 'return', 'مرتجع مبيعات') || false;
}

/* ---------- الصندوق والتحويل ---------- */
function vCash() {
  if (!can('exchange')) return denied('exchange');
  var curs = ['YER', 'SAR', 'USD', 'OMR', 'AED'];
  var bal = curs.map(function (c) {
    var orig = 0, base = ERP.accountBal(ST.book, 'cash.' + c);
    ST.book.entries.forEach(function (en) { en.lines.forEach(function (l) { if (l.account === 'cash.' + c) orig += l.side === 'dr' ? l.amountMinor : -l.amountMinor; }); });
    return '<tr><td>' + c + '</td><td class="n">' + fmt(orig, c) + '</td><td class="n">' + fmt(base, 'YER') + '</td></tr>';
  }).join('');
  var ex = setOf('exchange').slice().reverse().map(function (d) {
    return '<tr><td class="n">' + esc(d.id) + ' <button class="pb" onclick="printDoc(\'exchange\',\'' + esc(d.id) + '\')">طباعة</button></td><td class="n">' + esc(d.date) + '</td><td class="n">' + d.sell.cur + ' ' + fmt(d.sell.minor, d.sell.cur) +
      '</td><td class="n">' + d.buy.cur + ' ' + fmt(d.buy.minor, d.buy.cur) + '</td></tr>';
  }).join('');
  var inj = can('owner_injection') ? '<div class="card"><h2>إيداع رأس مال من المالك</h2><form class="g" onsubmit="return addInjection(this)">' +
    '<label>التاريخ<input type="date" name="d" required value="' + todayIso() + '"></label>' +
    '<label>العملة<select name="c">' + curOptions() + '</select></label>' +
    '<label>المبلغ<input name="a" inputmode="decimal" required style="width:140px"></label><button class="p">تسجيل الإيداع</button></form>' +
    '<p class="note">النقد الداخل للصندوق يجب أن يكون له مصدر مسجّل. هذا الإيداع يُقيَّد على رأس مال المالك.</p></div>' : '';
  return inj + '<div class="card"><h2>أرصدة الصندوق (بكل عملة)</h2><table><tr><th>العملة</th><th class="n">الرصيد بالعملة</th><th class="n">المعادل يمني</th></tr>' + bal + '</table></div>' +
    '<div class="card"><h2>صرف عملة</h2><form class="g" onsubmit="return addExchange(this)">' +
    '<label>التاريخ<input type="date" name="d" required value="' + todayIso() + '"></label>' +
    '<label>نبيع<select name="sc"><option>SAR</option><option>YER</option><option>USD</option><option>OMR</option><option>AED</option></select></label>' +
    '<label>المبلغ<input name="sa" inputmode="decimal" required style="width:130px"></label>' +
    '<label>نشتري<select name="bc"><option>YER</option><option>SAR</option><option>USD</option><option>OMR</option><option>AED</option></select></label>' +
    '<label>المبلغ المستلم<input name="ba" inputmode="decimal" required style="width:130px"></label>' +
    '<button class="p">تسجيل الصرف</button></form>' +
    '<p class="note">المبالغ الفعلية هي ما يحدد الفرق. الفرق بين القيمة بالأسعار الرسمية والقيمة الفعلية يُقيَّد كربح أو خسارة صرف. يجب أن يكون سعر كل عملة موثقاً لهذا التاريخ.</p>' +
    '<table style="margin-top:10px"><tr><th class="n">رقم</th><th class="n">التاريخ</th><th class="n">تم بيع</th><th class="n">تم شراء</th></tr>' + (ex || '<tr><td colspan="4" class="note">لا عمليات صرف</td></tr>') + '</table></div>';
}
function addInjection(f) {
  return run(function () {
    return ERP.injectCapital(ctx(), { id: nextId('INJ', 'injection'), date: f.d.value, amount: f.a.value, currency: f.c.value, by: me().name }).id;
  }, 'تم تسجيل الإيداع', 'owner_injection', 'إيداع رأس مال') || false;
}
function addExchange(f) {
  return run(function () {
    return ERP.exchange(ctx(), { id: nextId('EXC', 'exchange'), date: f.d.value, sellCur: f.sc.value, sellAmount: f.sa.value,
      buyCur: f.bc.value, buyAmount: f.ba.value, by: me().name }).id;
  }, 'تم تسجيل الصرف', 'exchange', 'صرف عملة') || false;
}

/* ---------- المصاريف ---------- */
function vExpenses() {
  if (!can('expense')) return denied('expense');
  var cats = ST.expCats.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('');
  var rows = setOf('expense').slice().reverse().map(function (d) {
    return rowOf([esc(d.id) + ' <button class="pb" onclick="printDoc(\'expense\',\'' + esc(d.id) + '\')">طباعة</button>', esc(d.date), esc(d.category), esc(d.payee || '—'), d.currency + ' ' + fmt(d.amountMinor, d.currency), fmt(d.baseMinor, 'YER'), d.paidNow ? 'نقداً' : 'على الحساب']);
  });
  return '<div class="card"><h2>تسجيل مصروف</h2><form class="g" onsubmit="return addExpense(this)">' +
    '<label>التاريخ<input type="date" name="d" required value="' + todayIso() + '"></label>' +
    '<label>البند<select name="cat">' + cats + '</select></label>' +
    '<label>العملة<select name="c">' + curOptions() + '</select></label>' +
    '<label>المبلغ<input name="a" inputmode="decimal" required style="width:130px"></label>' +
    '<label>الدفع<select name="pm" onchange="this.form.payee.parentNode.style.display=this.value===\'credit\'?\'flex\':\'none\'"><option value="cash">نقداً من الصندوق</option><option value="credit">على الحساب</option></select></label>' +
    '<label style="display:none">الجهة الدائنة<input name="payee" list="sups"></label>' +
    '<label>ملاحظة<input name="n" style="width:180px"></label>' +
    '<button class="p">حفظ المصروف</button></form>' +
    '<p class="note">المصروف المدفوع نقداً يُخصم من الصندوق بالعملة نفسها، ولا يُقبل إن تجاوز الرصيد. المصروف على الحساب يصبح ديناً على الجهة الدائنة.</p></div>' +
    '<div class="card"><h2>بنود المصاريف</h2><form class="g" onsubmit="return addExpCat(this)"><label>بند جديد<input name="c" required></label><button class="p">إضافة البند</button></form>' +
    '<p class="note">البنود الأولية عامة وقابلة للتعديل: ' + esc(DEFAULT_EXP_CATS.join('، ')) + '.</p></div>' +
    '<div class="card"><h2>المصاريف</h2><table><tr><th class="n">رقم</th><th class="n">التاريخ</th><th>البند</th><th>الجهة</th><th class="n">المبلغ</th><th class="n">يمني</th><th>الدفع</th></tr>' +
    (rows.join('') || '<tr><td colspan="7" class="note">لا مصاريف</td></tr>') + '</table></div>';
}
function addExpense(f) {
  return run(function () {
    return ERP.expense(ctx(), { id: nextId('EXP', 'expense'), date: f.d.value, category: f.cat.value, amount: f.a.value,
      currency: f.c.value, paidNow: f.pm.value === 'cash', payee: f.payee.value.trim(), note: f.n.value.trim(), by: me().name }).id;
  }, 'تم تسجيل المصروف', 'expense', 'مصروف') || false;
}
function addExpCat(f) {
  return run(function () {
    var c = f.c.value.trim();
    if (!c) throw new Error('اكتب اسم البند');
    if (ST.expCats.indexOf(c) >= 0) throw new Error('البند موجود');
    ST.expCats.push(c);
    return c;
  }, 'تمت إضافة البند', 'expense', 'بند مصروف') || false;
}

/* ---------- الإقفال والجرد ---------- */
function vClose() {
  if (!can('close')) return denied('close');
  var curs = ['YER', 'SAR', 'USD', 'OMR', 'AED'];
  var rows = curs.map(function (c) {
    var bal = ERP.cashBal(ST.book, c);
    var last = ST.book.docs.filter(function (d) { return d.type === 'count' && d.currency === c; }).slice(-1)[0];
    return rowOf([c, fmt(bal, c), last ? esc(last.date) : '—', last ? (last.diffMinor ? fmt(last.diffMinor, c) : 'مطابق') : 'لم يُجرد']);
  }).join('');
  var closed = ST.book.closures.slice().reverse().map(function (x) {
    return rowOf([esc(x.id), esc(x.from || 'بداية الدفاتر'), esc(x.through), esc(x.by || '')]);
  }).join('');
  var curOpts = curs.map(function (c) { return '<option>' + c + '</option>'; }).join('');
  return '<div class="card"><h2>الفترة المقفلة</h2>' +
    '<p>' + (ST.book.closedThrough ? 'مُقفلة حتى <b class="n">' + esc(ST.book.closedThrough) + '</b>. لا يُرحَّل ولا يُعدَّل شيء بتاريخ داخلها.' : '<span class="warn">لا توجد فترة مُقفلة بعد.</span>') + '</p>' +
    '<table><tr><th>العملة</th><th class="n">الرصيد الدفتري</th><th class="n">آخر جرد</th><th class="n">الفرق</th></tr>' + rows + '</table></div>' +
    '<div class="card"><h2>جرد الصندوق الفعلي</h2><form class="g" onsubmit="return countF(this)">' +
    '<label>التاريخ<input type="date" name="d" required value="' + todayIso() + '"></label>' +
    '<label>العملة<select name="c">' + curOpts + '</select></label>' +
    '<label>المعدود فعلاً<input name="a" inputmode="decimal" required style="width:150px"></label>' +
    '<button class="p">تسجيل الجرد</button></form>' +
    '<p class="note">الفرق بين المعدود والدفتري يُقيَّد كعجز أو زيادة صندوق، ولا يُعدَّل الرصيد بصمت. الجرد لا يلزمه قيد إن طابق الدفتر.</p></div>' +
    '<div class="card"><h2>إقفال الفترة</h2><form class="g" onsubmit="return closeF(this)">' +
    '<label>حتى تاريخ<input type="date" name="t" required value="' + todayIso() + '"></label>' +
    '<button class="p">إقفال الفترة</button></form>' +
    '<p class="note">الإقفال يتطلب جرداً لكل عملة لها رصيد نقدي ضمن الفترة. الإقفال يتقدم للأمام فقط، ولا يُعاد فتح الفترة. التصحيح بعد الإقفال يكون بقيد بتاريخ لاحق.</p>' +
    '<table style="margin-top:10px"><tr><th>الرقم</th><th>من</th><th>حتى</th><th>بواسطة</th></tr>' + (closed || '<tr><td colspan="4" class="note">لا إقفالات</td></tr>') + '</table></div>';
}
function countF(f) {
  return run(function () {
    var r = ERP.countCash(ctx(), { id: nextId('CNT', 'count'), date: f.d.value, currency: f.c.value, counted: f.a.value, by: me().name });
    return f.c.value + ' ' + r.diffMinor;
  }, 'تم تسجيل الجرد', 'close', 'جرد صندوق') || false;
}
function closeF(f) {
  return run(function () {
    var r = ERP.closePeriod(ctx(), { id: nextId('CLS', 'closure'), through: f.t.value, by: me().name });
    return 'إقفال حتى ' + r.through;
  }, 'تم إقفال الفترة', 'close', 'إقفال الفترة') || false;
}

/* ---------- الذمم ---------- */
/* ---------- الذمم ---------- */
/* كل حساب = طرف + عملة. لا تُجمع الأرصدة بعملات مختلفة؛ يُجمع المعادل بالريال اليمني بسعر الاستحقاق فقط.
   الحالة تُشتق من حركات الدفتر ولا تُخزَّن، فالبيانات والحركات السابقة تبقى كما هي. */
var DEBT_CUR_LIST = ['YER', 'SAR', 'USD', 'OMR', 'AED'];
var DEBT_STATUS = [['all', 'الكل'], ['open', 'مفتوحة'], ['partial', 'مسددة جزئياً'], ['settled', 'مسددة بالكامل']];

/* رصيد كل حساب (طرف وعملة) مع المسدَّد والمتبقي. from/to يحددان الفترة: الرصيد يُحسب حتى نهاية الفترة. */
function debtRows(kind, from, to) {
  var map = {};
  ST.ledger.moves.forEach(function (m) {
    if (m.key.indexOf(kind + ':') !== 0) return;
    if (to && m.date > to) return;
    var k = m.party + '|' + m.currency;
    var r = map[k];
    if (!r) r = map[k] = { kind: kind, key: kind + ':' + m.party, party: m.party, cur: m.currency, balance: 0, base: 0,
      charged: 0, settled: 0, reduced: false, inRange: false, lastDate: '' };
    r.balance += m.amount; r.base += m.base;
    if (!from || m.date >= from) {
      r.inRange = true;
      if (m.amount > 0) r.charged += m.amount; else r.settled -= m.amount;
    }
    if (m.amount < 0) r.reduced = true;
    if (!r.lastDate || m.date > r.lastDate) r.lastDate = m.date;
  });
  return Object.keys(map).map(function (k) { return map[k]; })
    .filter(function (r) { return r.inRange || r.balance !== 0; })
    .map(function (r) {
      r.status = r.balance > 0 ? (r.reduced ? 'partial' : 'open') : (r.balance < 0 ? 'credit' : 'settled');
      return r;
    });
}
/* الصفوف بعد تطبيق الفلاتر: الاسم والحالة والفترة */
function debtVisible(kind) {
  var q = String(DEBT.q || '').trim().toLowerCase();
  return debtRows(kind, DEBT.from, DEBT.to).filter(function (r) {
    return (!q || r.party.toLowerCase().indexOf(q) >= 0) && (DEBT.status === 'all' || DEBT.status === r.status);
  }).sort(function (a, b) {
    if (a.party !== b.party) return a.party < b.party ? -1 : 1;
    return a.cur < b.cur ? -1 : 1;
  });
}
/* إجمالي اليوم للذمم المستحقة (الأرصدة الموجبة فقط) بكل عملة، ومعادلها بالريال اليمني */
function debtSum(kind) {
  var out = { cur: {}, base: 0, n: 0 };
  debtRows(kind, '', '').forEach(function (r) {
    if (r.balance > 0) { out.cur[r.cur] = (out.cur[r.cur] || 0) + r.balance; out.base += r.base; out.n++; }
  });
  return out;
}
function debtBadge(st) {
  var m = {
    open: ['مفتوحة', 'var(--warn)', 'var(--warnbg)'],
    partial: ['مسددة جزئياً', '#1D4ED8', 'var(--soft)'],
    settled: ['مسددة بالكامل', 'var(--ok)', 'var(--okbg)'],
    credit: ['رصيد دائن', '#6D28D9', '#EDE9FE']
  }[st] || ['—', 'var(--mut)', 'transparent'];
  return '<span style="display:inline-block;padding:2px 10px;border-radius:999px;font-size:12.5px;color:' + m[1] + ';background:' + m[2] + '">' + m[0] + '</span>';
}
function debtMoveLabel(ref, kind) {
  var p = String(ref).split(':')[0], doc = String(ref).slice(p.length + 1);
  if (p === 'SAL') return 'فاتورة بيع ' + doc;
  if (p === 'PUR') return 'فاتورة شراء ' + doc;
  if (p === 'SET') return 'تسديد نقدي — سند ' + doc;
  if (p === 'SRET') return 'مرتجع بيع ' + doc;
  if (p === 'PRET') return 'مرتجع شراء ' + doc;
  if (p === 'EXP') return 'مصروف ' + doc;
  if (p === 'DADJ') {
    var d = ST.book.docs.filter(function (x) { return x.type === 'debt_adjustment' && x.id === doc; })[0];
    var t = d && (ERP.DEBT_ADJ[kind] || []).filter(function (x) { return x.key === d.adjType; })[0];
    return 'حركة أخرى — ' + (t ? t.label : doc);
  }
  return ref;
}
/* أثر القيد على الصندوق بعملة الحساب (موجب = دخل للصندوق) */
function debtCash(entry, cur) {
  var v = 0;
  entry.lines.forEach(function (l) { if (l.account === 'cash.' + cur) v += l.side === 'dr' ? l.amountMinor : -l.amountMinor; });
  return v;
}
function debtAdjHelp(kind, type) {
  var t = (ERP.DEBT_ADJ[kind] || []).filter(function (x) { return x.key === type; })[0];
  if (!t) return '';
  var inc = t.dir === 'increase';
  if (kind === 'AR') {
    return inc ? 'يرفع مديونية العميل بالمبلغ، ويُرحَّل مقابله في «إيرادات تسويات الذمم». لا يمس الصندوق.'
      : 'يخفض مديونية العميل بالمبلغ، ويُرحَّل مقابله في «مصروفات تسويات الذمم» (خصم أو شطب). لا يمس الصندوق ولا يُنشئ فرق صرف.';
  }
  return inc ? 'يرفع المستحق للمورد بالمبلغ، ويُرحَّل مقابله في «مصروفات تسويات الذمم». لا يمس الصندوق.'
    : 'يخفض المستحق للمورد بالمبلغ، ويُرحَّل مقابله في «إيرادات تسويات الذمم». لا يمس الصندوق ولا يُنشئ فرق صرف.';
}
function debtNextAdj() {
  var n = ST.book.docs.filter(function (d) { return d.type === 'debt_adjustment'; }).length + 1;
  return 'ADJ-' + String(n).padStart(4, '0');
}
/* تشغيل عملية مع تفاصيل تُحفظ في سجل التدقيق. fn تعيد { ref, detail } أو ترمي خطأً. */
function runDetail(fn, okMsg, perm, action) {
  if (perm && !can(perm)) { audit(action, '', 'مرفوضة: لا صلاحية'); save(); toast('لا تملك صلاحية هذه العملية', true); return false; }
  try {
    var out = fn();
    audit(action, out.ref, 'معتمدة', { detail: out.detail });
    save(); render(); toast(okMsg);
    return true;
  } catch (e) {
    audit(action + ' (رُفضت)', '', 'مرفوضة: ' + (e.message || e), {});
    save(); toast(e.message || String(e), true);
    return false;
  }
}
/* حماية من التكرار: الحركة نفسها بالمعطيات نفسها لا تُسجَّل مرتين خلال فترة قصيرة بعد نجاح */
function debtDuplicate(fp) {
  var last = DEBT.last;
  if (last && last.fp === fp && Date.now() - last.at < 5000) {
    toast('هذه الحركة سُجّلت للتو. راجع سجل الحساب قبل إعادة الإدخال.', true);
    return true;
  }
  return false;
}
function debtSettleSubmit(f) {
  var fp = ['S', DEBT.kind, DEBT.party, DEBT.cur, f.d.value, f.a.value].join('|');
  if (debtDuplicate(fp)) return false;
  var ok = runDetail(function () {
    var id = f.id.value;
    ERP.settle(ctx(), { kind: DEBT.kind, party: DEBT.party, id: id, date: f.d.value, currency: DEBT.cur, amount: f.a.value, by: me().name });
    return { ref: id, detail: (DEBT.kind === 'AR' ? 'عميل ' : 'مورد ') + DEBT.party + ' — تسديد ' + f.a.value + ' ' + DEBT.cur + ' بتاريخ ' + f.d.value + ' — سند ' + id };
  }, 'تم تسجيل التسديد', 'settle', 'تسديد دين');
  if (ok) DEBT.last = { fp: fp, at: Date.now() };
  return ok || false;
}
function debtAdjSubmit(f) {
  var kind = DEBT.kind, party = DEBT.party, cur = f.c.value, type = f.t.value;
  var fp = ['A', kind, party, cur, type, f.d.value, f.a.value].join('|');
  if (debtDuplicate(fp)) return false;
  var ok = runDetail(function () {
    var id = f.id.value;
    ERP.debtAdjustment(ctx(), { id: id, kind: kind, party: party, type: type, date: f.d.value, currency: cur, amount: f.a.value, notes: f.n.value.trim(), by: me().name });
    DEBT.cur = cur;
    var t = (ERP.DEBT_ADJ[kind] || []).filter(function (x) { return x.key === type; })[0];
    return { ref: id, detail: (kind === 'AR' ? 'عميل ' : 'مورد ') + party + ' — ' + (t ? t.label : type) + ' — ' +
      (t && t.dir === 'increase' ? '+' : '−') + f.a.value + ' ' + cur + ' بتاريخ ' + f.d.value + (f.n.value.trim() ? ' — ملاحظات: ' + f.n.value.trim() : '') };
  }, 'تم حفظ الحركة وتحديث الرصيد', 'settle', 'حركة أخرى على ذمة');
  if (ok) DEBT.last = { fp: fp, at: Date.now() };
  return ok || false;
}
function debtOpen(kind, party, cur) {
  DEBT.kind = kind; DEBT.party = party; DEBT.cur = cur; DEBT.entry = ''; DEBT.pane = 'settle';
  render();
}
function debtOpenEl(el) { debtOpen(el.getAttribute('data-k'), el.getAttribute('data-p'), el.getAttribute('data-c')); }
function debtSetKind(k) { DEBT.kind = k; DEBT.party = ''; DEBT.entry = ''; render(); }
function debtSet(field, value) { DEBT[field] = value; render(); }
function debtPane(p) { DEBT.pane = p; render(); }
function debtToggleEntry(el) { var id = el.getAttribute('data-e'); DEBT.entry = DEBT.entry === id ? '' : id; render(); }
function debtPrintMove(el) { pvOpen({ kind: 'movement', docId: el.getAttribute('data-ref'), ref: pvRefNo('MOV') }); }
function debtFillFull() {
  var bal = ERP.balance(ST.ledger, DEBT.kind + ':' + DEBT.party, DEBT.cur);
  var el = document.getElementById('dsAmt');
  if (el && bal > 0) el.value = ERP.fromMinor(bal, DEBT.cur);
}
function debtAdjHelpUpdate(sel) {
  var el = document.getElementById('adjHelp');
  if (el) el.textContent = debtAdjHelp(DEBT.kind, sel.value);
}
function debtPrintAccounts() { pvOpen({ kind: 'debts', ref: pvRefNo('DBT') }); }

function debtCard(kind, title, sub) {
  var s = debtSum(kind);
  var lines = DEBT_CUR_LIST.filter(function (c) { return s.cur[c]; }).map(function (c) {
    return '<div><small>بـ ' + c + '</small><b class="n">' + fmt(s.cur[c], c) + '</b></div>';
  }).join('');
  return '<div class="card" style="flex:1 1 320px;margin:0"><h2>' + esc(title) + '</h2><p class="note">' + esc(sub) + '</p>' +
    (lines ? '<div class="kpi">' + lines + '</div>' : '<p class="note">لا توجد ذمم مستحقة.</p>') +
    (s.n ? '<p class="note">' + s.n + ' حساباً مستحقاً. المعادل بالريال اليمني حسب سعر الاستحقاق: <b class="n">' + fmt(s.base, 'YER') + '</b></p>' : '') +
    '</div>';
}

function debtLogHtml(kind, party, cur) {
  var key = kind + ':' + party;
  var rows = ERP.statement(ST.ledger, key).filter(function (x) {
    return x.currency === cur && (!DEBT.from || x.date >= DEBT.from) && (!DEBT.to || x.date <= DEBT.to);
  });
  if (!rows.length) return '<tr><td colspan="8" class="note">لا حركات في هذه الفترة</td></tr>';
  return rows.map(function (s) {
    var entry = ST.book.entries.filter(function (e) { return e.ref === s.ref; })[0];
    var cash = entry ? debtCash(entry, cur) : 0;
    var main = '<tr><td class="n">' + esc(s.date) + '</td><td>' + esc(debtMoveLabel(s.ref, kind)) + '</td><td class="n">' + esc(s.ref) + '</td>' +
      '<td class="n">' + (entry ? '<button data-e="' + esc(entry.id) + '" onclick="debtToggleEntry(this)">' + esc(entry.id) + '</button>' : '—') + '</td>' +
      '<td class="n">' + (cash ? (cash > 0 ? '+' : '−') + fmt(Math.abs(cash), cur) : '—') + '</td>' +
      '<td class="n" style="color:' + (s.amount < 0 ? 'var(--ok)' : 'var(--tx)') + '">' + (s.amount < 0 ? '−' : '+') + fmt(Math.abs(s.amount), cur) + '</td>' +
      '<td class="n"><b>' + fmt(s.balanceAfter, cur) + '</b></td>' +
      '<td><button data-ref="' + esc(s.ref) + '" onclick="debtPrintMove(this)">طباعة</button></td></tr>';
    var detail = '';
    if (entry && DEBT.entry === entry.id) {
      detail = '<tr><td colspan="8" style="background:var(--soft)"><b>القيد المحاسبي ' + esc(entry.id) + '</b> — ' + esc(entry.memo) +
        '<table style="margin-top:6px"><tr><th>الحساب</th><th class="n">الجانب</th><th class="n">المبلغ</th><th class="n">يمني</th></tr>' +
        entry.lines.map(function (l) {
          return '<tr><td>' + esc(accLabel(l.account)) + '</td><td class="n">' + (l.side === 'dr' ? 'مدين' : 'دائن') + '</td><td class="n">' + esc(l.currency) + ' ' + fmt(l.amountMinor, l.currency) + '</td><td class="n">' + fmt(l.baseMinor, 'YER') + '</td></tr>';
        }).join('') + '</table></td></tr>';
    }
    return main + detail;
  }).join('');
}

function debtSettleForm(bal) {
  return '<form class="g" onsubmit="return debtSettleSubmit(this)">' +
    '<input type="hidden" name="id" value="' + esc(nextSet()) + '">' +
    '<label>التاريخ<input type="date" name="d" required value="' + todayIso() + '"></label>' +
    '<label>المبلغ بـ ' + esc(DEBT.cur) + '<input id="dsAmt" name="a" inputmode="decimal" required style="width:150px"></label>' +
    '<button type="button" onclick="debtFillFull()"' + (bal > 0 ? '' : ' disabled') + '>تسديد كلي (' + (bal > 0 ? fmt(bal, DEBT.cur) : '0') + ')</button>' +
    '<button class="p">تسجيل التسديد</button></form>' +
    '<p class="note">لا يُقبل أكثر من المتبقي بالعملة نفسها. إن اختلف سعر التسديد عن سعر الاستحقاق يُقيَّد فرق الصرف تلقائياً.</p>';
}
function debtAdjForm() {
  var kind = DEBT.kind;
  var types = (ERP.DEBT_ADJ[kind] || []).map(function (t) { return '<option value="' + t.key + '">' + esc(t.label) + '</option>'; }).join('');
  var curs = Object.keys(ERP.CURRENCIES).map(function (c) { return '<option' + (c === DEBT.cur ? ' selected' : '') + '>' + c + '</option>'; }).join('');
  var first = ERP.DEBT_ADJ[kind][0].key;
  return '<form class="g" onsubmit="return debtAdjSubmit(this)">' +
    '<input type="hidden" name="id" value="' + esc(debtNextAdj()) + '">' +
    '<label>نوع الحركة<select name="t" onchange="debtAdjHelpUpdate(this)">' + types + '</select></label>' +
    '<label>العملة<select name="c">' + curs + '</select></label>' +
    '<label>التاريخ<input type="date" name="d" required value="' + todayIso() + '"></label>' +
    '<label>المبلغ<input name="a" inputmode="decimal" required style="width:140px"></label>' +
    '<label style="flex:1 1 200px">ملاحظات (اختياري)<input name="n" maxlength="200"></label>' +
    '<button class="p">حفظ الحركة</button></form>' +
    '<p class="note" id="adjHelp">' + esc(debtAdjHelp(kind, first)) + '</p>' +
    '<p class="note">الحركة الأخرى ليست تسديداً نقدياً: لا تدخل الصندوق، وأثرها على الذمة يتحدد بنوعها. العملات هنا هي المعتمدة في النظام.</p>';
}

function vDebts() {
  if (!can('settle')) return denied('settle');
  var kind = DEBT.kind;
  var list = debtVisible(kind);
  var tabs = '<div class="g" style="margin-bottom:10px">' +
    '<button class="' + (kind === 'AR' ? 'p' : '') + '" onclick="debtSetKind(\'AR\')">الذمم المدينة: مستحقة لنا (العملاء)</button>' +
    '<button class="' + (kind === 'AP' ? 'p' : '') + '" onclick="debtSetKind(\'AP\')">الذمم الدائنة: مستحقة علينا (الموردون)</button></div>';
  var summary = '<div class="g" style="align-items:stretch;margin-bottom:12px">' +
    debtCard('AR', 'إجمالي المستحق لنا', 'مجموع أرصدة العملاء المدينة اليوم، بكل عملة على حدة.') +
    debtCard('AP', 'إجمالي المستحق علينا', 'مجموع أرصدة الموردين الدائنة اليوم، بكل عملة على حدة.') + '</div>';
  var filters = '<div class="g" style="margin-bottom:10px">' +
    '<label>بحث بالاسم<input value="' + esc(DEBT.q) + '" placeholder="اسم العميل أو المورد" onchange="debtSet(\'q\',this.value)"></label>' +
    '<label>الحالة<select onchange="debtSet(\'status\',this.value)">' + DEBT_STATUS.map(function (s) {
      return '<option value="' + s[0] + '"' + (DEBT.status === s[0] ? ' selected' : '') + '>' + s[1] + '</option>';
    }).join('') + '</select></label>' +
    '<label>من تاريخ<input type="date" value="' + esc(DEBT.from) + '" onchange="debtSet(\'from\',this.value)"></label>' +
    '<label>إلى تاريخ<input type="date" value="' + esc(DEBT.to) + '" onchange="debtSet(\'to\',this.value)"></label>' +
    '<label>فتح كشف حساب<input id="pty" list="ptys" value="" placeholder="اختر أو اكتب الاسم" onchange="debtOpenByName(this.value)"></label>' +
    '</div>' + datalist('ptys', partyList(kind));
  var table = '<table><tr><th>الطرف</th><th>العملة</th><th class="n">إجمالي المستحق</th><th class="n">المسدّد أو المخفّض</th><th class="n">المتبقي</th><th>الحالة</th><th class="n">آخر حركة</th><th></th></tr>' +
    (list.map(function (r) {
      var sel = DEBT.party === r.party && DEBT.cur === r.cur && DEBT.kind === kind;
      return '<tr' + (sel ? ' style="background:var(--soft)"' : '') + '><td>' + esc(r.party) + '</td><td>' + esc(r.cur) + '</td>' +
        '<td class="n">' + fmt(r.charged, r.cur) + '</td><td class="n">' + fmt(r.settled, r.cur) + '</td>' +
        '<td class="n"><b>' + fmt(r.balance, r.cur) + '</b></td><td>' + debtBadge(r.status) + '</td><td class="n">' + esc(r.lastDate) + '</td>' +
        '<td><button data-k="' + kind + '" data-p="' + esc(r.party) + '" data-c="' + esc(r.cur) + '" onclick="debtOpenEl(this)">فتح</button></td></tr>';
    }).join('') || '<tr><td colspan="8" class="note">لا توجد ذمم تطابق الفلاتر</td></tr>') + '</table>';
  var listCard = '<div class="card"><div class="pv-bar" style="justify-content:space-between;margin-bottom:8px"><h2>' +
    (kind === 'AR' ? 'الذمم المدينة' : 'الذمم الدائنة') + ' (' + list.length + ')</h2>' +
    '<button onclick="debtPrintAccounts()">طباعة كشف الذمم</button></div>' + filters + '<div style="overflow-x:auto">' + table + '</div>' +
    '<p class="note">المسدّد أو المخفّض يشمل التسديد النقدي والخصم والشطب. المتبقي = الرصيد حتى نهاية الفترة المختارة.</p></div>';
  var panel = '';
  if (DEBT.party && DEBT.kind === kind) panel = debtAccountPanel(kind);
  return tabs + summary + listCard + panel;
}
function debtOpenByName(name) {
  var n = String(name || '').trim();
  if (!n) return;
  var rows = debtRows(DEBT.kind, '', '').filter(function (r) { return r.party === n; });
  if (!rows.length) { toast('لا توجد ذمة مسجلة لهذا الاسم في هذا القسم', true); return; }
  debtOpen(DEBT.kind, n, rows[0].cur);
}
/* الفواتير الآجلة لعميل بعملة واحدة، مع حالة كل فاتورة. الحالة مشتقة من دفتر الذمم */
function debtInvoiceTable(party, cur) {
  var INV = ERP.invoiceStatuses(ST.book, ST.ledger);
  var list = Object.keys(INV).map(function (k) { return INV[k]; }).filter(function (x) {
    return x.party === party && x.currency === cur && x.saleType === 'credit';
  }).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.id < b.id ? -1 : 1); });
  if (!list.length) return '';
  var rows = list.map(function (x) {
    return '<tr><td class="n">' + esc(x.id) + '</td><td class="n">' + esc(x.date) + '</td><td class="n">' + fmt(x.netMinor, cur) +
      '</td><td class="n">' + fmt(x.advanceMinor, cur) + '</td><td class="n">' + fmt(x.settledMinor, cur) +
      '</td><td class="n">' + fmt(x.reducedMinor, cur) + '</td><td class="n"><b>' + fmt(x.remainingMinor, cur) + '</b></td>' +
      '<td>' + invStatusTag(x.status) + '</td><td><button class="pb" onclick="printInvoice(\'' + esc(x.id) + '\')">طباعة</button></td></tr>';
  }).join('');
  return '<div class="card"><h2>الفواتير الآجلة لهذا الحساب</h2><div style="overflow-x:auto"><table><tr><th class="n">الفاتورة</th><th class="n">التاريخ</th>' +
    '<th class="n">الإجمالي</th><th class="n">الدفعة المقدمة</th><th class="n">المسدَّد لاحقاً</th><th class="n">المرتجع أو المخفّض</th><th class="n">المتبقي</th><th>الحالة</th><th></th></tr>' +
    rows + '</table></div><p class="note">التسديد يُوزَّع على أقدم الفواتير المفتوحة أولاً. الحالة تُحسب من دفتر الذمم ولا تُخزَّن.</p></div>';
}
function debtAccountPanel(kind) {
  var party = DEBT.party, cur = DEBT.cur;
  var today = debtRows(kind, '', '').filter(function (r) { return r.party === party && r.cur === cur; })[0] || { balance: 0, base: 0, charged: 0, settled: 0, status: 'settled' };
  var period = debtRows(kind, DEBT.from, DEBT.to).filter(function (r) { return r.party === party && r.cur === cur; })[0] || { balance: 0, base: 0, charged: 0, settled: 0, status: 'settled' };
  var bal = ERP.balance(ST.ledger, kind + ':' + party, cur);
  var head = '<div class="card"><div class="pv-bar" style="justify-content:space-between"><h2>' + (kind === 'AR' ? 'كشف حساب عميل' : 'كشف حساب مورد') + ': ' + esc(party) + ' (' + esc(cur) + ')</h2>' +
    '<div class="g"><span>' + debtBadge(period.status) + '</span><button onclick="debtPrintAccounts()">طباعة كشف الذمم</button><button onclick="pvOpen({kind:\'statement\', ref: pvRefNo(\'STM\')})">طباعة كشف الحساب</button></div></div>' +
    '<div class="kpi" style="margin-top:8px"><div><small>إجمالي المستحق (الفترة)</small><b class="n">' + fmt(period.charged, cur) + '</b></div>' +
    '<div><small>المسدّد أو المخفّض (الفترة)</small><b class="n">' + fmt(period.settled, cur) + '</b></div>' +
    '<div><small>المتبقي حتى نهاية الفترة</small><b class="n">' + fmt(period.balance, cur) + '</b></div>' +
    '<div><small>المعادل بالريال اليمني</small><b class="n">' + fmt(period.base, 'YER') + '</b></div></div></div>';
  var actions = '<div class="card"><h2>إضافة حركة</h2>' +
    '<div class="g" style="margin-bottom:10px"><button class="' + (DEBT.pane === 'settle' ? 'p' : '') + '" onclick="debtPane(\'settle\')">تسديد نقدي</button>' +
    '<button class="' + (DEBT.pane === 'adj' ? 'p' : '') + '" onclick="debtPane(\'adj\')">حركة أخرى</button></div>' +
    (DEBT.pane === 'adj' ? debtAdjForm() : debtSettleForm(today.balance > 0 && cur ? bal : 0)) + '</div>';
  var log = '<div class="card"><h2>سجل الحركات</h2><div style="overflow-x:auto"><table><tr><th class="n">التاريخ</th><th>النوع</th><th class="n">المرجع</th><th class="n">القيد</th>' +
    '<th class="n">الصندوق</th><th class="n">الحركة</th><th class="n">الرصيد بعدها</th><th></th></tr>' + debtLogHtml(kind, party, cur) + '</table></div>' +
    '<p class="note">كل حركة مرتبطة بقيدها المحاسبي الموجود؛ الضغط على رقم القيد يعرض سطوره دون إنشاء قيد جديد.</p></div>';
  return head + actions + (kind === 'AR' ? debtInvoiceTable(party, cur) : '') + log;
}

/* طباعة إشعار حركة واحدة من سجل الحساب */
function pvMovementSheet() {
  var kind = DEBT.kind, party = DEBT.party, cur = DEBT.cur;
  var s = ERP.statement(ST.ledger, kind + ':' + party).filter(function (x) { return x.currency === cur && x.ref === PV.docId; })[0];
  if (!s) return '<p>الحركة غير موجودة.</p>';
  var entry = ST.book.entries.filter(function (e) { return e.ref === s.ref; })[0];
  var lines = entry ? '<h3>القيد المحاسبي المرتبط (' + esc(entry.id) + ')</h3><table><thead><tr><th>الحساب</th><th class="n">الجانب</th><th class="n">المبلغ</th><th class="n">يمني</th></tr></thead><tbody>' +
    entry.lines.map(function (l) {
      return '<tr><td>' + esc(accLabel(l.account)) + '</td><td class="n">' + (l.side === 'dr' ? 'مدين' : 'دائن') + '</td><td class="n">' + esc(l.currency) + ' ' + fmt(l.amountMinor, l.currency) + '</td><td class="n">' + fmt(l.baseMinor, 'YER') + '</td></tr>';
    }).join('') + '</tbody></table>' : '';
  return pvSheetHead('إشعار حركة ' + (kind === 'AR' ? 'عميل' : 'مورد'), 'الطرف: ' + esc(party) + ' · العملة: ' + esc(cur) + ' · تاريخ الطباعة: ' + todayIso()) +
    '<div class="pv-body"><table class="pv-kv">' +
    '<tr><th>نوع الحركة</th><td>' + esc(debtMoveLabel(s.ref, kind)) + '</td></tr>' +
    '<tr><th>المرجع</th><td>' + esc(s.ref) + '</td></tr>' +
    '<tr><th>التاريخ</th><td>' + esc(s.date) + '</td></tr>' +
    '<tr><th>أثرها على الذمة</th><td>' + (s.amount < 0 ? '−' : '+') + fmt(Math.abs(s.amount), cur) + ' ' + esc(cur) + '</td></tr>' +
    '<tr><th>الرصيد بعد الحركة</th><td>' + fmt(s.balanceAfter, cur) + ' ' + esc(cur) + '</td></tr></table>' + lines + '</div>' + pvFoot(PV.ref);
}
/* كشف الذمم: جدول الحسابات بعد الفلاتر مع إجمالي كل عملة */
function pvDebtsSheet() {
  var kind = DEBT.kind, list = debtVisible(kind);
  var tot = {};
  list.forEach(function (r) { var t = tot[r.cur] || (tot[r.cur] = { charged: 0, settled: 0, balance: 0 }); t.charged += r.charged; t.settled += r.settled; t.balance += r.balance; });
  var rows = list.map(function (r, i) {
    return '<tr><td class="n">' + (i + 1) + '</td><td>' + esc(r.party) + '</td><td class="n">' + esc(r.cur) + '</td><td class="n">' + fmt(r.charged, r.cur) + '</td>' +
      '<td class="n">' + fmt(r.settled, r.cur) + '</td><td class="n"><b>' + fmt(r.balance, r.cur) + '</b></td><td>' + esc(debtStatusText(r.status)) + '</td></tr>';
  }).join('');
  var totals = Object.keys(tot).map(function (c) {
    return '<tr><td colspan="3"><b>الإجمالي بـ ' + esc(c) + '</b></td><td class="n">' + fmt(tot[c].charged, c) + '</td><td class="n">' + fmt(tot[c].settled, c) + '</td><td class="n"><b>' + fmt(tot[c].balance, c) + '</b></td><td></td></tr>';
  }).join('');
  var period = (DEBT.from || DEBT.to) ? ' · الفترة: ' + (DEBT.from || '…') + ' إلى ' + (DEBT.to || '…') : '';
  return pvSheetHead(kind === 'AR' ? 'كشف الذمم المدينة (مستحق لنا)' : 'كشف الذمم الدائنة (مستحق علينا)', 'تاريخ الطباعة: ' + todayIso() + period) +
    '<div class="pv-body"><table><thead><tr><th class="n">#</th><th>الطرف</th><th class="n">العملة</th><th class="n">إجمالي المستحق</th><th class="n">المسدّد أو المخفّض</th><th class="n">المتبقي</th><th>الحالة</th></tr></thead><tbody>' +
    (rows || '<tr><td colspan="7">لا توجد ذمم تطابق الفلاتر</td></tr>') + totals + '</tbody></table></div>' + pvFoot(PV.ref);
}
function debtStatusText(st) { return { open: 'مفتوحة', partial: 'مسددة جزئياً', settled: 'مسددة بالكامل', credit: 'رصيد دائن' }[st] || '—'; }

/* ---------- الشراكات ---------- */
function contractBase(id) {
  var out = { capital: 0, profit: 0, loss: 0, paid: 0 };
  ST.book.docs.forEach(function (d) {
    if (d.contract !== id) return;
    if (d.type === 'capital') out.capital += d.baseMinor;
    if (d.type === 'partner_settlement') { out.profit += d.profitBase; out.loss += d.lossBase; }
    if (d.type === 'partner_payout') out.paid += d.baseMinor;
  });
  return out;
}
function vPartners() {
  if (!can('partner_create') && !can('partner_money')) return denied('partner_create');
  var rows = ST.contracts.map(function (c, i) {
    var st = c.status === 'active' ? '<span class="ok">نشط</span>' : '<span class="warn">مسودة</span>';
    var act = c.status === 'draft' && can('partner_activate') ? '<button class="p" onclick="activateC(' + i + ')">تفعيل (المالك)</button>' : '';
    return '<tr><td>' + esc(c.id) + '</td><td>' + esc(c.partner) + '</td><td class="n">' + esc(c.currency) + ' ' + esc(c.capital) +
      '</td><td class="n">' + esc(c.profitPct) + '%</td><td>' + esc(c.lossPolicy || 'غير محددة') + '</td><td>' + st + '</td><td>' + act + '</td></tr>';
  }).join('');
  var active = ST.contracts.filter(function (c) { return c.status === 'active'; });
  var sums = ST.contracts.map(function (c) {
    var b = contractBase(c.id);
    var payable = -ERP.accountBal(ST.book, 'partner_payable:' + c.id);
    return '<tr><td>' + esc(c.id) + '</td><td class="n">' + fmtR(b.capital) + '</td><td class="n">' + fmtR(b.profit) +
      '</td><td class="n">' + fmtR(b.loss) + '</td><td class="n">' + fmtR(b.paid) + '</td><td class="n">' + fmtR(payable) + '</td></tr>';
  }).join('');
  return (can('partner_create') ? '<div class="card"><h2>عقد شراكة جديد</h2><form class="g" onsubmit="return addContract(this)">' +
    '<label>رقم العقد<input name="id" required placeholder="K-001" style="width:110px"></label>' +
    '<label>اسم الشريك<input name="pa" required></label>' +
    '<label>العملة<select name="c"><option>YER</option><option>SAR</option><option>USD</option><option>OMR</option><option>AED</option></select></label>' +
    '<label>رأس المال<input name="cap" inputmode="decimal" required style="width:130px"></label>' +
    '<label>نسبة الربح %<input name="pp" inputmode="decimal" required style="width:90px"></label>' +
    '<label>سياسة الخسارة<select name="lp"><option value="">— لم تُحدد —</option><option value="share_by_pct">تُوزع بنسبة</option><option value="company_absorbs">يتحملها المحل</option><option value="capital_absorbs">من رأس المال (غير مُعرّفة)</option></select></label>' +
    '<label>نسبة خسارة الشريك %<input name="pl" inputmode="decimal" style="width:110px"></label>' +
    '<button class="p">إنشاء كمسودة</button></form>' +
    '<p class="note">العقد يُنشأ كمسودة. التفعيل يحتاج سياسة خسارة محددة وتأكيد المالك. لا يوجد ضمان لربح ثابت.</p></div>' : '') +
    '<div class="card"><h2>العقود</h2><table style="margin-top:10px"><tr><th>الرقم</th><th>الشريك</th><th class="n">رأس المال</th><th class="n">الربح</th><th>الخسارة</th><th>الحالة</th><th></th></tr>' +
    (rows || '<tr><td colspan="7" class="note">لا عقود</td></tr>') + '</table></div>' +
    '<div class="card"><h2>ملخص الشركاء (' + rU() + ')</h2><table><tr><th>العقد</th><th class="n">المساهمات</th><th class="n">ربح محقق مُرحَّل</th><th class="n">خسارة مُرحَّلة</th><th class="n">مدفوع</th><th class="n">مستحق للشريك</th></tr>' +
    (sums || '<tr><td colspan="6" class="note">لا عقود</td></tr>') + '</table></div>' +
    (can('partner_money') && active.length ? '<div class="card"><h2>مساهمة شريك</h2><form class="g" onsubmit="return contribF(this)">' +
      '<label>العقد<select name="k">' + active.map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.id) + ' · ' + esc(c.partner) + '</option>'; }).join('') + '</select></label>' +
      '<label>التاريخ<input type="date" name="d" required value="' + todayIso() + '"></label>' +
      '<label>العملة<select name="c"><option>YER</option><option>SAR</option><option>USD</option><option>OMR</option><option>AED</option></select></label>' +
      '<label>المبلغ<input name="a" inputmode="decimal" required style="width:140px"></label><button class="p">تسجيل المساهمة</button></form></div>' +
      '<div class="card"><h2>تسوية شريك (ترحيل نصيبه)</h2><form class="g" onsubmit="return settleC(this)">' +
      '<label>العقد<select name="k">' + active.map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.id) + ' · ' + esc(c.partner) + '</option>'; }).join('') + '</select></label>' +
      '<label>التاريخ<input type="date" name="d" required value="' + todayIso() + '"></label>' +
      '<label>ربح محقق (' + rU() + ')<input name="pf" inputmode="decimal" value="0" style="width:140px"></label>' +
      '<label>خسارة محققة (' + rU() + ')<input name="ls" inputmode="decimal" value="0" style="width:140px"></label>' +
      '<label><span><input type="checkbox" name="rz"> هذه الأرقام محققة فعلاً</span></label><button class="p">ترحيل التسوية</button></form>' +
      '<p class="note">لا يُرحَّل إلا المحقق. الخسارة الكاملة للمحل تبقى في حساباته، ويُرحَّل نصيب الشريك فقط.</p></div>' +
      '<div class="card"><h2>صرف ربح مستحق للشريك</h2><form class="g" onsubmit="return payF(this)">' +
      '<label>العقد<select name="k">' + active.map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.id) + ' · ' + esc(c.partner) + '</option>'; }).join('') + '</select></label>' +
      '<label>التاريخ<input type="date" name="d" required value="' + todayIso() + '"></label>' +
      '<label>العملة<select name="c"><option>YER</option><option>SAR</option><option>USD</option><option>OMR</option><option>AED</option></select></label>' +
      '<label>المبلغ<input name="a" inputmode="decimal" required style="width:140px"></label><button class="p">صرف</button></form></div>' : '');
}
function addContract(f) {
  return run(function () {
    var c = ERP.createContract({ id: f.id.value.trim(), partner: f.pa.value.trim(), currency: f.c.value, capital: f.cap.value, profitPct: f.pp.value });
    c.lossPolicy = f.lp.value || null;
    c.partnerLossPct = f.pl.value ? f.pl.value : null;
    if (ST.contracts.some(function (x) { return x.id === c.id; })) throw new Error('رقم العقد مستخدم');
    ST.contracts.push(c);
    return c.id;
  }, 'تم إنشاء مسودة العقد', 'partner_create', 'إنشاء عقد شراكة') || false;
}
function activateC(i) {
  if (!confirm('تأكيد المالك: تفعيل هذا العقد؟ بعد التفعيل لا يُعدَّل إلا بتعديل موثق.')) return;
  run(function () {
    var c = ST.contracts[i];
    ST.contracts[i] = ERP.activateContract(Object.assign({}, c), { isOwner: me().role === 'owner', approvedBy: me().name });
    return c.id;
  }, 'تم تفعيل العقد', 'partner_activate', 'تفعيل عقد شراكة');
}
function contribF(f) {
  return run(function () {
    var c = ST.contracts.filter(function (x) { return x.id === f.k.value; })[0];
    return ERP.contribute(ctx(), c, { id: nextId('CAP', 'capital'), date: f.d.value, amount: f.a.value, currency: f.c.value, by: me().name }).id;
  }, 'تم تسجيل المساهمة', 'partner_money', 'مساهمة شريك') || false;
}
function settleC(f) {
  var msg = '';
  var ok = run(function () {
    var c = ST.contracts.filter(function (x) { return x.id === f.k.value; })[0];
    var res = ERP.settleContract(c, { realized: f.rz.checked, profitBase: ERP.toMinor(f.pf.value || '0', 'YER'), lossBase: ERP.toMinor(f.ls.value || '0', 'YER') });
    ERP.postSettlement(ctx(), c, res, { id: nextId('PST', 'partner_settlement'), date: f.d.value, by: me().name });
    msg = 'تم ترحيل تسوية الشريك: نصيب الربح ' + fmt(res.partnerProfitBase, 'YER') + ' يمني، خسارة الشريك ' + fmt(res.partnerLossBase, 'YER') + ' يمني';
    return c.id;
  }, '', 'partner_money', 'تسوية شريك');
  if (ok) toast(msg);
  return false;
}
function payF(f) {
  return run(function () {
    var c = ST.contracts.filter(function (x) { return x.id === f.k.value; })[0];
    return ERP.payPartner(ctx(), c, { id: nextId('PAY', 'partner_payout'), date: f.d.value, amount: f.a.value, currency: f.c.value, by: me().name }).id;
  }, 'تم صرف الربح للشريك', 'partner_money', 'صرف ربح شريك') || false;
}

/* ---------- التقارير ---------- */
var REPORTS = [
  ['pur', '1. المشتريات (يومي/شهري)'], ['sal', '2. المبيعات (يومي/شهري)'], ['pl', '3. الأرباح والخسائر'],
  ['cogs', '4. تكلفة البضاعة المباعة'], ['stock', '5. المخزون'], ['ar', '6. العملاء المدينون'],
  ['ap', '7. الموردون الدائنون'], ['aging', '8. أعمار الديون'], ['partners', '9. الشراكات'],
  ['capital', '10. رأس المال'], ['curbal', '11. العملات والأرصدة'], ['cashmove', '12. حركة الصندوق'],
  ['cashflow', '13. التدفقات النقدية'], ['journal', '14. القيود المحاسبية'], ['corr', '15. العمليات الملغاة والمصححة'], ['saletype', '16. المبيعات النقدية والآجلة والمتبقي']
];
function inR(d) { return (!REP.from || d >= REP.from) && (!REP.to || d <= REP.to); }
function asOf() { return REP.to || todayIso(); }
function groupKey(d) { return REP.group === 'month' ? d.slice(0, 7) : d; }
function accNet(acc, from, to) {
  var v = 0;
  ST.book.entries.forEach(function (en) {
    if (from !== undefined && (en.date < from || en.date > to)) return;
    en.lines.forEach(function (l) { if (l.account === acc) v += l.side === 'cr' ? l.baseMinor : -l.baseMinor; });
  });
  return v;
}
function tbl(head, rows, empty) {
  return '<table><tr>' + head.map(function (h) { return '<th>' + h + '</th>'; }).join('') + '</tr>' +
    (rows.length ? rows.join('') : '<tr><td colspan="' + head.length + '" class="note">' + (empty || 'لا بيانات') + '</td></tr>') + '</table>';
}
function rowOf(cells) { return '<tr>' + cells.map(function (c) { return '<td class="n">' + c + '</td>'; }).join('') + '</tr>'; }
function periodReport(type) {
  var docs = setOf(type).filter(function (d) { return inR(d.date); });
  var g = {};
  docs.forEach(function (d) {
    var k = groupKey(d.date);
    g[k] = g[k] || { n: 0, tot: 0, paid: 0, rest: 0, cogs: 0 };
    g[k].n++; g[k].tot += d.totalBase; g[k].paid += d.paidBase; g[k].rest += d.restBase; g[k].cogs += d.cogsBase || 0;
  });
  var head = type === 'sale' ? ['الفترة', 'عدد الفواتير', 'الإجمالي ' + rU() + '', 'مدفوع ' + rU() + '', 'متبقٍ ' + rU() + '', 'التكلفة', 'الربح الإجمالي']
    : ['الفترة', 'عدد الفواتير', 'الإجمالي ' + rU() + '', 'مدفوع ' + rU() + '', 'متبقٍ ' + rU() + ''];
  var rows = Object.keys(g).sort().map(function (k) {
    var x = g[k];
    var cells = [k, x.n, fmtR(x.tot), fmtR(x.paid), fmtR(x.rest)];
    if (type === 'sale') cells.push(fmtR(x.cogs), fmtR(x.tot - x.cogs));
    return rowOf(cells);
  });
  return '<p class="note">التجميع: ' + (REP.group === 'month' ? 'شهري' : 'يومي') + '. الأرقام بالريال ال' + rU() + '.</p>' + tbl(head, rows);
}
/* المبيعات النقدية والآجلة والمتبقي: حسب الفترة، مع توزيع الفواتير الآجلة على حالات السداد */
function saleTypeReport() {
  var INV = ERP.invoiceStatuses(ST.book, ST.ledger);
  var g = {}, tot = { cashN: 0, cash: 0, credN: 0, cred: 0, adv: 0, rem: 0 };
  var st = { paid: [0, 0], partial: [0, 0], unpaid: [0, 0] };
  setOf('sale').filter(function (d) { return inR(d.date); }).forEach(function (d) {
    var s = INV[d.id], k = groupKey(d.date);
    g[k] = g[k] || { cashN: 0, cash: 0, credN: 0, cred: 0, adv: 0, rem: 0 };
    var x = g[k];
    if (s.saleType === 'cash') {
      x.cashN++; x.cash += d.totalBase; tot.cashN++; tot.cash += d.totalBase;
    } else {
      x.credN++; x.cred += d.totalBase; x.adv += d.paidBase; x.rem += s.remainingBase;
      tot.credN++; tot.cred += d.totalBase; tot.adv += d.paidBase; tot.rem += s.remainingBase;
      st[s.status][0]++; st[s.status][1] += s.remainingBase;
    }
  });
  var head = ['الفترة', 'نقدية (عدد)', 'نقدية ' + rU() + '', 'آجلة (عدد)', 'آجلة ' + rU() + '', 'الدفعات المقدمة ' + rU() + '', 'المتبقي الحالي ' + rU() + ''];
  var rows = Object.keys(g).sort().map(function (k) {
    var x = g[k];
    return rowOf([k, x.cashN, fmtR(x.cash), x.credN, fmtR(x.cred), fmtR(x.adv), fmtR(x.rem)]);
  });
  if (rows.length) rows.push(rowOf(['<b>الإجمالي</b>', '<b>' + tot.cashN + '</b>', '<b>' + fmtR(tot.cash) + '</b>',
    '<b>' + tot.credN + '</b>', '<b>' + fmtR(tot.cred) + '</b>', '<b>' + fmtR(tot.adv) + '</b>', '<b>' + fmtR(tot.rem) + '</b>']));
  var stRows = [['paid', 'مدفوعة'], ['partial', 'مدفوعة جزئياً'], ['unpaid', 'غير مدفوعة']].map(function (p) {
    return rowOf([p[1], st[p[0]][0], fmtR(st[p[0]][1])]);
  });
  return '<p class="note">التجميع: ' + (REP.group === 'month' ? 'شهري' : 'يومي') + '. الأرقام بالريال ال' + rU() + '. الفواتير حسب تاريخها في الفترة، والمتبقي حتى اليوم.</p>' +
    tbl(head, rows, 'لا فواتير بيع في الفترة') +
    '<h3>حالة الفواتير الآجلة في الفترة</h3>' + tbl(['الحالة', 'عدد الفواتير', 'المتبقي ' + rU() + ''], stRows);
}
function plReport() {
  var from = REP.from || '0000', to = REP.to || '9999';
  var netSales = accNet('revenue', from, to) + accNet('sales_returns', from, to);
  var cogs = -accNet('cogs', from, to);
  var gross = netSales - cogs;
  var fx = accNet('fx.gain', from, to) + accNet('fx.loss', from, to) + accNet('cash_over', from, to) + accNet('cash_short', from, to);
  var adj = accNet('debt_adj_income', from, to) + accNet('debt_adj_expense', from, to);
  var alloc = -accNet('profit_allocation', from, to);
  var opex = 0;
  ST.book.entries.forEach(function (en) {
    if (en.date < from || en.date > to) return;
    en.lines.forEach(function (l) { if (l.account.indexOf('expense:') === 0) opex += l.side === 'dr' ? l.baseMinor : -l.baseMinor; });
  });
  var rows = [
    rowOf(['إيرادات المبيعات (صافية من المردودات)', fmtR(netSales)]),
    rowOf(['تكلفة البضاعة المباعة (صافية من المرتجعات)', fmtR(cogs)]),
    rowOf(['<b>مجمل الربح</b>', '<b>' + fmtR(gross) + '</b>']),
    rowOf(['أرباح وخسائر فروق الصرف والتحويل وفروق الجرد', fmtR(fx)]),
    rowOf(['تسويات الذمم (خصومات وشطب وزيادات بلا نقد)', fmtR(adj)]),
    rowOf(['مصاريف تشغيلية', fmtR(-opex)]),
    rowOf(['<b>صافي الربح</b>', '<b>' + fmtR(gross + fx + adj - opex) + '</b>']),
    rowOf(['منه: نصيب الشركاء المُرحَّل (تخصيص)', fmtR(alloc)])
  ];
  return '<p class="note">صافي الربح = مجمل الربح + فروق الصرف + تسويات الذمم − المصاريف التشغيلية. الفروق والتسويات والمصاريف محسوبة من القيود نفسها.</p>' + tbl(['البند', '' + rU() + ''], rows);
}
function cogsReport() {
  var agg = {};
  setOf('sale').forEach(function (d) {
    if (!inR(d.date)) return;
    d.lines.forEach(function (l) {
      agg[l.item] = agg[l.item] || { q: 0, c: 0 };
      agg[l.item].q += l.qty; agg[l.item].c += l.costBase;
    });
  });
  setOf('sale_return').forEach(function (d) {
    if (!inR(d.date)) return;
    d.lines.forEach(function (l) {
      agg[l.item] = agg[l.item] || { q: 0, c: 0 };
      agg[l.item].q -= l.qty; agg[l.item].c -= l.costBase;
    });
  });
  var rows = Object.keys(agg).map(function (k) {
    return rowOf([esc(ST.items[k] ? ST.items[k].name : k), agg[k].q, fmtR(agg[k].c)]);
  });
  return tbl(['الصنف', 'الكمية المباعة (صافية)', 'التكلفة ' + rU() + ''], rows);
}
function stockReport() {
  var rows = Object.keys(ST.items).map(function (k) {
    var s = ST.stock[k] || { qty: 0, value: 0 };
    return rowOf([esc(ST.items[k].name), s.qty, fmtR(s.value), fmtR(s.qty ? Math.round(s.value / s.qty) : 0)]);
  });
  return '<p class="note">الرصيد الحالي. القيمة بالتكلفة التاريخية بالمتوسط المرجح.</p>' + tbl(['الصنف', 'الكمية', 'القيمة ' + rU() + '', 'متوسط التكلفة'], rows);
}
function balancesReport(kind) {
  var keys = {};
  ST.ledger.moves.forEach(function (m) { if (m.key.indexOf(kind + ':') === 0) keys[m.key] = m; });
  var rows = [];
  Object.keys(keys).forEach(function (k) {
    ['YER', 'SAR', 'USD', 'OMR', 'AED'].forEach(function (c) {
      if (REP.cur && REP.cur !== c) return;
      var b = ERP.balance(ST.ledger, k, c);
      if (b) rows.push(rowOf([esc(k.slice(kind.length + 1)), c, fmt(b, c)]));
    });
  });
  return tbl(['الطرف', 'العملة', 'الرصيد المستحق'], rows, 'لا أرصدة مستحقة');
}
function agingReport(kind) {
  var asof = asOf(), keys = {};
  ST.ledger.moves.forEach(function (m) { if (m.key.indexOf(kind + ':') === 0) (keys[m.key] = keys[m.key] || []).push(m); });
  var rows = [];
  Object.keys(keys).forEach(function (k) {
    ['YER', 'SAR', 'USD', 'OMR', 'AED'].forEach(function (c) {
      var moves = keys[k].filter(function (m) { return m.currency === c && m.date <= asof; });
      if (REP.cur && REP.cur !== c) return;
      var open = [];
      moves.forEach(function (m) {
        if (m.amount > 0) open.push({ d: m.date, a: m.amount });
        else {
          var rem = -m.amount;
          for (var i = 0; i < open.length && rem > 0; i++) {
            var t = Math.min(open[i].a, rem); open[i].a -= t; rem -= t;
          }
          open = open.filter(function (o) { return o.a > 0; });
        }
      });
      var b = [0, 0, 0, 0];
      open.forEach(function (o) {
        var days = Math.floor((new Date(asof) - new Date(o.d)) / 864e5);
        b[days <= 30 ? 0 : days <= 60 ? 1 : days <= 90 ? 2 : 3] += o.a;
      });
      var tot = b[0] + b[1] + b[2] + b[3];
      if (tot) rows.push(rowOf([esc(k.slice(kind.length + 1)), c, fmt(b[0], c), fmt(b[1], c), fmt(b[2], c), fmt(b[3], c), fmt(tot, c)]));
    });
  });
  return '<p class="note">الأعمار حتى ' + asof + ' (التسديدات تُطابَق بالأقدم أولاً).</p>' +
    tbl(['الطرف', 'العملة', '0-30 يوماً', '31-60', '61-90', 'أكثر من 90', 'الإجمالي'], rows, 'لا ديون مفتوحة');
}
function partnersReport() {
  var rows = ST.contracts.map(function (c) {
    var b = contractBase(c.id);
    var payable = -ERP.accountBal(ST.book, 'partner_payable:' + c.id);
    return rowOf([esc(c.id), esc(c.partner), c.status === 'active' ? 'نشط' : c.status === 'draft' ? 'مسودة' : c.status,
      esc(c.startDate || '—'), esc(c.endDate || '—'), fmtR(b.capital), fmtR(b.profit), fmtR(b.loss), fmtR(b.paid), fmtR(payable)]);
  });
  return tbl(['العقد', 'الشريك', 'الحالة', 'البداية', 'النهاية', 'المساهمات', 'ربح مُرحَّل', 'خسارة مُرحَّلة', 'مدفوع', 'مستحق'], rows, 'لا عقود');
}
function capitalReport() {
  var acc = ['cash.YER'];
  var rows = ST.contracts.map(function (c) {
    var b = contractBase(c.id);
    return rowOf([esc(c.id), esc(c.partner), fmtR(b.capital), fmtR(b.loss), fmtR(b.capital - b.loss)]);
  });
  var cap = ST.contracts.reduce(function (s, c) { return s + contractBase(c.id).capital; }, 0);
  return '<p class="note">رأس المال المستثمر من الشركاء (بعد الخسائر المُرحَّلة عليهم). الحسابات الفعلية في ميزان المراجعة.</p>' +
    tbl(['العقد', 'الشريك', 'المساهمة', 'الخسارة المُرحَّلة', 'الصافي'], rows, 'لا رأس مال') +
    '<p><b>إجمالي المساهمات: ' + fmtR(cap) + ' ' + rU() + '</b></p>';
}
function curRateLast(c) {
  var r = ST.rates.filter(function (x) { return x.currency === c; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; })[0];
  return r ? r.rate + ' (' + r.date + ')' : '—';
}
function curbalReport() {
  var rows = ['YER', 'SAR', 'USD', 'OMR', 'AED'].filter(function (c) { return !REP.cur || REP.cur === c; }).map(function (c) {
    var orig = 0;
    ST.book.entries.forEach(function (en) { en.lines.forEach(function (l) { if (l.account === 'cash.' + c) orig += l.side === 'dr' ? l.amountMinor : -l.amountMinor; }); });
    return rowOf([c, fmt(orig, c), fmt(ERP.accountBal(ST.book, 'cash.' + c), 'YER'), esc(curRateLast(c))]);
  });
  return tbl(['العملة', 'رصيد الصندوق بالعملة', 'المعادل يمني', 'آخر سعر مسجل'], rows);
}
function cashmoveReport() {
  var rows = [];
  ST.book.entries.forEach(function (en) {
    if (!inR(en.date)) return;
    en.lines.forEach(function (l) {
      if (l.account.indexOf('cash.') !== 0 || (REP.cur && REP.cur !== l.currency)) return;
      rows.push(rowOf([esc(en.date), esc(en.ref), l.side === 'dr' ? 'وارد' : 'صادر', l.currency + ' ' + fmt(l.amountMinor, l.currency), fmtR(l.baseMinor)]));
    });
  });
  return tbl(['التاريخ', 'المرجع', 'الاتجاه', 'المبلغ بالعملة', 'المعادل ' + rU() + ''], rows, 'لا حركات صندوق في الفترة');
}
function cashflowReport() {
  var names = { SAL: 'مبيعات نقدية', SRET: 'استرداد مرتجع مبيعات', SET: 'تحصيل ودفع ديون', PUR: 'مشتريات نقدية', PRET: 'استرداد من مورد',
    EXC: 'صرف عملات', CAP: 'مساهمات شركاء', PAY: 'صرف أرباح شركاء', EXP: 'مصاريف', INJ: 'إيداع رأس مال المالك', CNT: 'فروق جرد الصندوق' };
  var agg = {};
  ST.book.entries.forEach(function (en) {
    if (!inR(en.date)) return;
    var t = en.ref.split(':')[0];
    en.lines.forEach(function (l) {
      if (l.account.indexOf('cash.') !== 0) return;
      var k = (names[t] || t) + '|' + l.currency;
      agg[k] = agg[k] || { t: names[t] || t, c: l.currency, i: 0, o: 0 };
      if (l.side === 'dr') agg[k].i += l.amountMinor; else agg[k].o += l.amountMinor;
    });
  });
  var rows = Object.keys(agg).filter(function (k) { return !REP.cur || agg[k].c === REP.cur; }).map(function (k) {
    var x = agg[k];
    return rowOf([esc(x.t), x.c, fmt(x.i, x.c), fmt(x.o, x.c), fmt(x.i - x.o, x.c)]);
  });
  return tbl(['البند', 'العملة', 'داخل', 'خارج', 'الصافي'], rows, 'لا حركات نقدية في الفترة');
}
function journalReport() {
  var rows = ST.book.entries.slice().reverse().filter(function (e) { return inR(e.date); }).map(function (e) {
    return '<tr><td class="n">' + esc(e.id) + '</td><td class="n">' + esc(e.date) + '</td><td class="n">' + esc(e.ref) + '</td><td>' +
      e.lines.map(function (l) {
        return (l.side === 'dr' ? 'مدين ' : 'دائن ') + esc(accLabel(l.account)) + ' — ' + fmtR(l.baseMinor) + ' ' + rU() + '' +
          (l.currency !== 'YER' ? ' (' + l.currency + ' ' + fmt(l.amountMinor, l.currency) + ' بسعر ' + esc(l.rate) + ')' : '');
      }).join('<br>') + '</td></tr>';
  });
  return '<table><tr><th class="n">رقم</th><th class="n">التاريخ</th><th class="n">المرجع</th><th>الأسطر</th></tr>' + (rows.join('') || '<tr><td colspan="4" class="note">لا قيود في الفترة</td></tr>') + '</table>';
}
function correctionsReport() {
  var rows = ST.book.docs.filter(function (d) { return /return$/.test(d.type) && inR(d.date); }).reverse().map(function (d) {
    return rowOf([esc(d.id), esc(d.type === 'sale_return' ? 'مرتجع مبيعات' : 'مرتجع مشتريات'), esc(d.origin), esc(d.date), d.currency + ' ' + fmt(d.valueMinor, d.currency), fmt(d.refundMinor, d.currency)]);
  });
  var ex = ST.book.docs.filter(function (d) { return d.type === 'exchange' && inR(d.date); }).reverse().map(function (d) {
    return rowOf([esc(d.id), 'صرف عملة', '—', esc(d.date), d.sell.cur + ' ' + fmt(d.sell.minor, d.sell.cur), d.buy.cur + ' ' + fmt(d.buy.minor, d.buy.cur)]);
  });
  var rev = ST.book.entries.filter(function (e) { return e.reversalOf && inR(e.date); }).map(function (e) {
    return rowOf([esc(e.id), 'عكس قيد', esc(e.reversalOf), esc(e.date), '—', esc(e.memo)]);
  });
  return '<p class="note">المرتجعات تصحح الفواتير بدل حذفها. الأصل يبقى كما هو. عكس القيود اليدوي غير معروض في الواجهة.</p>' +
    tbl(['الرقم', 'النوع', 'الأصل', 'التاريخ', 'القيمة', 'تفاصيل'], rows.concat(ex, rev), 'لا عمليات تصحيح');
}
/* ---------- عرض التقارير: الدفاتر يمنية، والعرض بالسعودي تقريبي بأحدث سعر صرف ---------- */
function fmtR(baseMinor) {
  if (REP.view !== 'SAR') return fmt(baseMinor, 'YER');
  var rate = latestRate('SAR', todayIso());
  if (!rate) return '—';
  return (Number(ERP.fromMinor(baseMinor, 'YER')) / rate).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function rU() { return REP.view === 'SAR' ? 'سعودي (تقريبي)' : 'يمني'; }
function repViewSel() {
  return '<label>عرض الأرقام<select onchange="REP.view=this.value;render()">' +
    '<option value="YER"' + (REP.view !== 'SAR' ? ' selected' : '') + '>بالريال اليمني (الدفاتر)</option>' +
    '<option value="SAR"' + (REP.view === 'SAR' ? ' selected' : '') + '>بالريال السعودي (تقريبي)</option></select></label>' +
    '<p class="note">الدفاتر تبقى بالريال اليمني. العرض بالسعودي تقريبي بأحدث سعر صرف مسجل لا يتجاوز اليوم، ولا يغيّر أي قيد.</p>';
}
function vReports() {
  if (!can('reports')) return denied('reports');
  var kinds = REPORTS.map(function (r) { return '<option value="' + r[0] + '"' + (REP.kind === r[0] ? ' selected' : '') + '>' + r[1] + '</option>'; }).join('');
  var curOpts = '<option value="">كل العملات</option>' + ['YER', 'SAR', 'USD', 'OMR', 'AED'].map(function (c) { return '<option' + (REP.cur === c ? ' selected' : '') + '>' + c + '</option>'; }).join('');
  var body = '';
  switch (REP.kind) {
    case 'pur': body = periodReport('purchase'); break;
    case 'sal': body = periodReport('sale'); break;
    case 'saletype': body = saleTypeReport(); break;
    case 'pl': body = plReport(); break;
    case 'cogs': body = cogsReport(); break;
    case 'stock': body = stockReport(); break;
    case 'ar': body = balancesReport('AR'); break;
    case 'ap': body = balancesReport('AP'); break;
    case 'aging': body = agingReport('AR') + '<h3>أعمار الموردين</h3>' + agingReport('AP'); break;
    case 'partners': body = partnersReport(); break;
    case 'capital': body = capitalReport(); break;
    case 'curbal': body = curbalReport(); break;
    case 'cashmove': body = cashmoveReport(); break;
    case 'cashflow': body = cashflowReport(); break;
    case 'journal': body = journalReport(); break;
    case 'corr': body = correctionsReport(); break;
  }
  var tb = ERP.trialBalance(ST.book);
  var trial = Object.keys(tb.accounts).sort().map(function (a) {
    var v = tb.accounts[a];
    return rowOf([esc(accLabel(a)), esc(a), fmtR(Math.abs(v)), v >= 0 ? 'مدين' : 'دائن']);
  });
  return '<div class="card"><h2>التقارير</h2>' + repViewSel() + '<div class="g">' +
    '<label>التقرير<select onchange="REP.kind=this.value;render()">' + kinds + '</select></label>' +
    '<label>من<input type="date" value="' + REP.from + '" onchange="REP.from=this.value;render()"></label>' +
    '<label>إلى<input type="date" value="' + REP.to + '" onchange="REP.to=this.value;render()"></label>' +
    '<label>العملة<select onchange="REP.cur=this.value;render()">' + curOpts + '</select></label>' +
    '<label>التجميع<select onchange="REP.group=this.value;render()"><option value="day"' + (REP.group === 'day' ? ' selected' : '') + '>يومي</option><option value="month"' + (REP.group === 'month' ? ' selected' : '') + '>شهري</option></select></label>' +
    '</div><div style="margin-top:12px">' + body + '</div></div>' +
    '<div class="card"><h2>ميزان المراجعة</h2>' +
    '<p>' + (tb.balanced ? '<span class="ok">متوازن: مجموع المدين = مجموع الدائن = ' + fmtR(tb.dr) + ' ' + rU() + '</span>' : '<span class="bad">غير متوازن</span>') + '</p>' +
    tbl(['الحساب', 'الرمز', 'الرصيد', 'الطبيعة'], trial, 'لا قيود') + '</div>';
}

/* ---------- الصلاحيات والتدقيق ---------- */
function vUsers() {
  var u = me();
  var userRows = ST.users.map(function (x) {
    var roleSel = (u.role === 'owner' && x.role !== 'owner')
      ? '<select onchange="setRole(\'' + x.id + '\',this.value)"><option value="manager"' + (x.role === 'manager' ? ' selected' : '') + '>مدير</option><option value="accountant"' + (x.role === 'accountant' ? ' selected' : '') + '>محاسب</option></select>'
      : esc({ owner: 'مالك', manager: 'مدير', accountant: 'محاسب' }[x.role]);
    return rowOf([esc(x.name), roleSel]);
  }).join('');
  var matrix = '';
  if (u.role === 'owner') {
    var head = '<tr><th>الصلاحية</th><th>مدير</th><th>محاسب</th></tr>';
    matrix = '<table>' + head + PERMS.filter(function (p) { return LOCKED.indexOf(p[0]) < 0; }).map(function (p) {
      return '<tr><td>' + esc(p[1]) + '</td>' + ['manager', 'accountant'].map(function (r) {
        return '<td><input type="checkbox"' + (ST.roles[r].indexOf(p[0]) >= 0 ? ' checked' : '') + ' onchange="togglePerm(\'' + r + '\',\'' + p[0] + '\',this.checked)"></td>';
      }).join('') + '</tr>';
    }).join('') + '</table><p class="note">المالك وحده يحدد صلاحيات المدير والمحاسب. تفعيل العقود وإدارة الصلاحيات تبقى للمالك دائماً.</p>';
  } else {
    matrix = '<p class="note">عرض الصلاحيات للمالك وحده.</p>';
  }
  var addU = u.role === 'owner' ? '<form class="g" onsubmit="return addUser(this)"><label>الاسم<input name="n" required></label>' +
    '<label>الدور<select name="r"><option value="manager">مدير</option><option value="accountant">محاسب</option></select></label><button class="p">إضافة مستخدم</button></form>' +
    '<p class="note">لا يمكن إنشاء مالك ثانٍ من هنا. في النظام الحقيقي تُنشأ حسابات المستخدمين بصورة مستقلة عن الشركاء.</p>' : '';
  var meSel = '<select onchange="ST.me=this.value;save();render()">' + ST.users.map(function (x) {
    return '<option value="' + esc(x.id) + '"' + (x.id === ST.me ? ' selected' : '') + '>' + esc(x.name) + '</option>';
  }).join('') + '</select>';
  var auditRows = (can('audit') ? ST.audit.slice().reverse().slice(0, 200).map(function (a) {
    return '<tr><td class="n">' + esc(a.id) + '</td><td class="n">' + esc(a.at.replace('T', ' ').slice(0, 19)) + '</td><td>' + esc(a.user) + '</td><td>' + esc(a.action) +
      '</td><td class="n">' + esc(a.ref) + '</td><td>' + esc(a.status) + '</td><td>' + esc(a.detail || '—') + '</td></tr>';
  }).join('') : '');
  return '<div class="card"><h2>المستخدم الحالي</h2><div class="g"><label>محاكاة الدخول (في النسخة الحقيقية يكون بكلمة المرور)' + meSel + '</label></div>' +
    '<p class="note">الدور الحالي: ' + esc({ owner: 'مالك', manager: 'مدير', accountant: 'محاسب' }[u.role]) + '</p></div>' +
    '<div class="card"><h2>المستخدمون</h2><table><tr><th>الاسم</th><th>الدور</th></tr>' + userRows + '</table>' + addU + '</div>' +
    '<div class="card"><h2>صلاحيات الأدوار</h2>' + matrix + '</div>' +
    (can('audit') ? '<div class="card"><h2>سجل التدقيق</h2><p class="note">كل عملية معتمدة أو مرفوضة تُسجَّل هنا ولا تُحذف. آخر 200 سطر.</p>' +
      '<table><tr><th class="n">رقم</th><th class="n">الوقت</th><th>المستخدم</th><th>العملية</th><th class="n">المرجع</th><th>الحالة</th><th>التفاصيل</th></tr>' + auditRows + '</table></div>' : '');
}
function setRole(id, role) {
  var x = ST.users.filter(function (u) { return u.id === id; })[0];
  if (!x || x.role === 'owner') { toast('لا يُغيَّر دور المالك', true); return; }
  var before = x.role;
  run(function () {
    x.role = role;
    return x.name + ': ' + before + ' ← ' + role;
  }, 'تم تغيير الدور', 'roles', 'تغيير دور مستخدم');
  if (me().id === id) render();
}
function togglePerm(role, p, on) {
  var list = ST.roles[role];
  var before = list.slice();
  run(function () {
    if (LOCKED.indexOf(p) >= 0) throw new Error('هذه الصلاحية للمالك وحده');
    ST.roles[role] = on ? list.concat([p]).filter(function (v, i, a) { return a.indexOf(v) === i; }) : list.filter(function (v) { return v !== p; });
    return role + ': ' + p + ' ' + (on ? 'مفعّلة' : 'موقوفة') + ' (قبل: ' + before.join(',') + ')';
  }, 'تم تحديث الصلاحيات', 'roles', 'تعديل صلاحيات');
}
function addUser(f) {
  return run(function () {
    var id = 'u' + (ST.users.length + 1);
    ST.users.push({ id: id, name: f.n.value.trim(), role: f.r.value });
    return f.n.value.trim() + ' (' + f.r.value + ')';
  }, 'تمت إضافة المستخدم', 'roles', 'إضافة مستخدم') || false;
}

/* ---------- الإعداد ---------- */
/* ---------- العملة الافتراضية للمستندات ----------
   تُختار مسبقاً في فواتير البيع والشراء والمصاريف وإيداع رأس المال. العملة الأساسية للدفاتر تبقى الريال اليمني. */
var CUR_LIST = ['YER', 'SAR', 'USD', 'OMR', 'AED'];
function defaultCur() {
  var c = shopInfo().defaultCur;
  return Object.prototype.hasOwnProperty.call(ERP.CURRENCIES, c) ? c : 'SAR';
}
function curOptions(sel) {
  sel = sel || defaultCur();
  return CUR_LIST.map(function (c) { return '<option' + (c === sel ? ' selected' : '') + '>' + c + '</option>'; }).join('');
}
function defaultCurCard() {
  var cur = defaultCur();
  if (me().role !== 'owner') {
    return '<div class="card"><h2>العملة الرسمية للتطبيق</h2><p class="note">العملة الرسمية الحالية: <b>' + esc(cur) + '</b>. يغيّرها المالك فقط.</p></div>';
  }
  return '<div class="card"><h2>العملة الرسمية للتطبيق</h2>' +
    '<p class="note">هي العملة التي تُدخل بها المستندات وتُطبع بها: الشراء والمصاريف وإيداع رأس المال والتقارير. البيع دائماً بالريال اليمني، ويظهر معادله بالرسمية في السجل ونسخة الإدارة. الدفاتر الداخلية تبقى بالريال اليمني.</p>' +
    '<form class="g" onsubmit="return saveDefaultCur(this)"><label>العملة الافتراضية<select name="c">' + curOptions(cur) + '</select></label>' +
    '<button class="p">حفظ العملة الافتراضية</button></form></div>';
}
function saveDefaultCur(f) {
  if (me().role !== 'owner') { toast('يغيّر المالك فقط العملة الافتراضية', true); return false; }
  var c = f.c.value;
  if (!Object.prototype.hasOwnProperty.call(ERP.CURRENCIES, c)) { toast('عملة غير معتمدة', true); return false; }
  var old = defaultCur();
  ST.shop = Object.assign({}, shopInfo(), { defaultCur: c });
  REP.cur = c; DEBT.cur = c;
  audit('تغيير العملة الافتراضية', '', 'تم', { detail: old + ' إلى ' + c });
  save(); render(); toast('تم حفظ العملة الرسمية: ' + c);
  return false;
}
function vSettings() {
  return defaultCurCard() + unitsCard() + vShopCard() + '<div class="card"><h2>بيانات الاختبار</h2>' +
    '<p class="note">كل شيء هنا محفوظ في هذا المتصفح فقط. لا علاقة له بالنظام الحي.</p>' +
    '<div class="g"><button onclick="seedData()">تحميل بيانات تجريبية وهمية</button>' +
    '<button class="x" onclick="resetData()">مسح كل بيانات الاختبار</button></div>' +
    '<p class="note">البيانات التجريبية تستخدم أسعاراً وهمية مصدرها TEST-SEED، ويجب مسحها قبل أي اختبار حقيقي. النسخ الاحتياطي والاستعادة في تبويب «النسخ الاحتياطي».</p></div>';
}
function seedData() {
  if (!confirm('ستُستبدل بيانات الاختبار الحالية ببيانات تجريبية وهمية. متابعة؟')) return;
  var old = ST;
  try {
    ST = fresh();
    ST.items = { A: { code: 'A', name: 'زيت', barcode: '6281000000011' }, B: { code: 'B', name: 'سكر', barcode: '6281000000028' } };
    ST.rates.push({ currency: 'SAR', date: '2026-12-01', rate: '400', source: 'TEST-SEED' });
    ERP.injectCapital(ctx(), { id: 'INJ-0001', date: '2026-12-01', amount: '100000', currency: 'SAR', by: 'TEST-SEED' });
    ERP.purchase(ctx(), { id: 'PUR-0001', date: '2026-12-01', party: 'مورد تجريبي', currency: 'SAR',
      lines: [{ item: 'A', qty: 2, unitPrice: '10.00' }, { item: 'B', qty: 1, unitPrice: '5.00' }], discount: '1.00', extra: '0.50', paid: '10.00' });
    ST.rates.push({ currency: 'SAR', date: '2026-12-05', rate: '410', source: 'TEST-SEED' });
    ERP.sale(ctx(), { id: 'SAL-0001', date: '2026-12-05', party: 'زبون تجريبي', currency: 'YER', saleType: 'credit', lines: [{ item: 'A', qty: 1, unitPrice: '12300' }], paid: '0' });   // البيع بالمحلي: 30 ريال × 410
    audit('تحميل بيانات تجريبية', '', 'معتمدة');
    save();
  } catch (e) {
    ST = old; toast('تعذّر تحميل البيانات التجريبية: ' + e.message, true); render(); return;
  }
  TAB = 'reports'; render(); toast('تم تحميل البيانات التجريبية');
}
function resetData() {
  if (!confirm('سيُمسح كل ما في بيانات الاختبار على هذا المتصفح. متابعة؟')) return;
  ST = fresh(); save(); render(); toast('تم مسح بيانات الاختبار');
}
/* ---------- النسخ الاحتياطي والاستعادة ---------- */
/* النسخة ملف JSON: غلاف فيه التنسيق وإصدار التنسيق وإصدار التطبيق وتاريخ الإنشاء وفهرس الأعداد وبصمة SHA-256 للمحتوى،
   ثم البيانات كاملة (القيود والمستندات والذمم والمخزون والعقود والمستخدمون والصلاحيات والتدقيق والإعدادات).
   الاستعادة لا تبدأ إلا بعد: قراءة الملف، فحص بصمته وبنيته وقيوده المحاسبية، ثم تأكيد صريح من المالك،
   ونسخة أمان تُنزَّل لبيانات الجهاز الحالية قبل أي كتابة. */
var BK_FORMAT = 'albait-erp-ui-backup';
var BK_VERSION = 1;          // أحدث إصدار تنسيق تكتبه هذه النسخة
var BK_APP_MAJOR = 5;        // إصدار التطبيق الذي تُقبل نسخه: albait-erp-v5
var BK_MAX_FILE = 100 * 1024 * 1024;
var BK_CONFIRM_WORD = 'استبدال';
var BK_PENDING = null;       // نسخة مفحوصة في انتظار التأكيد
var BK_LAST = null;          // نتيجة آخر عملية لعرضها في التبويب
/* BK_UPGRADES[i] يحوّل بيانات الإصدار i إلى الإصدار i+1. الإصدار 0 هو ملف الاختبار القديم بلا غلاف. */
var BK_UPGRADES = [
  function (legacy) { return normalize(legacy); }
];
var BK_CURRENCIES = Object.keys(ERP.CURRENCIES);
var BK_SHA_K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];

/* بصمة SHA-256 بالجافاسكريبت وحدها: تعمل في أي سياق (حتى file://) وبشكل متزامن. */
function sha256Hex(str) {
  var s = unescape(encodeURIComponent(str)), l = s.length, w = [], i, o;
  for (i = 0; i < l; i++) w[i >> 2] = (w[i >> 2] | 0) | (s.charCodeAt(i) << (24 - (i & 3) * 8));
  w[l >> 2] = (w[l >> 2] | 0) | (0x80 << (24 - (l & 3) * 8));
  var total = (((l + 8) >> 6) + 1) * 16;
  for (i = 0; i < total; i++) w[i] = w[i] | 0;
  w[total - 1] = (l * 8) | 0;
  var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  function rotr(x, n) { return (x >>> n) | (x << (32 - n)); }
  for (o = 0; o < total; o += 16) {
    var W = new Array(64), a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
    for (i = 0; i < 64; i++) {
      if (i < 16) W[i] = w[o + i];
      else {
        var x = W[i - 15], y = W[i - 2];
        var s0 = rotr(x, 7) ^ rotr(x, 18) ^ (x >>> 3);
        var s1 = rotr(y, 17) ^ rotr(y, 19) ^ (y >>> 10);
        W[i] = (W[i - 16] + s0 + W[i - 7] + s1) | 0;
      }
      var S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      var ch = (e & f) ^ (~e & g);
      var t1 = (h + S1 + ch + BK_SHA_K[i] + W[i]) | 0;
      var S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      var maj = (a & b) ^ (a & c) ^ (b & c);
      var t2 = (S0 + maj) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
    H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
  }
  return H.map(function (x) { return ('00000000' + (x >>> 0).toString(16)).slice(-8); }).join('');
}

function bkStringify(obj, space) {
  return JSON.stringify(obj, function (k, v) { return v instanceof Set ? { __set: Array.from(v) } : v; }, space);
}
function bkParse(text) {
  return JSON.parse(text, function (k, v) {
    return v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 1 && Array.isArray(v.__set) ? new Set(v.__set) : v;
  });
}
/* حفظ السجل دون أن يُسقط الشاشة إن تعذّر التخزين: البيانات السابقة تبقى كما هي في هذه الحالة */
function bkPersist() { try { save(); return true; } catch (e) { return false; } }
function bkErr(msg) { var e = new Error(msg); e.bk = true; return e; }
function bkIsInt(v) { return Number.isInteger(v) && v >= 0; }
function bkStamp(d) {
  var p = function (n) { return String(n).padStart(2, '0'); };
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes());
}

/* أعداد الجداول كما تظهر في الفهرس، وتُقارَن بالمحتوى عند الاستيراد */
function bkCountsOf(S) {
  var docs = S.book.docs;
  function n(t) { return docs.filter(function (d) { return d.type === t; }).length; }
  return {
    entries: S.book.entries.length, documents: docs.length, sales: n('sale'), purchases: n('purchase'),
    closures: S.book.closures.length, items: Object.keys(S.items).length, rates: S.rates.length,
    contracts: S.contracts.length, users: S.users.length, ledgerMoves: S.ledger.moves.length,
    expCats: S.expCats.length, audit: S.audit.length
  };
}

/* ملخص قابل للعرض: أرصدة الصندوق والذمم والمخزون وفترة القيود */
function bkSummary(S) {
  var cash = {}, ar = {}, ap = {}, arN = 0, apN = 0, keys = {};
  BK_CURRENCIES.forEach(function (c) { cash[c] = 0; ar[c] = 0; ap[c] = 0; });
  S.book.entries.forEach(function (e) {
    e.lines.forEach(function (l) {
      if (l.account.indexOf('cash.') === 0) cash[l.currency] += (l.side === 'dr' ? 1 : -1) * l.amountMinor;
    });
  });
  S.ledger.moves.forEach(function (m) { keys[m.key] = true; });
  Object.keys(keys).forEach(function (k) {
    BK_CURRENCIES.forEach(function (c) {
      var b = ERP.balance(S.ledger, k, c);
      if (!b) return;
      if (k.indexOf('AR:') === 0) { ar[c] += b; arN++; } else if (k.indexOf('AP:') === 0) { ap[c] += b; apN++; }
    });
  });
  var stockValue = 0, stockQty = 0;
  Object.keys(S.stock).forEach(function (k) { stockValue += S.stock[k].value; stockQty += S.stock[k].qty; });
  var dates = S.book.entries.map(function (e) { return e.date; }).sort();
  return {
    cash: cash, ar: ar, ap: ap, arParties: arN, apParties: apN,
    stockValue: stockValue, stockQty: stockQty,
    firstEntry: dates[0] || null, lastEntry: dates[dates.length - 1] || null,
    closedThrough: S.book.closedThrough, counts: bkCountsOf(S)
  };
}

/* فحص بنية البيانات وقيودها المحاسبية. يرمي خطأ عربياً عند أول مخالفة. */
function bkValidate(S) {
  if (!S || typeof S !== 'object' || Array.isArray(S) || S.test !== true) throw bkErr('البيانات ليست بيانات نظام البيت الراقي');
  if (!S.book || !Array.isArray(S.book.entries) || !Array.isArray(S.book.docs) || !Array.isArray(S.book.closures)) throw bkErr('قسم القيود غير مكتمل');
  if (!(S.book.refs instanceof Set) && !Array.isArray(S.book.refs)) throw bkErr('قائمة المراجع غير صالحة');
  var refs = {}, ids = {};
  S.book.entries.forEach(function (e) {
    if (!e || typeof e.id !== 'string' || typeof e.ref !== 'string') throw bkErr('قيد بلا رقم أو مرجع');
    if (ids[e.id]) throw bkErr('رقم القيد مكرر: ' + e.id);
    if (refs[e.ref]) throw bkErr('مرجع القيد مكرر: ' + e.ref);
    ids[e.id] = true; refs[e.ref] = true;
    if (typeof e.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(e.date)) throw bkErr('تاريخ قيد غير صالح: ' + e.id);
    if (!Array.isArray(e.lines) || e.lines.length < 2) throw bkErr('قيد بأقل من سطرين: ' + e.id);
    var dr = 0, cr = 0;
    e.lines.forEach(function (l) {
      if (!l || typeof l.account !== 'string' || (l.side !== 'dr' && l.side !== 'cr')) throw bkErr('سطر قيد غير صالح في ' + e.id);
      if (BK_CURRENCIES.indexOf(l.currency) < 0) throw bkErr('عملة غير معروفة في ' + e.id);
      if (!bkIsInt(l.amountMinor) || !bkIsInt(l.baseMinor)) throw bkErr('مبلغ غير صحيح في ' + e.id);
      if (l.side === 'dr') dr += l.baseMinor; else cr += l.baseMinor;
    });
    if (dr !== cr) throw bkErr('قيد غير متوازن في النسخة: ' + e.id);
  });
  if (!ERP.trialBalance(S.book).balanced) throw bkErr('ميزان المراجعة غير متوازن في النسخة');
  S.book.docs.forEach(function (d) {
    if (!d || typeof d.type !== 'string' || typeof d.id !== 'string') throw bkErr('مستند بلا نوع أو رقم');
  });
  if (!S.stock || typeof S.stock !== 'object' || Array.isArray(S.stock)) throw bkErr('قسم المخزون غير صالح');
  Object.keys(S.stock).forEach(function (k) {
    var s = S.stock[k];
    if (!s || !bkIsInt(s.qty) || !bkIsInt(s.value)) throw bkErr('رصيد مخزون غير صالح للصنف: ' + k);
  });
  if (!S.ledger || !Array.isArray(S.ledger.moves)) throw bkErr('قسم الذمم غير صالح');
  S.ledger.moves.forEach(function (m) {
    if (!m || typeof m.key !== 'string' || BK_CURRENCIES.indexOf(m.currency) < 0 || !Number.isInteger(m.amount) || !Number.isInteger(m.base)) {
      throw bkErr('حركة ذمم غير صالحة: ' + (m && m.key));
    }
  });
  if (!S.items || typeof S.items !== 'object' || Array.isArray(S.items)) throw bkErr('قسم الأصناف غير صالح');
  Object.keys(S.items).forEach(function (k) {
    if (!S.items[k] || S.items[k].code !== k || typeof S.items[k].name !== 'string' || !S.items[k].name) throw bkErr('صنف غير صالح: ' + k);
  });
  if (!Array.isArray(S.rates) || !Array.isArray(S.contracts) || !Array.isArray(S.audit) || !Array.isArray(S.expCats)) throw bkErr('أحد الأقسام غير صالح');
  if (!Array.isArray(S.users) || !S.users.length) throw bkErr('قائمة المستخدمين فارغة أو غير صالحة');
  var uids = {}, owners = 0;
  S.users.forEach(function (u) {
    if (!u || typeof u.id !== 'string' || !u.name || ['owner', 'manager', 'accountant'].indexOf(u.role) < 0) throw bkErr('مستخدم غير صالح');
    if (uids[u.id]) throw bkErr('معرّف مستخدم مكرر: ' + u.id);
    uids[u.id] = true; if (u.role === 'owner') owners++;
  });
  if (owners !== 1) throw bkErr('يجب أن تحوي النسخة مالكاً واحداً بالضبط');
  if (!uids[S.me]) throw bkErr('المستخدم الحالي في النسخة غير موجود في قائمة المستخدمين');
  if (!S.roles || !Array.isArray(S.roles.manager) || !Array.isArray(S.roles.accountant)) throw bkErr('صلاحيات الأدوار غير صالحة');
  if (!S.shop || typeof S.shop !== 'object') throw bkErr('إعدادات المحل غير صالحة');
  return true;
}

/* يبني نص النسخة من الحالة الحالية، ثم يعيد فحصه قبل السماح بتنزيله. */
function bkBuild() {
  var data = ST;
  var body = bkStringify(data);
  var file = {
    format: BK_FORMAT, formatVersion: BK_VERSION, appVersion: 'albait-erp-v5',
    createdAt: new Date().toISOString(), counts: bkCountsOf(data), checksum: sha256Hex(body), data: data
  };
  var text = bkStringify(file, 1);
  bkInspect(text); // فحص ذاتي: لا تُنزَّل نسخة لا تنجح في فحصها
  return { text: text, checksum: file.checksum, createdAt: file.createdAt };
}

/* يقرأ نص الملف ويفحصه دون أي أثر على البيانات الحية. يرمي خطأ عربياً إن رُفض. */
function bkInspect(text) {
  var obj;
  try { obj = bkParse(text); } catch (e) { throw bkErr('الملف تالف: ليس JSON صالحاً'); }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw bkErr('الملف ليس نسخة احتياطية صالحة');
  var meta = { legacy: false, fromVersion: null, appVersion: null, createdAt: null, checksumVerified: false };
  var data, v;
  if (obj.format === undefined) {
    // ملف الاختبار القديم (من زر التصدير قبل هذا التبويب): بلا غلاف ولا بصمة، يُرقّى كما هو
    if (obj.test !== true || !obj.book) throw bkErr('الملف ليس نسخة احتياطية لهذا النظام');
    meta.legacy = true; v = 0; data = obj;
  } else {
    if (obj.format !== BK_FORMAT) throw bkErr('الملف ليس نسخة احتياطية لنظام البيت الراقي');
    if (!Number.isInteger(obj.formatVersion) || obj.formatVersion < 1) throw bkErr('رقم إصدار التنسيق غير صالح');
    if (obj.formatVersion > BK_VERSION) throw bkErr('النسخة بإصدار تنسيق أحدث (' + obj.formatVersion + ') من هذا النظام، وتحتاج تحديث البرنامج أولاً');
    if (typeof obj.appVersion !== 'string') throw bkErr('رقم إصدار التطبيق غير موجود في النسخة');
    var m = obj.appVersion.match(/^albait-erp-v(\d+)$/);
    if (!m || Number(m[1]) !== BK_APP_MAJOR) throw bkErr('النسخة من إصدار تطبيق غير متوافق (' + obj.appVersion + ')');
    if (typeof obj.createdAt !== 'string' || !Number.isFinite(Date.parse(obj.createdAt))) throw bkErr('تاريخ إنشاء النسخة غير صالح');
    if (!obj.data || typeof obj.data !== 'object') throw bkErr('النسخة لا تحوي بيانات');
    if (typeof obj.checksum !== 'string' || obj.checksum !== sha256Hex(bkStringify(obj.data))) throw bkErr('الملف تالف: البصمة لا تطابق المحتوى');
    meta.checksumVerified = true;
    meta.appVersion = obj.appVersion; meta.createdAt = obj.createdAt;
    v = obj.formatVersion; data = obj.data;
  }
  meta.fromVersion = v;
  // الترقية المتسلسلة من الإصدار المكتوب إلى الإصدار الحالي
  var from = v;
  while (v < BK_VERSION) {
    if (!BK_UPGRADES[v]) throw bkErr('لا يوجد مسار ترقية من الإصدار ' + v);
    data = BK_UPGRADES[v](data);
    v++;
  }
  if (meta.legacy) meta.createdAt = null;
  bkValidate(data);
  if (!meta.legacy) {
    // فهرس الأعداد يجب أن يطابق المحتوى الفعلي
    var c = bkCountsOf(data), ok = Object.keys(c).every(function (k) { return obj.counts && obj.counts[k] === c[k]; });
    if (!ok || Object.keys(obj.counts || {}).length !== Object.keys(c).length) throw bkErr('فهرس الأعداد لا يطابق محتوى النسخة');
  }
  return { data: data, meta: meta, summary: bkSummary(data), fromVersion: from };
}

function bkDownload(text, name) {
  var blob = new Blob([text], { type: 'application/json' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click();
  setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1000);
}

function bkRequireOwner(action) {
  if (me().role === 'owner') return true;
  audit(action, '', 'مرفوضة: لا صلاحية');
  bkPersist();
  BK_LAST = { ok: false, title: 'مرفوضة', lines: ['هذا القسم للمالك وحده.'] };
  return false;
}

function bkCreate() {
  if (!bkRequireOwner('إنشاء نسخة احتياطية')) return render();
  try {
    var out = bkBuild();
    var name = 'albait-backup-' + bkStamp(new Date()) + '.json';
    bkDownload(out.text, name);
    audit('إنشاء نسخة احتياطية', out.checksum.slice(0, 16), 'معتمدة', { detail: name });
    bkPersist();
    BK_LAST = { ok: true, title: 'تم إنشاء النسخة وحفظها على الجهاز', lines: ['الملف: ' + name, 'بصمة SHA-256: ' + out.checksum.slice(0, 16) + '…', 'تم التحقق من النسخة قبل حفظها.'] };
  } catch (e) {
    audit('إنشاء نسخة احتياطية', '', 'مرفوضة: ' + (e.message || e));
    bkPersist();
    BK_LAST = { ok: false, title: 'فشل إنشاء النسخة', lines: [e.message || String(e), 'لم يُحفظ شيء، والبيانات الحالية لم تتغير.'] };
  }
  render();
}

function bkPickFile(input) {
  var file = input.files && input.files[0];
  input.value = '';
  if (!bkRequireOwner('استيراد نسخة احتياطية')) return render();
  if (!file) return;
  var fail = function (msg) {
    BK_PENDING = null;
    audit('استيراد نسخة احتياطية', file.name, 'مرفوضة: ' + msg);
    bkPersist();
    BK_LAST = { ok: false, title: 'الملف مرفوض ولم يُستورد', lines: [msg, 'البيانات الحالية لم تتغير.'] };
    render();
  };
  if (!/\.json$/i.test(file.name)) return fail('صيغة الملف غير مدعومة: يُقبل ملف .json فقط');
  if (file.size > BK_MAX_FILE) return fail('الملف أكبر من الحد المسموح (100 ميغابايت)');
  var r = new FileReader();
  r.onerror = function () { fail('تعذّر قراءة الملف من الجهاز'); };
  r.onload = function () {
    try {
      var res = bkInspect(String(r.result));
      BK_PENDING = { name: file.name, res: res, confirm: '' };
      BK_LAST = null;
      render();
    } catch (e) { fail(e.message || String(e)); }
  };
  r.readAsText(file);
}

function bkCheckConfirm(el) {
  var btn = document.getElementById('bkGo');
  if (btn) btn.disabled = !(el.value.trim() === BK_CONFIRM_WORD);
}

function bkCancel() { BK_PENDING = null; BK_LAST = null; render(); }

/* الاستعادة: نسخة أمان أولاً، ثم كتابة مع التحقق، ثم تبديل الحالة. أي فشل يُبقي البيانات السابقة. */
function bkRestoreNow() {
  if (!bkRequireOwner('استعادة نسخة احتياطية')) return render();
  var p = BK_PENDING;
  if (!p) return render();
  var typed = (document.getElementById('bkConfirmInput') || { value: '' }).value.trim();
  if (typed !== BK_CONFIRM_WORD) { toast('اكتب الكلمة المطلوبة للتأكيد', true); return; }
  var failWith = function (msg) {
    audit('استعادة نسخة احتياطية', p.name, 'مرفوضة: ' + msg);
    bkPersist();
    BK_LAST = { ok: false, title: 'فشلت الاستعادة ولم يتغير شيء', lines: [msg, 'البيانات السابقة ما زالت كما كانت.'] };
    BK_PENDING = null;
    render();
  };
  var safety;
  try {
    safety = bkBuild();
    bkDownload(safety.text, 'albait-backup-before-restore-' + bkStamp(new Date()) + '.json');
  } catch (e) { return failWith('تعذّر حفظ نسخة أمان للبيانات الحالية، فأُلغيت الاستعادة: ' + (e.message || e)); }

  var prevRaw = localStorage.getItem(KEY), newRaw;
  try {
    newRaw = bkStringify(p.res.data);
    localStorage.setItem(KEY, newRaw);
    if (localStorage.getItem(KEY) !== newRaw) throw bkErr('فشل التحقق من الكتابة');
  } catch (e) {
    try { if (prevRaw === null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, prevRaw); } catch (_) { /* لا شيء أكثر */ }
    return failWith('تعذّر كتابة البيانات المستعادة (' + (e.message || e) + ')، واستُعيدت البيانات السابقة');
  }
  ST = normalize(bkParse(newRaw));
  audit('استعادة نسخة احتياطية', p.name, 'معتمدة', { detail: 'نسخة بتاريخ ' + (p.res.meta.createdAt || 'غير معروف') + '؛ نسخة الأمان للبيانات السابقة: ' + safety.checksum.slice(0, 16) });
  bkPersist();
  BK_LAST = { ok: true, title: 'تمت الاستعادة بنجاح', lines: [
    'استُعيدت البيانات من: ' + p.name,
    'قيود: ' + p.res.summary.counts.entries + ' — مستندات: ' + p.res.summary.counts.documents + ' — مستخدمون: ' + p.res.summary.counts.users,
    'نُزّلت نسخة أمان للبيانات السابقة قبل الكتابة.' ] };
  BK_PENDING = null;
  render();
}

function bkRow(label, value) { return '<tr><th>' + esc(label) + '</th><td class=\"n\">' + value + '</td></tr>'; }
function bkCurRows(title, obj) {
  return BK_CURRENCIES.map(function (c) {
    return '<tr><td>' + esc(title) + '</td><td>' + esc(c) + '</td><td class=\"n\">' + fmt(obj[c], c) + '</td></tr>';
  }).join('');
}
function bkWhen(iso) { return iso ? esc(String(iso).replace('T', ' ').slice(0, 16)) : '—'; }

function bkResultCard() {
  if (!BK_LAST) return '';
  var col = BK_LAST.ok ? 'var(--ok)' : 'var(--bad)', bg = BK_LAST.ok ? 'var(--okbg)' : 'var(--badbg)';
  return '<div class=\"card\" style=\"background:' + bg + ';border-color:' + col + '\"><h2 style=\"color:' + col + '\">' +
    (BK_LAST.ok ? '✔ ' : '✖ ') + esc(BK_LAST.title) + '</h2>' +
    BK_LAST.lines.map(function (l) { return '<p class=\"note\" style=\"color:var(--tx);margin:4px 0\">' + esc(l) + '</p>'; }).join('') + '</div>';
}

function bkPreviewCard() {
  if (!BK_PENDING) return '';
  var r = BK_PENDING.res, s = r.summary, m = r.meta, c = s.counts;
  var cur = bkSummary(ST).counts;
  var cmp = [['القيود', 'entries'], ['المستندات', 'documents'], ['فواتير البيع', 'sales'], ['فواتير الشراء', 'purchases'], ['الأصناف', 'items'],
    ['حركات الذمم', 'ledgerMoves'], ['العقود', 'contracts'], ['المستخدمون', 'users'], ['سجل التدقيق', 'audit']];
  var cmpRows = cmp.map(function (x) {
    return '<tr><td>' + x[0] + '</td><td class=\"n\">' + cur[x[1]] + '</td><td class=\"n\">' + c[x[1]] + '</td></tr>';
  }).join('');
  var info = '<table class=\"pv-kv\">' +
    bkRow('اسم الملف', esc(BK_PENDING.name)) +
    bkRow('تاريخ إنشاء النسخة', bkWhen(m.createdAt)) +
    bkRow('إصدار التطبيق', esc(m.appVersion || 'غير مسجّل')) +
    bkRow('إصدار التنسيق', m.legacy ? 'ملف اختبار قديم (يُرقّى تلقائياً)' : esc(String(m.fromVersion)) + (r.fromVersion < BK_VERSION ? ' (مُرقّى)' : '')) +
    bkRow('البصمة', m.checksumVerified ? '<span style=\"color:var(--ok)\">مطابقة ✔</span>' : '<span style=\"color:var(--warn)\">لا توجد بصمة (ملف قديم): فُحصت البنية والقيود فقط</span>') +
    bkRow('أول قيد / آخر قيد', esc(s.firstEntry || '—') + ' / ' + esc(s.lastEntry || '—')) +
    bkRow('إقفال حتى', esc(s.closedThrough || 'لا إقفال')) +
    '</table>';
  var sums = '<table style=\"margin-top:8px\"><tr><th>البند</th><th>العملة</th><th class=\"n\">الرصيد</th></tr>' +
    bkCurRows('الصندوق', s.cash) + bkCurRows('ذمم العملاء (لنا)', s.ar) + bkCurRows('ذمم الموردين (علينا)', s.ap) +
    '<tr><td>المخزون (قيمة)</td><td>' + esc(ERP.BASE) + '</td><td class=\"n\">' + fmt(s.stockValue, ERP.BASE) + '</td></tr>' +
    '<tr><td>المخزون (كمية)</td><td>—</td><td class=\"n\">' + s.stockQty + '</td></tr></table>';
  return '<div class=\"card\"><h2>تفاصيل النسخة قبل الاستعادة</h2>' + info +
    '<h3>الأرصدة</h3>' + sums +
    '<h3>المقارنة بالبيانات الحالية</h3>' +
    '<table><tr><th>العنصر</th><th class=\"n\">الحالي</th><th class=\"n\">في النسخة</th></tr>' + cmpRows + '</table>' +
    '<div class=\"card\" style=\"background:var(--warnbg);border-color:var(--warn);margin-top:14px\">' +
    '<h2 style=\"color:var(--warn)\">⚠ تحذير: الاستعادة تستبدل كل البيانات الحالية</h2>' +
    '<p class=\"note\" style=\"color:var(--tx)\">ستُستبدل القيود والمستندات والذمم والمخزون والعقود والمستخدمون والصلاحيات والإعدادات وسجل التدقيق الحالي بمحتوى هذه النسخة. ' +
    'قبل الكتابة سيُنزَّل ملف نسخة أمان لبيانات الجهاز الحالية، ويمكنك استعادتها لاحقاً من الملف نفسه.</p>' +
    '<label style=\"margin-top:8px\">للتأكيد اكتب الكلمة «' + BK_CONFIRM_WORD + '»<input id=\"bkConfirmInput\" autocomplete=\"off\" oninput=\"bkCheckConfirm(this)\" style=\"margin-top:4px\"></label>' +
    '<div class=\"g\" style=\"margin-top:10px\"><button class=\"x\" onclick=\"bkRestoreNow()\" id=\"bkGo\" disabled>استبدال البيانات الحالية بهذه النسخة</button>' +
    '<button onclick=\"bkCancel()\">إلغاء</button></div></div></div>';
}

function vBackup() {
  if (me().role !== 'owner') return '<div class=\"card\"><p class=\"note\">النسخ الاحتياطي والاستعادة للمالك وحده.</p></div>';
  var cur = bkSummary(ST);
  return bkResultCard() +
    '<div class=\"card\"><h2>إنشاء نسخة احتياطية</h2>' +
    '<p class=\"note\">تُحفظ النسخة ملف JSON على جهازك، وتشمل: القيود والمستندات (مبيعات، مشتريات، مرتجعات، مصاريف، صرف وتحويل، شركاء) والذمم والمخزون والأصناف والأسعار والعقود والمستخدمون والصلاحيات وسجل التدقيق والإعدادات وبيانات المحل. لا تحوي كلمات المرور.</p>' +
    '<table class=\"pv-kv\" style=\"margin:8px 0\">' + bkRow('القيود', cur.counts.entries) + bkRow('المستندات', cur.counts.documents) +
    bkRow('المستخدمون', cur.counts.users) + bkRow('الأصناف', cur.counts.items) + '</table>' +
    '<div class=\"g\"><button class=\"p\" onclick=\"bkCreate()\">إنشاء نسخة احتياطية وحفظها على الجهاز</button></div></div>' +
    '<div class=\"card\"><h2>استيراد نسخة من الجهاز</h2>' +
    '<p class=\"note\">اختر ملف النسخة (.json). يُفحص الملف كاملاً قبل أي تغيير: بصمته، وبنيته، وتوازن قيوده، وتطابق أعداده. الملف الذي لا يجتاز الفحص يُرفض ولا يُستورد جزء منه. ' +
    'النسخ القديمة (ملف الاختبار) تُقبل وتُرقّى تلقائياً. النسخة من إصدار أحدث من النظام تُرفض.</p>' +
    '<div class=\"g\"><label>اختر ملف النسخة<input type=\"file\" accept=\".json,application/json\" onchange=\"bkPickFile(this)\"></label></div></div>' +
    bkPreviewCard();
}

/* ---------- استيراد الأصناف والكميات من Excel ---------- */
/* القراءة والكتابة كلاهما بالجافاسكريبت دون مكتبات خارجية: ملف .xlsx مضغوط بصيغة OOXML.
   الكميات تمر عبر ERP.openingStock: تُضاف بالمتوسط المرجح ويُرحَّل قيد افتتاحي واحد متوازن، فلا تُمسح أرصدة سابقة.
   كل الفحص يتم قبل أي تعديل؛ والتنفيذ داخل لقطة للحالة تُستعاد كما هي عند أي فشل. */
var XI_MAX = 5000;
var XI = null;        // الملف المحمّل ومعاينته
var XI_LAST = null;   // نتيجة آخر عملية
var XI_MODE_LABEL = {
  add: 'إضافة الكمية إلى الرصيد الحالي (الافتراضي)',
  update: 'تحديث بيانات الصنف فقط (الاسم والباركود والوحدة وسعر البيع) دون تغيير الكمية',
  skip: 'تجاهل الصنف الموجود ولا تغيير عليه'
};
var XI_COLS = [
  { key: 'name', label: 'اسم الصنف*', aliases: ['اسم الصنف', 'الاسم', 'الصنف', 'name', 'item name', 'product'], help: 'إلزامي. اسم الصنف كما يظهر في الفواتير.' },
  { key: 'code', label: 'الرمز*', aliases: ['الرمز', 'رمز الصنف', 'الرمز الداخلي', 'code', 'sku', 'item code'], help: 'إلزامي. المعرّف الداخلي للصنف، ويُستخدم لمنع التكرار وربط الكمية بالصنف الصحيح.' },
  { key: 'barcode', label: 'الباركود', aliases: ['الباركود', 'باركود', 'barcode', 'ean'], help: 'اختياري. أرقام أو حروف لاتينية، ويجب أن يكون فريداً. لا تضعه بصيغة علمية.' },
  { key: 'qty', label: 'الكمية*', aliases: ['الكمية', 'الكمية المتوفرة', 'الرصيد', 'qty', 'quantity', 'stock'], help: 'إلزامي. عدد صحيح يساوي صفراً أو أكبر (بلا كسور ولا سالب). اكتب 0 للصنف بلا رصيد.' },
  { key: 'unit', label: 'الوحدة', aliases: ['الوحدة', 'unit'], help: 'اختياري. الافتراضي «قطعة».' },
  { key: 'cost', label: 'التكلفة', aliases: ['التكلفة', 'سعر التكلفة', 'تكلفة الوحدة', 'cost', 'unit cost'], help: 'اختياري. تكلفة الوحدة الواحدة، وتُضرب في الكمية. بلا تكلفة تُضاف الكمية دون قيمة دفترية.' },
  { key: 'costCur', label: 'عملة التكلفة', aliases: ['عملة التكلفة', 'cost currency'], help: 'اختياري. YER أو SAR أو USD أو OMR أو AED، والافتراضي YER. تحتاج سعر صرف موثقاً لتاريخ اليوم.' },
  { key: 'sale', label: 'سعر البيع', aliases: ['سعر البيع', 'البيع', 'sale price', 'price'], help: 'اختياري. سعر البيع المقترح للصنف.' },
  { key: 'saleCur', label: 'عملة البيع', aliases: ['عملة البيع', 'sale currency'], help: 'اختياري. الافتراضي YER.' }
];
var XI_CUR_AR = { 'ريال يمني': 'YER', 'يمني': 'YER', 'ريال سعودي': 'SAR', 'سعودي': 'SAR', 'دولار': 'USD', 'دولار أمريكي': 'USD', 'ريال عماني': 'OMR', 'درهم': 'AED', 'درهم إماراتي': 'AED' };

function xiNorm(s) {
  return String(s == null ? '' : s).replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[إأآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[^\u0600-\u06FFa-zA-Z0-9]/g, '').toLowerCase();
}
function xiCur(v) {
  var s = String(v || '').trim();
  if (!s) return 'YER';
  if (XI_CUR_AR[s]) return XI_CUR_AR[s];
  var u = s.toUpperCase();
  if (BK_CURRENCIES.indexOf(u) < 0) throw new Error('عملة غير معتمدة: ' + s + ' (المقبول: YER أو SAR أو USD أو OMR أو AED)');
  return u;
}

/* ---------- قراءة xlsx ---------- */
var XML_ENT = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
function xiDecode(s) {
  return String(s).replace(/&(#x[0-9a-fA-F]+|#\d+|lt|gt|amp|quot|apos);/g, function (m, e) {
    if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return XML_ENT[e];
  });
}
function xiZipIndex(u8) {
  var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), i, min = Math.max(0, u8.length - 65557);
  for (i = u8.length - 22; i >= min; i--) if (dv.getUint32(i, true) === 0x06054b50) break;
  if (i < min) throw bkErr('الملف ليس ملف Excel صالحاً (.xlsx)');
  var n = dv.getUint16(i + 10, true), off = dv.getUint32(i + 16, true), files = {};
  for (var k = 0; k < n; k++) {
    if (dv.getUint32(off, true) !== 0x02014b50) throw bkErr('فهرس ملف Excel تالف');
    var nl = dv.getUint16(off + 28, true), xl = dv.getUint16(off + 30, true), cl = dv.getUint16(off + 32, true);
    var csize = dv.getUint32(off + 20, true);
    if (csize === 0xffffffff) throw bkErr('ملف Excel كبير جداً (zip64 غير مدعوم)');
    files[new TextDecoder('utf-8').decode(u8.subarray(off + 46, off + 46 + nl))] = {
      flags: dv.getUint16(off + 8, true), method: dv.getUint16(off + 10, true), csize: csize, lho: dv.getUint32(off + 42, true)
    };
    off += 46 + nl + xl + cl;
  }
  return files;
}
async function xiZipRead(u8, files, name) {
  var f = files[name];
  if (!f) return null;
  if (f.flags & 1) throw bkErr('ملف Excel محمي بكلمة مرور ولا يمكن قراءته');
  var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), p = f.lho;
  if (dv.getUint32(p, true) !== 0x04034b50) throw bkErr('مدخل ملف Excel تالف: ' + name);
  var start = p + 30 + dv.getUint16(p + 26, true) + dv.getUint16(p + 28, true);
  var data = u8.subarray(start, start + f.csize);
  if (f.method === 0) return data;
  if (f.method !== 8) throw bkErr('طريقة ضغط غير مدعومة في ملف Excel');
  var ds = new DecompressionStream('deflate-raw'), w = ds.writable.getWriter();
  w.write(data).catch(function () {}); w.close().catch(function () {});
  var reader = ds.readable.getReader(), chunks = [], total = 0;
  for (;;) { var r = await reader.read(); if (r.done) break; chunks.push(r.value); total += r.value.length; }
  var out = new Uint8Array(total), pos = 0;
  chunks.forEach(function (c) { out.set(c, pos); pos += c.length; });
  return out;
}
function xiColIndex(letters) {
  var n = 0;
  for (var i = 0; i < letters.length; i++) n = n * 26 + (letters.charCodeAt(i) - 64);
  return n - 1;
}
function xiSheetGrid(xml, sst) {
  var grid = [], rowRe = /<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g, rm, rowNo = 0;
  while ((rm = rowRe.exec(xml))) {
    var ra = (rm[1].match(/\br="(\d+)"/) || [])[1], ri = ra ? Number(ra) - 1 : rowNo;
    rowNo = ri + 1;
    var cells = [], cellRe = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g, cm, body = rm[2] || '';
    while ((cm = cellRe.exec(body))) {
      var ref = (cm[1].match(/\br="([A-Z]+)\d*"/) || [])[1], t = (cm[1].match(/\bt="(\w+)"/) || [])[1];
      var col = ref ? xiColIndex(ref) : cells.length, inner = cm[2] || '', val = '';
      if (t === 'inlineStr') {
        val = (inner.match(/<t[^>]*>[\s\S]*?<\/t>/g) || []).map(function (x) { return xiDecode(x.replace(/<[^>]+>/g, '')); }).join('');
      } else {
        var vm = inner.match(/<v>([\s\S]*?)<\/v>/), v = vm ? xiDecode(vm[1]) : '';
        if (t === 's') val = sst[Number(v)] || '';
        else if (t === 'b') val = v === '1' ? 'TRUE' : 'FALSE';
        else if (t === 'e') val = '';
        else val = v;
      }
      cells[col] = String(val).trim();
    }
    for (var c = 0; c < cells.length; c++) if (cells[c] === undefined) cells[c] = '';
    grid[ri] = cells;
  }
  for (var g = 0; g < grid.length; g++) if (!grid[g]) grid[g] = [];
  return grid;
}
/* يقرأ أول ورقة عمل. يعيد { sheetName, grid } أو يرمي خطأً عربياً. */
async function xlsxRead(buffer) {
  var u8 = new Uint8Array(buffer), files = xiZipIndex(u8);
  var text = async function (name) { var d = await xiZipRead(u8, files, name); return d ? new TextDecoder('utf-8').decode(d) : null; };
  var wb = await text('xl/workbook.xml');
  if (!wb) throw bkErr('ملف Excel لا يحوي أوراق عمل');
  var st = wb.match(/<sheet\b[^>]*\/?>/);
  if (!st) throw bkErr('ملف Excel لا يحوي أوراق عمل');
  var sheetName = xiDecode((st[0].match(/\bname="([^"]*)"/) || [])[1] || 'Sheet1');
  var rid = (st[0].match(/r:id="([^"]+)"/) || [])[1];
  var rels = (await text('xl/_rels/workbook.xml.rels')) || '';
  var relTag = rels.match(new RegExp('<Relationship\\b[^>]*Id="' + rid + '"[^>]*>'));
  var target = relTag ? (relTag[0].match(/Target="([^"]+)"/) || [])[1] : 'worksheets/sheet1.xml';
  var path = target.replace(/^\//, '');
  if (path.indexOf('xl/') !== 0) path = 'xl/' + path;
  var sst = [], sx = await text('xl/sharedStrings.xml');
  if (sx) (sx.match(/<si>[\s\S]*?<\/si>/g) || []).forEach(function (si) {
    sst.push(xiDecode((si.match(/<t[^>]*>[\s\S]*?<\/t>/g) || []).map(function (x) { return x.replace(/<[^>]+>/g, ''); }).join('')));
  });
  var sheet = await text(path);
  if (!sheet) throw bkErr('ورقة العمل غير موجودة داخل الملف');
  return { sheetName: sheetName, grid: xiSheetGrid(sheet, sst) };
}

/* ---------- كتابة xlsx (للقالب) ---------- */
var XI_CRC = (function () { var t = []; for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function xiCrc(u8) { var c = 0xffffffff; for (var i = 0; i < u8.length; i++) c = XI_CRC[(c ^ u8[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function xiXmlEsc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function xiColName(i) { var s = '', n = i + 1; while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }
function xlsxWrite(sheets) {
  var enc = new TextEncoder(), H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  var NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', RNS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  var PR = 'http://schemas.openxmlformats.org/package/2006/relationships';
  var ct = H + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    sheets.map(function (s, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join('') + '</Types>';
  var rootRels = H + '<Relationships xmlns="' + PR + '"><Relationship Id="rId1" Type="' + RNS + '/officeDocument" Target="xl/workbook.xml"/></Relationships>';
  var wb = H + '<workbook xmlns="' + NS + '" xmlns:r="' + RNS + '"><sheets>' +
    sheets.map(function (s, i) { return '<sheet name="' + xiXmlEsc(s.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') + '</sheets></workbook>';
  var wbRels = H + '<Relationships xmlns="' + PR + '">' + sheets.map(function (s, i) {
    return '<Relationship Id="rId' + (i + 1) + '" Type="' + RNS + '/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>';
  }).join('') + '<Relationship Id="rId' + (sheets.length + 1) + '" Type="' + RNS + '/styles" Target="styles.xml"/></Relationships>';
  var styles = H + '<styleSheet xmlns="' + NS + '"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
    '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  var files = [{ name: '[Content_Types].xml', text: ct }, { name: '_rels/.rels', text: rootRels }, { name: 'xl/workbook.xml', text: wb },
    { name: 'xl/_rels/workbook.xml.rels', text: wbRels }, { name: 'xl/styles.xml', text: styles }];
  sheets.forEach(function (s, si) {
    var widths = s.widths || [];
    var cols = widths.length ? '<cols>' + widths.map(function (w, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>'; }).join('') + '</cols>' : '';
    var rowsXml = s.rows.map(function (row, ri) {
      return '<row r="' + (ri + 1) + '">' + row.map(function (v, ci) {
        var ref = xiColName(ci) + (ri + 1), st = ri === 0 && s.header ? ' s="1"' : '';
        if (typeof v === 'number') return '<c r="' + ref + '"' + st + '><v>' + v + '</v></c>';
        return '<c r="' + ref + '" t="inlineStr"' + st + '><is><t xml:space="preserve">' + xiXmlEsc(v) + '</t></is></c>';
      }).join('') + '</row>';
    }).join('');
    files.push({ name: 'xl/worksheets/sheet' + (si + 1) + '.xml', text: H + '<worksheet xmlns="' + NS + '"><sheetViews><sheetView rightToLeft="1" workbookViewId="0"/></sheetViews>' +
      cols + '<sheetData>' + rowsXml + '</sheetData></worksheet>' });
  });
  // zip بلا ضغط (store): أبسط صيغة مقبولة من Excel
  var parts = [], central = [], offset = 0;
  function bytes(n) { return new DataView(new ArrayBuffer(n)); }
  files.forEach(function (f) {
    var nameB = enc.encode(f.name), data = enc.encode(f.text), crc = xiCrc(data), size = data.length;
    var lh = bytes(30);
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
    lh.setUint16(10, 0, true); lh.setUint16(12, 0x21, true); lh.setUint32(14, crc, true); lh.setUint32(18, size, true);
    lh.setUint32(22, size, true); lh.setUint16(26, nameB.length, true); lh.setUint16(28, 0, true);
    parts.push(new Uint8Array(lh.buffer), nameB, data);
    var ch = bytes(46);
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true);
    ch.setUint16(10, 0, true); ch.setUint16(12, 0, true); ch.setUint16(14, 0x21, true); ch.setUint32(16, crc, true);
    ch.setUint32(20, size, true); ch.setUint32(24, size, true); ch.setUint16(28, nameB.length, true);
    ch.setUint32(42, offset, true);
    central.push(new Uint8Array(ch.buffer), nameB);
    offset += 30 + nameB.length + size;
  });
  var cdSize = central.reduce(function (s, p) { return s + p.length; }, 0);
  var eo = bytes(22);
  eo.setUint32(0, 0x06054b50, true); eo.setUint16(8, files.length, true); eo.setUint16(10, files.length, true);
  eo.setUint32(12, cdSize, true); eo.setUint32(16, offset, true);
  var all = parts.concat(central, [new Uint8Array(eo.buffer)]);
  var total = all.reduce(function (s, p) { return s + p.length; }, 0), out = new Uint8Array(total), pos = 0;
  all.forEach(function (p) { out.set(p, pos); pos += p.length; });
  return out;
}

function xiDownloadBytes(u8, name) {
  var blob = new Blob([u8], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click();
  setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1000);
}
function xiTemplate() {
  if (!can('master')) { toast('لا تملك صلاحية الأصناف', true); return; }
  var head = XI_COLS.map(function (c) { return c.label; });
  var help = [['العمود', 'الوصف']].concat(XI_COLS.map(function (c) { return [c.label.replace('*', ' (إلزامي)'), c.help]; }));
  help.push(['ملاحظة', 'احذف صف العناوين إن أردت، لكن أبقِ أسماء الأعمدة كما هي. لا تُدخل أصنافاً وهمية.']);
  var bytes = xlsxWrite([
    { name: 'الأصناف', rows: [head], header: true, widths: [24, 14, 18, 12, 12, 14, 16, 14, 14] },
    { name: 'تعليمات', rows: help, header: true, widths: [28, 90] }
  ]);
  xiDownloadBytes(bytes, 'albait-items-template.xlsx');
  XI_LAST = { ok: true, title: 'تم تحميل القالب', lines: ['املأ الورقة «الأصناف» ثم ارفعها هنا.'] };
  render();
}

/* ---------- تحليل الشبكة إلى صفوف ---------- */
function xiParseGrid(grid) {
  var hi = -1;
  for (var h = 0; h < grid.length; h++) if (grid[h].some(function (c) { return c !== ''; })) { hi = h; break; }
  if (hi < 0) throw bkErr('الورقة فارغة');
  var hdr = grid[hi], map = {}, unknown = [];
  hdr.forEach(function (name, ci) {
    if (!name) return;
    var n = xiNorm(name), hit = null;
    XI_COLS.forEach(function (c) { if (c.aliases.some(function (a) { return xiNorm(a) === n; })) hit = c.key; });
    if (hit && map[hit] === undefined) map[hit] = ci; else unknown.push(name);
  });
  var need = XI_COLS.filter(function (c) { return ['name', 'code', 'qty'].indexOf(c.key) >= 0 && map[c.key] === undefined; }).map(function (c) { return c.label.replace('*', ''); });
  if (need.length) throw bkErr('أعمدة إلزامية غير موجودة في الصف الأول: ' + need.join('، ') + '. أسماء الأعمدة يجب أن تطابق القالب، أو حمّل القالب.');
  var rows = [];
  for (var i = hi + 1; i < grid.length; i++) {
    var row = grid[i];
    if (!row.some(function (c) { return c !== ''; })) continue;
    if (rows.length >= XI_MAX) throw bkErr('الملف يحوي أكثر من ' + XI_MAX + ' صف. قسّمه إلى ملفات أصغر.');
    var get = function (k) { return map[k] === undefined ? '' : String(row[map[k]] || ''); };
    rows.push({ n: i + 1, f: { name: get('name'), code: get('code'), barcode: get('barcode'), qty: get('qty'), unit: get('unit'), cost: get('cost'), costCur: get('costCur'), sale: get('sale'), saleCur: get('saleCur') }, exclude: false, errors: [], warnings: [] });
  }
  if (!rows.length) throw bkErr('لا توجد صفوف بيانات تحت صف العناوين');
  return { rows: rows, unknown: unknown };
}

async function xiLoadBuffer(buffer, fileName) {
  var g = await xlsxRead(buffer), p = xiParseGrid(g.grid);
  XI = { fileName: fileName, sheetName: g.sheetName, mode: 'add', rows: p.rows, unknown: p.unknown };
  xiValidate();
  return XI;
}

/* ---------- الفحص ---------- */
function xiValidate() {
  var today = todayIso(), byCode = {}, byBc = {};
  XI.rows.forEach(function (r) {
    r.errors = []; r.warnings = []; r.parsed = null; r.costBase = 0;
    var f = r.f, name = f.name.trim(), code = f.code.trim(), bc = f.barcode.trim();
    if (!name) r.errors.push('اسم الصنف مطلوب');
    else if (name.length > 200) r.errors.push('اسم الصنف أطول من 200 حرف');
    if (!code) r.errors.push('الرمز مطلوب');
    else if (code.length > 40) r.errors.push('الرمز أطول من 40 حرفاً');
    if (/^\d+(\.\d+)?[eE][+\-]\d+$/.test(bc)) r.errors.push('الباركود بصيغة علمية (مثل 6.28E+12): حوّل الخلية إلى نص وأعد الإدخال');
    else if (bc && !/^[0-9A-Za-z\-]+$/.test(bc)) r.errors.push('الباركود يقبل أرقاماً وحروفاً لاتينية وشرطة فقط');
    var qs = f.qty.trim(), qty = null;
    if (qs === '') r.errors.push('الكمية مطلوبة (اكتب 0 إن لم يوجد رصيد)');
    else if (/^\d+(\.0+)?$/.test(qs)) qty = parseInt(qs, 10);
    else r.errors.push('الكمية يجب أن تكون عدداً صحيحاً صفراً أو أكبر، وليست سالبة أو كسرية: ' + qs);
    var costCur = 'YER', saleCur = 'YER', cost = 0, sale = null;
    try { costCur = xiCur(f.costCur); } catch (e) { r.errors.push('عملة التكلفة: ' + e.message); }
    try { saleCur = xiCur(f.saleCur); } catch (e) { r.errors.push('عملة البيع: ' + e.message); }
    if (f.cost.trim()) { try { cost = ERP.toMinor(f.cost.trim(), costCur); } catch (e) { r.errors.push('التكلفة: ' + e.message); } }
    if (f.sale.trim()) { try { sale = ERP.toMinor(f.sale.trim(), saleCur); } catch (e) { r.errors.push('سعر البيع: ' + e.message); } }
    // التكرار يُحسب بين الصفوف المُدرجة فقط: استبعاد أحد المكررين يحل الآخر
    if (code && !r.exclude) (byCode[code] = byCode[code] || []).push(r);
    if (bc && !r.exclude) (byBc[bc] = byBc[bc] || []).push(r);
    if (bc) Object.keys(ST.items).forEach(function (k) {
      if (k !== code && ST.items[k].barcode === bc) r.errors.push('الباركود مستخدم لصنف آخر (' + k + ')');
    });
    r.parsed = { name: name, code: code, barcode: bc, qty: qty, unit: f.unit.trim() || 'قطعة', unitGiven: !!f.unit.trim(), cost: cost, costCur: costCur, sale: sale, saleCur: saleCur };
    r.isNew = !!code && !ST.items[code];
    r.exists = !!code && !!ST.items[code];
    r.action = r.exists ? XI.mode : 'new';
    if (qty !== null && qty === 0 && cost > 0) r.warnings.push('التكلفة تُهمل لأن الكمية صفر');
    var addsQty = qty !== null && qty > 0 && (r.isNew || r.action === 'add');
    if (addsQty) {
      if (cost > 0) {
        try { r.costBase = ERP.toBase(cost * qty, costCur, ERP.rateFor(ST.rates, costCur, today)); }
        catch (e) { r.errors.push(e.message); }
      } else r.warnings.push('بلا تكلفة: ستُضاف الكمية دون قيمة دفترية');
    }
    if (r.exists && r.action === 'update' && qty > 0) r.warnings.push('الكمية لا تُضاف في خيار التحديث');
    if (r.exists && r.action === 'add' && name && name !== ST.items[code].name) r.warnings.push('الاسم في الملف يختلف عن الاسم الحالي، ولن يُغيَّر');
    if (r.exists && r.action === 'skip') r.warnings.push('الصنف موجود وسيُتجاهل');
  });
  Object.keys(byCode).forEach(function (c) { if (byCode[c].length > 1) byCode[c].forEach(function (r) { r.errors.push('الرمز مكرر في الملف (' + c + ')'); }); });
  Object.keys(byBc).forEach(function (b) { if (byBc[b].length > 1) byBc[b].forEach(function (r) { r.errors.push('الباركود مكرر في الملف (' + b + ')'); }); });
  // تشابه الأسماء تحذير لا خطأ: صنفان مختلفان قد يحملان الاسم نفسه. الفحص يتجاهل المستبعد.
  var nameIdx = {}, byName = {};
  Object.keys(ST.items).forEach(function (k) { var n = xiNorm(ST.items[k].name); (nameIdx[n] = nameIdx[n] || []).push(k); });
  XI.rows.forEach(function (r) {
    if (r.exclude || !r.parsed || !r.parsed.name) return;
    var n = xiNorm(r.parsed.name);
    (byName[n] = byName[n] || []).push(r);
    (nameIdx[n] || []).filter(function (k) { return k !== r.parsed.code; }).forEach(function (k) {
      r.warnings.push('اسم مطابق لصنف موجود (' + k + ')، تأكد أنه صنف مختلف');
    });
  });
  Object.keys(byName).forEach(function (n) {
    var group = byName[n];
    if (group.length < 2) return;
    group.forEach(function (r) {
      var others = group.filter(function (o) { return o !== r && o.parsed.code !== r.parsed.code; }).map(function (o) { return o.parsed.code; });
      if (others.length) r.warnings.push('اسم مطابق لصنف آخر في الملف (' + others.join('، ') + ')');
    });
  });
}
function xiActionable(r) { return !r.exclude && r.errors.length === 0 && (r.isNew || r.action !== 'skip'); }
function xiSummary() {
  var s = { total: XI.rows.length, nw: 0, up: 0, ad: 0, sk: 0, ex: 0, bad: 0, act: 0 };
  XI.rows.forEach(function (r) {
    if (r.exclude) s.ex++;
    else if (r.errors.length) s.bad++;
    else if (r.isNew) s.nw++;
    else if (r.action === 'update') s.up++;
    else if (r.action === 'add') s.ad++;
    else s.sk++;
    if (xiActionable(r)) s.act++;
  });
  return s;
}
function xiStatus(r) {
  if (r.exclude) return 'مستبعد';
  if (r.errors.length) return 'خطأ';
  if (r.isNew) return 'جديد';
  return { add: 'موجود: إضافة كمية', update: 'موجود: تحديث البيانات', skip: 'موجود: تجاهل' }[r.action];
}

/* ---------- المعاينة والتعديل ---------- */
function xiEdit(i, key, val) {
  if (!XI || !XI.rows[i]) return;
  XI.rows[i].f[key] = String(val == null ? '' : val);
  xiValidate(); render();
}
function xiExclude(i, on) { if (XI && XI.rows[i]) { XI.rows[i].exclude = !!on; xiValidate(); render(); } }
function xiSetMode(m) { if (!XI) return; XI.mode = m; xiValidate(); render(); }
function xiCancel() { XI = null; XI_LAST = null; render(); }
function xiPickFile(input) {
  var file = input.files && input.files[0];
  input.value = '';
  if (!file) return;
  if (!can('master')) { toast('لا تملك صلاحية الأصناف', true); return; }
  var reject = function (msg) {
    XI = null; XI_LAST = { ok: false, title: 'الملف مرفوض ولم يُستورد', lines: [msg, 'لم يتغير شيء في الأصناف أو الكميات.'] };
    audit('استيراد الأصناف من Excel', file.name, 'مرفوضة: ' + msg); bkPersist(); render();
  };
  if (!/\.xlsx$/i.test(file.name)) return reject(/\.xls$/i.test(file.name) ? 'ملف .xls القديم غير مدعوم. احفظه بصيغة .xlsx من Excel ثم أعد الرفع.' : 'صيغة الملف غير مدعومة: يُقبل .xlsx فقط');
  if (file.size > 20 * 1024 * 1024) return reject('الملف أكبر من 20 ميغابايت');
  var r = new FileReader();
  r.onerror = function () { reject('تعذّر قراءة الملف من الجهاز'); };
  r.onload = function () {
    xiLoadBuffer(r.result, file.name).then(function () { XI_LAST = null; render(); }, function (e) { reject(e.message || String(e)); });
  };
  r.readAsArrayBuffer(file);
}

/* ---------- التنفيذ ---------- */
function xiCommit() {
  if (!can('master')) { toast('لا تملك صلاحية الأصناف', true); return; }
  var s = xiSummary();
  if (s.bad) { toast('أصلح الصفوف الخاطئة أو استبعدها أولاً', true); return; }
  if (!s.act) { toast('لا توجد صفوف صالحة للاستيراد', true); return; }
  if (!confirm('سيُستورد ' + s.act + ' صنفاً: ' + s.nw + ' جديد، ' + s.up + ' تحديث بيانات، ' + s.ad + ' إضافة كمية.\nالصفوف المستبعدة أو المتجاوزة لن تُمس، ولا تُحذف أي كمية أو رصيد سابق. متابعة؟')) return;
  var snap = bkParse(bkStringify(ST));
  var ref = 'XLS-' + Date.now().toString(36).toUpperCase();
  var rows = XI.rows.filter(xiActionable);
  try {
    var opening = [];
    rows.forEach(function (r) {
      var p = r.parsed;
      if (r.isNew) {
        ST.items[p.code] = { code: p.code, name: p.name, barcode: p.barcode, unit: p.unit, sale: p.sale !== null ? { cur: p.saleCur, minor: p.sale } : null };
      } else if (r.action === 'update') {
        var it = ST.items[p.code];
        it.name = p.name;
        if (p.barcode) it.barcode = p.barcode;
        if (p.unitGiven) it.unit = p.unit;
        if (p.sale !== null) it.sale = { cur: p.saleCur, minor: p.sale };
      }
      if (p.qty > 0 && (r.isNew || r.action === 'add')) opening.push({ item: p.code, qty: p.qty, costBase: r.costBase });
    });
    if (opening.length) ERP.openingStock(ctx(), { date: todayIso(), by: me().name, ref: ref, memo: 'استيراد أصناف وكميات من Excel: ' + XI.fileName, rows: opening });
    var detail = 'عدد الأصناف المستوردة: ' + s.act + ' (جديد ' + s.nw + '، تحديث ' + s.up + '، إضافة كمية ' + s.ad + ')، مستبعد: ' + s.ex + '، متجاوز: ' + s.sk + '، الملف: ' + XI.fileName;
    audit('استيراد الأصناف من Excel', ref, 'معتمدة', { detail: detail, count: s.act });
    bkPersist();
    XI_LAST = { ok: true, title: 'تم استيراد ' + s.act + ' صنفاً بنجاح', lines: [
      'جديد: ' + s.nw + ' — تحديث بيانات: ' + s.up + ' — إضافة كمية: ' + s.ad + ' — مستبعد: ' + s.ex,
      'مرجع العملية: ' + ref + (opening.length ? ' (قيد افتتاحي للكميات المضافة)' : ' (لا كميات للترحيل)'),
      'سُجلت العملية في سجل التدقيق باسمك وبالتاريخ الحالي.'] };
    XI = null;
  } catch (e) {
    ST = snap;
    audit('استيراد الأصناف من Excel', ref, 'مرفوضة: ' + (e.message || e), { detail: XI.fileName });
    bkPersist();
    XI_LAST = { ok: false, title: 'فشل الاستيراد ولم يتغير شيء', lines: [e.message || String(e), 'أُعيدت الأصناف والكميات إلى ما كانت عليه قبل المحاولة.'] };
  }
  render();
}

/* ---------- الواجهة ---------- */
function xiResultBox(R) {
  var col = R.ok ? 'var(--ok)' : 'var(--bad)', bg = R.ok ? 'var(--okbg)' : 'var(--badbg)';
  return '<div class="card" style="background:' + bg + ';border-color:' + col + '"><h2 style="color:' + col + '">' + (R.ok ? '✔ ' : '✖ ') + esc(R.title) + '</h2>' +
    R.lines.map(function (l) { return '<p class="note" style="color:var(--tx);margin:4px 0">' + esc(l) + '</p>'; }).join('') + '</div>';
}
function xiCurSelect(i, key, val) {
  return '<select onchange="xiEdit(' + i + ',\'' + key + '\',this.value)">' + BK_CURRENCIES.map(function (c) {
    var v = String(val || 'YER').toUpperCase();
    return '<option' + (c === v ? ' selected' : '') + '>' + c + '</option>';
  }).join('') + '</select>';
}
function xiPreview() {
  var s = xiSummary();
  var modeSel = '<select style="min-width:300px" onchange="xiSetMode(this.value)">' + Object.keys(XI_MODE_LABEL).map(function (k) {
    return '<option value="' + k + '"' + (XI.mode === k ? ' selected' : '') + '>' + esc(XI_MODE_LABEL[k]) + '</option>';
  }).join('') + '</select>';
  var rowsHtml = XI.rows.map(function (r, i) {
    var p = r.f, st = xiStatus(r), bad = r.errors.length && !r.exclude;
    var notes = r.errors.map(function (e) { return '<div style="color:var(--bad)">✖ ' + esc(e) + '</div>'; }).join('') +
      r.warnings.map(function (w) { return '<div style="color:var(--warn)">• ' + esc(w) + '</div>'; }).join('');
    var noteRow = notes ? '<tr style="' + (bad ? 'background:var(--badbg)' : '') + '"><td></td><td colspan="11" style="padding-top:0">' + notes + '</td></tr>' : '';
    var inp = function (key, w, ph) { return '<input value="' + esc(p[key]) + '" style="width:' + w + 'px" placeholder="' + (ph || '') + '" onchange="xiEdit(' + i + ',\'' + key + '\',this.value)">'; };
    return '<tr style="' + (bad ? 'background:var(--badbg)' : (r.exclude ? 'opacity:.5' : '')) + '">' +
      '<td class="n">' + r.n + '</td><td>' + esc(st) + '</td>' +
      '<td>' + inp('code', 90) + '</td><td>' + inp('name', 170) + '</td><td>' + inp('barcode', 130) + '</td>' +
      '<td>' + inp('qty', 70) + '</td><td>' + inp('unit', 70, 'قطعة') + '</td>' +
      '<td>' + inp('cost', 90) + '</td><td>' + xiCurSelect(i, 'costCur', p.costCur || 'YER') + '</td>' +
      '<td>' + inp('sale', 90) + '</td><td>' + xiCurSelect(i, 'saleCur', p.saleCur || 'YER') + '</td>' +
      '<td><label style="flex-direction:row;align-items:center"><input type="checkbox"' + (r.exclude ? ' checked' : '') + ' onchange="xiExclude(' + i + ',this.checked)">استبعاد</label></td></tr>' + noteRow;
  }).join('');
  var canGo = s.act > 0 && s.bad === 0;
  return '<div class="card"><h2>معاينة قبل الاستيراد</h2>' +
    '<p class="note">الملف: ' + esc(XI.fileName) + ' — الورقة: ' + esc(XI.sheetName) + ' — عدد الصفوف: ' + XI.rows.length +
    (XI.unknown && XI.unknown.length ? ' — أعمدة غير مستخدمة: ' + esc(XI.unknown.join('، ')) : '') + '</p>' +
    '<p><b>جديد:</b> ' + s.nw + ' &nbsp; <b>موجود (تحديث):</b> ' + s.up + ' &nbsp; <b>موجود (إضافة كمية):</b> ' + s.ad + ' &nbsp; <b>موجود (تجاهل):</b> ' + s.sk +
    ' &nbsp; <b style="color:var(--bad)">بأخطاء:</b> ' + s.bad + ' &nbsp; <b>مستبعد:</b> ' + s.ex + '</p>' +
    '<div class="g"><label>الصنف الموجود مسبقاً يُعامل بـ' + modeSel + '</label></div>' +
    '<p class="note">خيار الإضافة يضيف الكمية والتكلفة بالمتوسط المرجح ويُرحِّل قيداً افتتاحياً، ولا يغيّر الاسم أو الباركود أو سعر البيع. الأصناف الجديدة فقط تُنشأ برمز جديد.</p>' +
    '<div style="overflow-x:auto"><table><tr><th class="n">السطر</th><th>الحالة</th><th>الرمز</th><th>الاسم</th><th>الباركود</th><th>الكمية</th><th>الوحدة</th><th>التكلفة</th><th>عملة</th><th>سعر البيع</th><th>عملة</th><th>استبعاد</th></tr>' +
    rowsHtml + '</table></div>' +
    '<div class="g" style="margin-top:12px"><button class="p" onclick="xiCommit()"' + (canGo ? '' : ' disabled') + '>اعتماد الاستيراد (' + s.act + ' صنفاً)</button>' +
    '<button onclick="xiCancel()">إلغاء</button></div>' +
    (s.bad ? '<p class="note" style="color:var(--bad)">لا يمكن الاعتماد قبل تصحيح الصفوف الخاطئة أو استبعادها.</p>' : '') + '</div>';
}
function vExcelImport() {
  if (!can('master')) return denied('master');
  var help = XI_COLS.map(function (c) { return '<tr><td>' + esc(c.label) + '</td><td>' + esc(c.help) + '</td></tr>'; }).join('');
  return (XI_LAST ? xiResultBox(XI_LAST) : '') +
    '<div class="card"><h2>القالب</h2><p class="note">حمّل القالب واملأه ثم ارفعه. أسماء الأعمدة بالعربية أو بالإنجليزية كلتاهما مقبولة، والأعمدة ذات النجمة إلزامية.</p>' +
    '<div class="g"><button class="p" onclick="xiTemplate()">تحميل قالب Excel</button></div>' +
    '<table class="pv-kv" style="margin-top:10px">' + help + '</table></div>' +
    '<div class="card"><h2>رفع ملف Excel</h2><p class="note">يُقبل ملف .xlsx. ملف .xls القديم احفظه بصيغة .xlsx أولاً. الحد 5000 صف. لا يُستورد شيء قبل معاينته واعتماده.</p>' +
    '<div class="g"><label>اختر الملف<input type="file" accept=".xlsx" onchange="xiPickFile(this)"></label></div></div>' +
    (XI ? xiPreview() : '');
}

/* ---------- التنقل والعرض ---------- */
var VIEWS = { dashboard: vDash, items: vItems, purchases: vPurchases, sales: vSales, cash: vCash, expenses: vExpenses, close: vClose, debts: vDebts, partners: vPartners, reports: vReports, users: vUsers, backup: vBackup, excel_import: vExcelImport, settings: vSettings };
function render() {
  var vis = TABS.filter(function (t) { return t[0] === 'backup' ? me().role === 'owner' : (!t[2] || can(t[2]) || t[0] === 'users'); });
  if (!vis.some(function (t) { return t[0] === TAB; })) TAB = 'dashboard';
  $('#nav').innerHTML = vis.map(function (t) {
    return (NAV_GROUPS[t[0]] ? '<div class="grp">' + NAV_GROUPS[t[0]] + '</div>' : '') +
      '<button class="' + (TAB === t[0] ? 'p' : '') + '"' + (TAB === t[0] ? ' aria-current="page"' : '') + ' onclick="go(\'' + t[0] + '\')">' + ico(t[0]) + '<span>' + t[1] + '</span></button>';
  }).join('');
  var title = TABS.filter(function (t) { return t[0] === TAB; })[0][1];
  $('#main').innerHTML = (TAB === 'dashboard' ? '' : '<h1>' + title + '</h1>') + VIEWS[TAB]();
  if ((TAB === 'purchases' || TAB === 'sales') && document.querySelector('#lines') && !document.querySelector('#lines .ln')) {
    if (TAB === 'purchases') purchAddLine(PUR_TAB === 'piece'); else addLine(true);
  }
  var u = me(), roles = { owner: 'المالك', manager: 'مدير', accountant: 'محاسب' };
  $('#who').textContent = u.name; $('#av').textContent = u.name.charAt(0); $('#role').textContent = roles[u.role] || u.role;
  var al = stockStats().low + stockStats().out, bell = $('#bell'); bell.hidden = !al; bell.textContent = al;
  $('#tip').innerHTML = '<b>إرشاد</b><div>' + (ST.rates.length ? 'أسعار الصرف المسجلة: ' + ST.rates.length + '. أضف سعر اليوم قبل أي فاتورة بعملة أجنبية.' : 'لا توجد أسعار صرف بعد. سجّل سعراً لكل عملة وتاريخ قبل الفواتير الأجنبية.') + '</div>' +
    (can('rates') ? '<button class="p" onclick="go(\'items\')">إدخال سعر الصرف</button>' : '');
}
/* ---------- لوحة التحكم: للقراءة فقط، من بيانات الدفاتر الحالية ---------- */
function stockStats() {
  var r = { ok: 0, low: 0, out: 0, rows: [] };
  Object.keys(ST.items).forEach(function (k) {
    var q = ST.stock[k] ? ST.stock[k].qty : 0, st = q <= 0 ? 'out' : (q <= LOW_STOCK ? 'low' : 'ok');
    r[st]++; r.rows.push({ k: k, it: ST.items[k], q: q, v: ST.stock[k] ? ST.stock[k].value : 0, st: st });
  });
  return r;
}
function netSale(d) { return d.totalBase - (d.retBase || 0); }
function monthSum(type, ym, f) {
  return ST.book.docs.filter(function (d) { return d.type === type && String(d.date).slice(0, 7) === ym; })
    .reduce(function (s, d) { return s + f(d); }, 0);
}
function prevYm(ym) { var y = +ym.slice(0, 4), m = +ym.slice(5); return m === 1 ? (y - 1) + '-12' : y + '-' + String(m - 1).padStart(2, '0'); }
function chg(cur, prev) {
  if (!prev) return '<small>لا مقارنة بالشهر السابق</small>';
  var p = Math.round((cur - prev) * 100 / Math.abs(prev));
  return '<small class="' + (p >= 0 ? 'up' : 'down') + ' num">' + (p >= 0 ? '▲ ' : '▼ ') + Math.abs(p) + '% عن الشهر السابق</small>';
}
function dashRows() {
  var q = DASH.q.trim().toLowerCase(), lab = { ok: 'متوفر', low: 'منخفض', out: 'نافد' }, cls = { ok: 'ok', low: 'warn', out: 'bad' };
  var rows = stockStats().rows.filter(function (r) {
    return (DASH.f === 'all' || r.st === DASH.f) &&
      (!q || (r.it.name + ' ' + r.k + ' ' + (r.it.barcode || '')).toLowerCase().indexOf(q) >= 0);
  }).map(function (r) {
    return '<tr><td><span class="thumb">' + esc(r.it.name.charAt(0)) + '</span> ' + esc(r.it.name) + '</td><td class="n">' + esc(r.k) + '</td><td class="n">' + esc(r.it.barcode || '—') +
      '</td><td class="n">' + r.q + '</td><td class="n">' + fmtR(r.v) + '</td><td><span class="tag ' + cls[r.st] + '">' + lab[r.st] + '</span></td></tr>';
  });
  return tbl(['المنتج', 'الرمز', 'الباركود', 'المتوفر', 'قيمة المخزون (' + rU() + ')', 'الحالة'], rows, 'لا أصناف مطابقة');
}
function setDash(f) { DASH.f = f; render(); }
function dashSearch(v) { DASH.q = v; $('#dashRows').innerHTML = dashRows(); }
function globalSearch(v) { DASH.q = v; DASH.f = 'all'; go('dashboard'); }
function donut(a, b, c) {
  var t = a + b + c; if (!t) return '<p class="note">لا أصناف بعد</p>';
  var R = 40, L = 2 * Math.PI * R, off = 0, segs = [[a, '#15803D'], [b, '#D97706'], [c, '#DC2626']].map(function (x) {
    var len = x[0] / t * L, e = x[0] ? '<circle r="' + R + '" cx="60" cy="60" fill="none" stroke="' + x[1] + '" stroke-width="16" stroke-dasharray="' + len + ' ' + (L - len) + '" stroke-dashoffset="' + (-off) + '"/>' : '';
    off += len; return e; }).join('');
  return '<svg viewBox="0 0 120 120" width="130" height="130" role="img" aria-label="ملخص حالة المخزون" style="transform:rotate(-90deg)">' + segs + '</svg>';
}
function salesLine() {
  var days = [], i; for (i = 13; i >= 0; i--) { var d = new Date(); d.setDate(d.getDate() - i); days.push(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')); }
  var vals = days.map(function (dd) { return ST.book.docs.filter(function (x) { return x.type === 'sale' && x.date === dd; }).reduce(function (s, x) { return s + netSale(x); }, 0); });
  var mx = Math.max.apply(null, vals.concat([1])), pts = vals.map(function (v, j) { return Math.round(j * 280 / 13) + ',' + Math.round(70 - v / mx * 60); }).join(' ');
  return vals.some(Boolean) ? '<svg viewBox="0 0 280 80" width="100%" role="img" aria-label="مبيعات آخر 14 يوماً"><polyline points="' + pts + '" fill="none" stroke="#2563EB" stroke-width="2.5" stroke-linejoin="round"/></svg><p class="note">صافي المبيعات اليومي، آخر 14 يوماً</p>' : '<p class="note">لا مبيعات في آخر 14 يوماً</p>';
}
function topItems() {
  var m = {}, tot = 0; ST.book.docs.filter(function (d) { return d.type === 'sale'; }).forEach(function (d) {
    d.lines.forEach(function (l) { var q = l.qty - (l.retQty || 0); if (q > 0) { m[l.item] = (m[l.item] || 0) + q; tot += q; } }); });
  var rows = Object.keys(m).sort(function (a, b) { return m[b] - m[a]; }).slice(0, 4).map(function (k) {
    var pc = Math.round(m[k] * 100 / tot); return '<div>' + esc(ST.items[k] ? ST.items[k].name : k) + ' <b class="num">' + pc + '%</b><div class="bar1"><i style="width:' + pc + '%"></i></div></div>'; });
  return rows.length ? rows.join('') : '<p class="note">لا مبيعات بعد</p>';
}
function vDash() {
  var ym = todayIso().slice(0, 7), pm = prevYm(ym), S = stockStats(), ty = { sale: 'بيع', purchase: 'شراء', expense: 'مصروف', exchange: 'صرف', injection: 'إيداع رأس مال' };
  var sale = monthSum('sale', ym, netSale), saleP = monthSum('sale', pm, netSale);
  var gp = monthSum('sale', ym, function (d) { return d.grossProfitBase; }), gpP = monthSum('sale', pm, function (d) { return d.grossProfitBase; });
  var ar = ST.ledger.moves.filter(function (m) { return m.key.indexOf('AR:') === 0; }).reduce(function (s, m) { return s + m.base; }, 0);
  var recent = ST.book.docs.filter(function (d) { return ty[d.type]; }).slice(-6).reverse().map(function (d) {
    return '<tr><td>' + ty[d.type] + '</td><td class="n">' + esc(d.id) + '</td><td>' + esc(d.party || d.payee || '') + '</td><td class="n">' + esc(d.date) + '</td></tr>'; });
  var qa = [['sales', 'فاتورة بيع', 'sale'], ['purchases', 'فاتورة شراء', 'purchase'], ['expenses', 'تسجيل مصروف', 'expense'], ['cash', 'صرف عملات', 'exchange'], ['reports', 'القيود والتقارير', 'reports']]
    .filter(function (x) { return can(x[2]); }).map(function (x) { return '<button onclick="go(\'' + x[0] + '\')">' + x[1] + '</button>'; }).join('');
  var tips = [];
  if (S.out) tips.push(S.out + ' صنف نافد من المخزون.'); if (S.low) tips.push(S.low + ' صنف منخفض (' + LOW_STOCK + ' أو أقل).');
  if (!ST.rates.length) tips.push('لا توجد أسعار صرف مسجلة.'); if (!tips.length) tips.push('لا تنبيهات حالياً.');
  var chips = [['all', 'الكل'], ['ok', 'متوفر'], ['low', 'منخفض'], ['out', 'نافد']].map(function (c) { return '<button class="' + (DASH.f === c[0] ? 'p' : '') + '" onclick="setDash(\'' + c[0] + '\')">' + c[1] + '</button>'; }).join('');
  var k = function (bg, fg, sym, lab, val, extra) { return '<div class="k"><i style="background:' + bg + ';color:' + fg + '">' + sym + '</i><span><small>' + lab + '</small><b class="num">' + val + '</b>' + extra + '</span></div>'; };
  return '<h1>مرحباً، ' + esc(me().name) + '</h1>' + repViewSel() + '<p class="note" style="margin-top:-8px;margin-bottom:14px">ملخص النشاط حتى ' + todayIso() + ' · القيم بالريال ال' + rU() + '</p>' +
    '<div class="kpi">' + k('#E6EEFF', '#1D4ED8', '↗', 'صافي مبيعات الشهر', fmtR(sale), chg(sale, saleP)) +
    k('#DCFCE7', '#15803D', '＋', 'مجمل ربح الشهر', fmtR(gp), chg(gp, gpP)) +
    k('#FEF3C7', '#B45309', '▣', 'قيمة المخزون', fmtR(ERP.accountBal(ST.book, 'inventory')), '<small>' + Object.keys(ST.items).length + ' صنف</small>') +
    k('#FEE2E2', '#B91C1C', '⇄', 'ذمم العملاء المفتوحة', fmtR(ar), '<small>مجموع الأرصدة المستحقة</small>') + '</div>' +
    '<div class="dash"><div>' +
    '<div class="card"><h2>المنتجات والمخزون</h2><div class="chips">' + chips + '</div>' +
    '<div class="g" style="margin-bottom:10px"><input type="search" placeholder="بحث داخل الجدول..." value="' + esc(DASH.q) + '" oninput="dashSearch(this.value)" style="width:260px"></div>' +
    '<div id="dashRows">' + dashRows() + '</div></div>' +
    '<div class="split"><div class="card"><h2>ملخص حالة المخزون</h2><div class="g" style="align-items:center">' + donut(S.ok, S.low, S.out) +
    '<div>' + [['ok', 'متوفر', S.ok], ['warn', 'منخفض', S.low], ['bad', 'نافد', S.out]].map(function (x) {
      return '<div><span class="tag ' + x[0] + '">' + x[1] + '</span> <b class="num">' + x[2] + '</b> <small class="num">(' + Math.round(x[2] * 100 / ((S.ok + S.low + S.out) || 1)) + '%)</small></div>'; }).join('') + '</div></div></div>' +
    '<div class="card"><h2>أحدث النشاطات</h2>' + tbl(['العملية', 'الرقم', 'الطرف', 'التاريخ'], recent, 'لا نشاط بعد') + '</div></div>' +
    '</div><div>' +
    '<div class="card"><h2>إجراءات سريعة</h2><div class="qa2">' + (qa || '<p class="note">لا إجراءات متاحة لصلاحياتك</p>') + '</div></div>' +
    '<div class="card"><h2>أداء المبيعات</h2>' + salesLine() + '</div>' +
    '<div class="card"><h2>أبرز الأصناف مبيعاً</h2>' + topItems() + '</div>' +
    '<div class="card"><h2>تنبيهات وتحسين الأداء</h2>' + tips.map(function (t) { return '<p class="note">' + t + '</p>'; }).join('') + '</div>' +
    '</div></div>';
}
function quickMenu() {
  var old = document.querySelector('.menu'); if (old) { old.remove(); return; }
  var items = [['sales', 'فاتورة بيع', 'sale'], ['purchases', 'فاتورة شراء', 'purchase'], ['expenses', 'قيد مصروف', 'expense'], ['cash', 'صرف عملات', 'exchange']].filter(function (x) { return can(x[2]); });
  var m = document.createElement('div'); m.className = 'menu';
  m.innerHTML = items.length ? items.map(function (x) { return '<button onclick="go(\'' + x[0] + '\')">' + x[1] + '</button>'; }).join('') : '<p class="note" style="padding:6px">لا إجراءات متاحة لصلاحياتك</p>';
  document.querySelector('.qa').appendChild(m);
}
document.addEventListener('click', function (e) { var m = document.querySelector('.menu'); if (m && !e.target.closest('.qa')) m.remove(); else if (m && e.target.closest('.menu button')) m.remove(); });
function go(t) { TAB = t; render(); window.scrollTo(0, 0); }
window.addEventListener('DOMContentLoaded', function () { ST = load(); render(); });


/* ================= إضافة: المعاينة الحية والطباعة وحفظ PDF =================
   إضافة فقط: لا تغيّر أي دالة أصلية، بل تغلّف عرض التقارير والمبيعات والمشتريات. */
var PV = { open: false, kind: 'report', docId: '', type: '' };
function pvReportBody() {
  switch (REP.kind) {
    case 'pur': return periodReport('purchase');
    case 'sal': return periodReport('sale');
    case 'saletype': return saleTypeReport();
    case 'pl': return plReport();
    case 'cogs': return cogsReport();
    case 'stock': return stockReport();
    case 'ar': return balancesReport('AR');
    case 'ap': return balancesReport('AP');
    case 'aging': return agingReport('AR') + '<h3>أعمار الموردين</h3>' + agingReport('AP');
    case 'partners': return partnersReport();
    case 'capital': return capitalReport();
    case 'curbal': return curbalReport();
    case 'cashmove': return cashmoveReport();
    case 'cashflow': return cashflowReport();
    case 'journal': return journalReport();
    case 'corr': return correctionsReport();
  }
  return '';
}
function pvLogoSvg() { return '<svg viewBox="0 0 120 120" role="img" aria-label="شعار البيت الراقي"><defs><linearGradient id="pvlg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2563EB"/><stop offset="1" stop-color="#1D4ED8"/></linearGradient></defs><rect width="120" height="120" rx="30" fill="url(#pvlg)"/><polyline points="24,48 60,20 96,48" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/><path d="M46 54 q-6 -7 0 -13 M60 52 q-6 -7 0 -14 M74 54 q-6 -7 0 -13" fill="none" stroke="#F59E0B" stroke-width="4.5" stroke-linecap="round"/><rect x="54" y="58" width="12" height="6" rx="3" fill="#fff"/><rect x="24" y="64" width="72" height="8" rx="4" fill="#fff"/><path d="M30 74 H90 V76 Q90 97 68 97 H52 Q30 97 30 76 Z" fill="#fff"/><rect x="15" y="72" width="11" height="7" rx="3.5" fill="#fff"/><rect x="94" y="72" width="11" height="7" rx="3.5" fill="#fff"/><circle cx="60" cy="109" r="6" fill="#F59E0B"/></svg>'; }
function pvTime(iso) { return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); }
function pvReportSheet() {
  var t = REPORTS.filter(function (r) { return r[0] === REP.kind; })[0];
  var per = (REP.from || REP.to) ? 'الفترة: من ' + esc(REP.from || 'البداية') + ' إلى ' + esc(REP.to || todayIso()) : 'الفترة: كل التواريخ';
  var cur = REP.cur ? ' · العملة: ' + esc(REP.cur) : '';
  return pvSheetHead(t ? t[1].replace(/^\d+\.\s*/, '') : 'تقرير', per + cur) + '<div class="pv-body">' + pvReportBody() + '</div>' +
    pvFoot(PV.ref);
}
function pvInvoiceSheet() {
  var d = ST.book.docs.filter(function (x) { return x.id === PV.docId; })[0];
  if (!d) return '<p class="note">الفاتورة غير موجودة</p>';
  var isSale = d.type === 'sale';
  var S = isSale ? ERP.invoiceStatuses(ST.book, ST.ledger)[d.id] : null;
  var cur = d.currency;
  var sarCol = !!PV.internal && isSale && cur === 'YER' && rateOnDate('SAR', d.date) > 0;
  var rows = d.lines.map(function (l, i) {
    var it = ST.items[l.item];
    var unit = l.qty ? Math.round(l.netMinor / l.qty) : l.netMinor;
    return '<tr><td class="n">' + (i + 1) + '</td><td>' + esc(it ? it.name : l.item) + '</td><td class="n">' + esc(l.qty) +
      '</td><td class="n">' + fmt(unit, cur) + '</td><td class="n">' + fmt(l.netMinor, cur) + '</td>' +
      (sarCol ? '<td class="n">' + fmtSar(l.netMinor, d.date) + '</td>' : '') + '</tr>';
  }).join('');
  var sub0 = d.subMinor != null ? d.subMinor : d.netMinor;
  var disc = sub0 - d.netMinor;
  var pay = !isSale
    ? '<tr><td>المدفوع (' + esc(cur) + ')</td><td class="n">' + fmt(d.paidMinor || 0, cur) + '</td></tr>' +
      '<tr><td>المتبقي (' + esc(cur) + ')</td><td class="n">' + fmt(d.restMinor || 0, cur) + '</td></tr>'
    : (S.saleType === 'cash'
      ? '<tr><td>المدفوع نقداً (' + esc(cur) + ')</td><td class="n">' + fmt(d.paidMinor || 0, cur) + '</td></tr>'
      : '<tr><td>المدفوع مقدماً (' + esc(cur) + ')</td><td class="n">' + fmt(S.advanceMinor, cur) + '</td></tr>' +
        (S.settledMinor ? '<tr><td>المسدَّد لاحقاً (' + esc(cur) + ')</td><td class="n">' + fmt(S.settledMinor, cur) + '</td></tr>' : '') +
        (S.reducedMinor ? '<tr><td>المرتجع أو المخفّض (' + esc(cur) + ')</td><td class="n">' + fmt(S.reducedMinor, cur) + '</td></tr>' : '') +
        '<tr><td><b>المتبقي الحالي (' + esc(cur) + ')</b></td><td class="n"><b>' + fmt(S.remainingMinor, cur) + '</b></td></tr>');
  var sum = '<table class="pv-sum">' +
    '<tr><td>الإجمالي قبل الخصم (' + esc(cur) + ')</td><td class="n">' + fmt(sub0, cur) + '</td></tr>' +
    (disc > 0 ? '<tr><td>الخصم (' + esc(cur) + ')</td><td class="n">- ' + fmt(disc, cur) + '</td></tr>' : '') +
    '<tr><td><b>الإجمالي النهائي (' + esc(cur) + ')</b></td><td class="n"><b>' + fmt(d.netMinor, cur) + '</b></td></tr>' +
    pay +
    (sarCol ? '<tr><td>المعادل بالريال السعودي (تقريبي)</td><td class="n">' + fmtSar(d.totalBase, d.date) + ' SAR</td></tr>' : '') +
    '</table>';
  var sub = (isSale ? 'العميل: ' : 'المورد: ') + esc(d.party) + '<br>التاريخ: ' + esc(d.date) +
    (d.at ? ' · الوقت: ' + esc(pvTime(d.at)) : '') + ' · العملة: ' + esc(cur) +
    (isSale ? '<br>نوع الفاتورة: <b>' + (S.saleType === 'cash' ? 'نقدية' : 'آجلة') + '</b> · حالة السداد: <b>' +
      SALE_STATUS_TXT[S.status][0] + '</b>' : '') +
    (PV.copy ? '<div class="pv-copy">نسخة مكررة</div>' : '') +
    (PV.internal ? '<div class="pv-copy">نسخة داخلية للإدارة، لا تُعطى للزبون</div>' : '');
  return pvSheetHead((isSale ? 'فاتورة بيع ' : 'فاتورة شراء ') + d.id, sub) +
    '<div class="pv-body"><table><thead><tr><th class="n">#</th><th>الصنف</th><th class="n">الكمية</th>' +
    '<th class="n">سعر الوحدة<span class="pv-cur-lbl"> (' + esc(cur) + ')</span></th><th class="n">المبلغ<span class="pv-cur-lbl"> (' + esc(cur) + ')</span></th>' + (sarCol ? '<th class="n">المعادل SAR (تقريبي)</th>' : '') + '</tr></thead><tbody>' + rows + '</tbody></table>' + sum + '</div>' +
    '<div class="pv-thanks">شكراً لتعاملكم معنا</div>' +
    pvFoot(d.id);
}
function pvStatementSheet() {
  var kind = DEBT.kind, party = DEBT.party;
  if (!party) return '<p>لم يتم اختيار حساب.</p>';
  var key = kind + ':' + party;
  var rows = ERP.statement(ST.ledger, key).map(function (r, i) {
    return '<tr><td class="n">' + (i + 1) + '</td><td class="n">' + esc(r.date) + '</td><td class="n">' + esc(r.ref) +
      '</td><td class="n">' + esc(r.currency) + '</td><td class="n">' +
      (r.amount < 0 ? '−' : '+') + fmt(Math.abs(r.amount), r.currency) + '</td><td class="n">' +
      fmt(r.balanceAfter, r.currency) + '</td></tr>';
  }).join('');
  var balances = ['YER','SAR','USD','OMR','AED'].map(function (c) {
    var b = ERP.balance(ST.ledger, key, c);
    return b ? '<tr><td>' + c + '</td><td class="n">' + fmt(b, c) + '</td></tr>' : '';
  }).join('');
  return pvSheetHead('كشف حساب ' + (kind === 'AR' ? 'عميل' : 'مورد'), 'الطرف: ' + esc(party) + ' · تاريخ الطباعة: ' + todayIso()) +
    '<div class="pv-body"><h3>الرصيد حسب العملة</h3><table><thead><tr><th>العملة</th><th class="n">الرصيد المتبقي</th></tr></thead><tbody>' +
    (balances || '<tr><td colspan="2">لا يوجد رصيد</td></tr>') + '</tbody></table><h3>الحركات</h3>' +
    '<table><thead><tr><th class="n">#</th><th class="n">التاريخ</th><th class="n">المرجع</th><th class="n">العملة</th><th class="n">الحركة</th><th class="n">الرصيد بعدها</th></tr></thead><tbody>' +
    (rows || '<tr><td colspan="6">لا توجد حركات</td></tr>') + '</tbody></table></div>' +
    pvFoot(PV.ref);
}
/* ================= الطباعة الموحّدة =================
   كل مستند أو كشف أو صفحة جدول تمر عبر نافذة المعاينة نفسها:
   رأس بشعار المحل واسمه ومعلوماته، وتذييل برقم الطباعة والتاريخ والمستخدم،
   وأزرار التحكم والقوائم تُخفى عند الطباعة. */
function shopInfo() { return Object.assign({}, DEFAULT_SHOP, (ST && ST.shop) || {}); }
function pvContactText(s) {
  var p = [];
  if (s.address) p.push(s.address);
  if (s.phone) p.push('هاتف: ' + s.phone);
  if (s.taxNo) p.push('الرقم الضريبي: ' + s.taxNo);
  return p.join(' · ');
}
function pvRefNo(prefix) {
  var d = new Date(), z = function (n) { return String(n).padStart(2, '0'); };
  return prefix + '-' + todayIso().replace(/-/g, '') + '-' + z(d.getHours()) + z(d.getMinutes()) + z(d.getSeconds());
}
function pvCssStr(s) { return String(s).replace(/[\\"]/g, '\\$&').replace(/[\r\n]+/g, ' '); }
function pvLogo() {
  var s = shopInfo();
  return s.logo ? '<img class="pv-logo-img" src="' + esc(s.logo) + '" alt="شعار ' + esc(s.name) + '">' : pvLogoSvg();
}
function pvSheetHead(title, sub) {
  var s = shopInfo(), contact = pvContactText(s);
  return '<div class="pv-head"><div class="pv-brand">' + pvLogo() + '<div><b>' + esc(s.name) + '</b>' +
    (s.tagline ? '<small>' + esc(s.tagline) + '</small>' : '') + (contact ? '<small>' + esc(contact) + '</small>' : '') +
    '</div></div><div class="pv-t"><h2>' + esc(title) + '</h2>' +
    (sub ? '<div class="pv-sub">' + sub + '</div>' : '') + '</div></div>';
}
function pvFoot(docNo) {
  var s = shopInfo(), contact = pvContactText(s);
  return '<div class="pv-foot"><div><b>' + esc(s.name) + '</b>' + (contact ? ' · ' + esc(contact) : '') + '</div>' +
    '<div>' + (docNo ? 'رقم المستند: ' + esc(docNo) + ' · ' : '') + 'تاريخ الطباعة: ' + todayIso() + ' ' +
    pvTime(new Date().toISOString()) + ' · بواسطة: ' + esc(me().name) + '</div></div>';
}
function pvViewSheet() {
  return pvSheetHead(PV.title || 'مستند', 'تاريخ الطباعة: ' + todayIso() + ' · رقم الطباعة: ' + esc(PV.ref)) +
    '<div class="pv-body pv-view">' + (PV.html || '<p class="note">لا يوجد محتوى</p>') + '</div>' + pvFoot(PV.ref);
}
function pvKv(rows) {
  return '<table class="pv-kv">' + rows.map(function (r) { return '<tr><th>' + r[0] + '</th><td>' + r[1] + '</td></tr>'; }).join('') + '</table>';
}
function pvDocSheet() {
  var d = ST.book.docs.filter(function (x) { return x.id === PV.docId; })[0];
  if (!d) return '<p class="note">المستند غير موجود</p>';
  var sign = '<div class="pv-sign"><div>توقيع المستلم</div><div>توقيع المعتمد</div></div>';
  if (d.type === 'expense') {
    var cur = d.currency;
    var rows = [['رقم السند', esc(d.id)], ['التاريخ', esc(d.date)], ['البند', esc(d.category)],
      ['المستفيد / الجهة', esc(d.payee || '—')], ['المبلغ', esc(fmt(d.amountMinor, cur)) + ' ' + esc(cur)]];
    rows.push(['طريقة الدفع', d.paidNow ? 'نقداً من الصندوق' : 'على الحساب (ذمة)']);
    return pvSheetHead('سند صرف مصروف', 'رقم السند: ' + esc(d.id) + ' · التاريخ: ' + esc(d.date)) +
      '<div class="pv-body">' + pvKv(rows) + '</div>' + sign + pvFoot(d.id);
  }
  if (d.type === 'exchange') {
    return pvSheetHead('إيصال صرف عملة', 'رقم العملية: ' + esc(d.id) + ' · التاريخ: ' + esc(d.date)) +
      '<div class="pv-body">' + pvKv([
        ['رقم العملية', esc(d.id)], ['التاريخ', esc(d.date)],
        ['العملة المُباعة', esc(d.sell.cur) + ' ' + esc(fmt(d.sell.minor, d.sell.cur))],
        ['العملة المشتراة', esc(d.buy.cur) + ' ' + esc(fmt(d.buy.minor, d.buy.cur))]
      ]) + '</div>' + sign + pvFoot(d.id);
  }
  return '<p class="note">هذا النوع من المستندات غير مدعوم للطباعة</p>';
}
function pvSheetHtml() {
  switch (PV.kind) {
    case 'invoice': return pvInvoiceSheet();
    case 'labels': return pvLabelsSheet();
    case 'statement': return pvStatementSheet();
    case 'view': return pvViewSheet();
    case 'doc': return pvDocSheet();
    case 'movement': return pvMovementSheet();
    case 'debts': return pvDebtsSheet();
  }
  return pvReportSheet();
}
function pvEffPaper() { var p = PV.paper || 'a4'; return (p === '80' && PV.kind !== 'invoice') ? 'a4' : p; }
function pvPaperSel() {
  var p = pvEffPaper();
  return '<label>حجم الورق<select onchange="pvSetPaper(this.value)">' +
    '<option value="a4"' + (p === 'a4' ? ' selected' : '') + '>A4 عمودي</option>' +
    '<option value="a4l"' + (p === 'a4l' ? ' selected' : '') + '>A4 أفقي (للجداول العريضة)</option>' +
    (PV.kind === 'invoice' ? '<option value="80"' + (p === '80' ? ' selected' : '') + '>طابعة حرارية 80مم</option>' : '') +
    '</select></label>';
}
function pvTools() {
  if (PV.kind === 'labels') return labelTools();
  var note = {
    statement: 'كشف الحساب يعرض الحركات والأرصدة المسجلة لهذا الطرف دون إنشاء أي قيد جديد.',
    view: 'تُطبع الصفحة كما تظهر الآن بالبيانات الحالية، دون أزرار أو قوائم.',
    doc: 'يُطبع السند من بياناته المسجلة دون أي تعديل.'
  }[PV.kind] || '';
  var dates = '';
  if (PV.kind === 'report') {
    var curOpts = '<option value="">كل العملات</option>' + ['YER', 'SAR', 'USD', 'OMR', 'AED'].map(function (c) {
      return '<option' + (REP.cur === c ? ' selected' : '') + '>' + c + '</option>';
    }).join('');
    dates = '<label>من<input type="date" value="' + esc(REP.from) + '" oninput="REP.from=this.value;pvRefresh()"></label>' +
      '<label>إلى<input type="date" value="' + esc(REP.to) + '" oninput="REP.to=this.value;pvRefresh()"></label>' +
      '<label>العملة<select onchange="REP.cur=this.value;pvRefresh()">' + curOpts + '</select></label>';
  }
  var pd = ST.book.docs.filter(function (x) { return x.id === PV.docId; })[0];
  var internal = (PV.kind === 'invoice' && pd && pd.type === 'sale') ?
    '<label style="flex-direction:row;align-items:center"><input type="checkbox"' + (PV.internal ? ' checked' : '') + ' onchange="PV.internal=this.checked;pvRefresh()"> نسخة داخلية (معادل SAR، لا تُعطى للزبون)</label>' : '';
  return (note ? '<p class="note">' + note + '</p>' : '') + '<div class="g">' + dates + internal + pvPaperSel() + '</div>' +
    '<p class="note">للطباعة من الهاتف أو الكمبيوتر: اضغط «طباعة» ثم اختر الطابعة، أو «حفظ PDF» لحفظه ملفاً.</p>';
}
function pvRefresh() { var s = document.getElementById('pvSheet'); if (s) s.innerHTML = pvSheetHtml(); }
function pvDraw() {
  var m = document.getElementById('pvModal');
  if (!PV.open) { if (m) m.remove(); document.body.classList.remove('pv-on'); pvApplyPaper(); return; }
  if (!m) { m = document.createElement('div'); m.id = 'pvModal'; document.body.appendChild(m); }
  m.innerHTML = '<div class="pv-box"><div class="pv-tools"><div class="pv-btns">' +
    '<button class="p" onclick="pvPrint()">طباعة</button>' +
    '<button class="p" onclick="pvPdf()">حفظ PDF</button>' +
    (PV.kind === 'invoice' ? '<button onclick="pvPrintCopy()">طباعة نسخة مكررة</button>' : '') +
    '<button onclick="pvClose()">إغلاق</button></div>' + pvTools() + '</div>' +
    '<div class="pv-paper" id="pvSheet">' + pvSheetHtml() + '</div></div>';
  document.body.classList.add('pv-on');
  pvApplyPaper();
}
function pvOpen(state) {
  var keep = state.kind === 'invoice' && PV.paper === '80' ? '80' : 'a4';
  PV = Object.assign({ kind: 'report', docId: '', title: '', html: '', ref: '', copy: false, paper: keep }, state, { open: true });
  pvDraw();
}
function pvShowReport() { if (!can('reports')) return; pvOpen({ kind: 'report', ref: pvRefNo('RPT') }); }
function printInvoice(id) { pvOpen({ kind: 'invoice', docId: id }); }
function printDebtStatement() { pvOpen({ kind: 'statement', ref: pvRefNo('STM') }); }
function printDoc(type, id) { pvOpen({ kind: 'doc', docId: id, ref: id, docType: type }); }
function tabTitle() { var t = TABS.filter(function (x) { return x[0] === TAB; })[0]; return t ? t[1] : 'مستند'; }
/* نسخة قراءة فقط من الصفحة الحالية: تُزال منها الأزرار والنماذج وعناصر التحكم */
function pvClean(html) {
  var box = document.createElement('div');
  box.innerHTML = html;
  box.querySelectorAll('h1,form,button,input,select,textarea,script,style,nav,.no-print,.pv-bar,.chips,.ln,#toast').forEach(function (n) { n.remove(); });
  /* بطاقة لم يبقَ فيها إلا عنوانها (مثل «إجراءات سريعة» بعد حذف أزرارها) لا تُطبع */
  box.querySelectorAll('.card').forEach(function (c) {
    var h = c.querySelector('h2,h3'), rest = c.textContent.replace(h ? h.textContent : '', '').trim();
    if (!rest && !c.querySelector('table,svg,img')) c.remove();
  });
  return box.innerHTML;
}
function pvClose() { PV.open = false; pvDraw(); }
function pvPrint() { window.print(); }
function pvApplyPaper() {
  var p = PV.open ? pvEffPaper() : 'a4';
  var lbl = !!PV.open && PV.kind === 'labels';
  document.body.classList.toggle('pv-80', p === '80' && !lbl);
  document.body.classList.toggle('pv-lbl', lbl);
  var st = document.getElementById('pvPage');
  if (!st) { st = document.createElement('style'); st.id = 'pvPage'; document.head.appendChild(st); }
  if (lbl) { st.textContent = lblPageCss(); return; }
  if (p === '80') { st.textContent = '@page{size:80mm 250mm;margin:3mm}'; return; }
  var s = shopInfo(), land = p === 'a4l';
  var label = pvCssStr(s.name + (s.phone ? ' · ' + s.phone : ''));
  st.textContent = '@page{size:' + (land ? 'A4 landscape' : 'A4') + ';margin:' + (land ? '12mm 12mm 14mm' : '14mm 12mm 16mm') + ';' +
    '@bottom-left{content:"' + label + '";font-size:9px;color:#555}' +
    '@bottom-right{content:"صفحة " counter(page) " من " counter(pages);font-size:9px;color:#555}}';
}
function pvSetPaper(p) { PV.paper = p === '80' ? '80' : (p === 'a4l' ? 'a4l' : 'a4'); pvDraw(); }
function pvPrintCopy() { PV.copy = true; pvRefresh(); window.print(); PV.copy = false; pvRefresh(); }
function pvPdf() { toast('في نافذة الطباعة اختر الوجهة «حفظ بصيغة PDF» ثم احفظ.'); setTimeout(function () { window.print(); }, 400); }
document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && PV.open) pvClose(); });

/* إعداد بيانات المحل وشعاره (للمالك فقط) */
function vShopCard() {
  var s = shopInfo();
  if (me().role !== 'owner') {
    return '<div class="card"><h2>بيانات المحل في المستندات</h2><p class="note">يعدّلها المالك فقط. تظهر في رأس وتذييل كل مستند مطبوع.</p></div>';
  }
  return '<div class="card"><h2>بيانات المحل في المستندات المطبوعة</h2>' +
    '<p class="note">تظهر في رأس وتذييل الفواتير والتقارير وكشوف الحساب والسندات. الحقل الفارغ لا يُطبع، ولا يُضاف أي عنوان أو رقم افتراضي.</p>' +
    '<form class="g" onsubmit="return saveShop(this)">' +
    '<label>اسم المحل<input name="n" required value="' + esc(s.name) + '"></label>' +
    '<label>وصف مختصر<input name="t" value="' + esc(s.tagline) + '"></label>' +
    '<label>العنوان<input name="a" value="' + esc(s.address) + '"></label>' +
    '<label>الهاتف<input name="p" inputmode="tel" value="' + esc(s.phone) + '"></label>' +
    '<label>الرقم الضريبي (اختياري)<input name="x" value="' + esc(s.taxNo) + '"></label>' +
    '<button class="p">حفظ بيانات المحل</button></form>' +
    '<div class="g" style="margin-top:12px"><label>شعار المحل (PNG أو JPG أو SVG، أقل من 300 كيلوبايت)<input type="file" accept="image/png,image/jpeg,image/svg+xml" onchange="saveShopLogo(this)"></label>' +
    (s.logo ? '<button class="x" type="button" onclick="removeShopLogo()">إزالة الشعار المرفوع</button>' : '') + '</div>' +
    '<p class="note">إن لم يُرفع شعار، يُستخدم الشعار الافتراضي للنظام.</p></div>';
}
function saveShop(f) {
  if (me().role !== 'owner') { toast('يعدّل المالك فقط بيانات المحل', true); return false; }
  var n = f.n.value.trim();
  if (!n) { toast('اسم المحل مطلوب', true); return false; }
  ST.shop = Object.assign({}, shopInfo(), { name: n, tagline: f.t.value.trim(), address: f.a.value.trim(), phone: f.p.value.trim(), taxNo: f.x.value.trim() });
  audit('تعديل بيانات المحل', '', 'تم');
  save(); render(); toast('تم حفظ بيانات المحل');
  return false;
}
function saveShopLogo(input) {
  var file = input.files && input.files[0];
  if (!file) return;
  if (me().role !== 'owner') { toast('يرفع المالك الشعار فقط', true); input.value = ''; return; }
  if (file.size > 300 * 1024) { toast('حجم الشعار أكبر من 300 كيلوبايت', true); input.value = ''; return; }
  var r = new FileReader();
  r.onload = function () {
    ST.shop = Object.assign({}, shopInfo(), { logo: r.result });
    audit('تعديل شعار المحل', '', 'تم'); save(); render(); toast('تم حفظ شعار المحل');
  };
  r.onerror = function () { toast('تعذّر قراءة الملف', true); };
  r.readAsDataURL(file);
}
function removeShopLogo() {
  ST.shop = Object.assign({}, shopInfo(), { logo: '' });
  audit('إزالة شعار المحل', '', 'تم'); save(); render(); toast('تمت إزالة الشعار المرفوع');
}

(function () {
  var origReports = VIEWS.reports, origSales = VIEWS.sales, origPurchases = VIEWS.purchases;
  VIEWS.reports = function () {
    var h = origReports();
    if (!can('reports')) return h;
    var bar = '<div class="card pv-bar no-print"><b>معاينة حية للتقرير المحدد</b><span class="note">اضبط الفترة وشاهد التقرير كما سيُطبع</span>' +
      '<button class="p" onclick="pvShowReport()">معاينة وطباعة / PDF</button></div>';
    var i = h.indexOf('<div class="card"><h2>ميزان المراجعة</h2>');
    return i < 0 ? bar + h : h.slice(0, i) + h.slice(i) + bar;
  };
  function withPrint(orig, type) {
    return function () {
      var h = orig();
      setOf(type).forEach(function (d) {
        var cell = '<td class="n">' + esc(d.id) + '</td>';
        h = h.replace(cell, '<td class="n">' + esc(d.id) + ' <button class="pb" onclick="printInvoice(\'' + esc(d.id) + '\')">طباعة</button></td>');
      });
      return h;
    };
  }
  VIEWS.sales = withPrint(origSales, 'sale');
  VIEWS.purchases = withPrint(origPurchases, 'purchase');
})();
pvApplyPaper();
