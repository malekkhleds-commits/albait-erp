'use strict';
// خادم HTTP بلا اعتماديات خارجية. كل كتابة: قفل قاعدة البيانات، تحميل، تطبيق النواة، كتابة الفرق، تدقيق، ثم تأكيد.
const http = require('http');
const crypto = require('crypto');
const { loadState, persist, ERP } = require('./store.js');
const auth = require('./auth.js');
const rbac = require('./rbac.js');
const { OPS } = require('./ops.js');
const backup = require('./backup.js');

const MAX_BODY = 1024 * 1024;
const BACKUP_MAX = 200 * 1024 * 1024; // ملف النسخة يكبر مع البيانات
const COOKIE = 'albait_sid';

function send(res, status, obj, extraHeaders) {
  const body = JSON.stringify(obj);
  res.writeHead(status, Object.assign({
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  }, extraHeaders || {}));
  res.end(body);
}

function readJson(req, max = MAX_BODY) {
  return new Promise((resolve, reject) => {
    if (!/^application\/json/.test(req.headers['content-type'] || '')) return reject(httpErr(415, 'يلزم Content-Type: application/json'));
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > max) { reject(httpErr(413, 'الطلب أكبر من الحد المسموح')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); }
      catch (e) { reject(httpErr(400, 'JSON غير صالح')); }
    });
    req.on('error', reject);
  });
}
function httpErr(status, msg) { const e = new Error(msg); e.status = status; return e; }

const COST_KEYS = new Set(['costBase', 'cogsBase', 'grossProfitBase', 'retCost', 'profitBase', 'lossBase', 'gainBase', 'unitCost', 'partnerProfitBase', 'partnerLossBase']);
const COST_ACCOUNTS = new Set(['inventory', 'cogs', 'profit_allocation', 'stocktake_loss']);

/** صيغة YYYY-MM-DD لتاريخ حقيقي (يرفض 2026-02-30 وما شابه). */
function validIsoDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** التكلفة والأرباح تُقرأ بصلاحية التقارير (والمالك دائماً)، وهي الصلاحية نفسها التي تُظهرها الواجهة. */
function canSeeCostOnServer(db, user) {
  // الأرباح والتكاليف للمالك فقط (قرار معتمد). لا تكفي صلاحية reports لكشفها.
  return user.role === 'owner';
}

function stripCostFields(obj) {
  const out = {};
  for (const k of Object.keys(obj)) {
    if (COST_KEYS.has(k)) continue;
    const v = obj[k];
    out[k] = Array.isArray(v) ? v.map((x) => (x && typeof x === 'object' ? stripCostFields(x) : x)) : v;
  }
  return out;
}

/** عرض بلا تكلفة: كميات المخزون بلا قيمة، وسطور المخزون وتكلفة البضاعة محذوفة من القيود، وبلا شروط الشراكة. */
function costFreeView(full) {
  const stock = {};
  for (const k of Object.keys(full.stock)) stock[k] = { qty: full.stock[k].qty };
  const entries = full.entries
    .map((e) => ({ ...e, lines: e.lines.filter((l) => !COST_ACCOUNTS.has(l.account)) }))
    .filter((e) => e.lines.length > 0);
  const docs = full.docs.map(stripCostFields);
  const contracts = full.contracts.map((c) => {
    const { profitPct, partnerLossPct, ...rest } = c;
    return rest;
  });
  const warehouseStocks = {};
  for (const wid of Object.keys(full.warehouseStocks || {})) {
    warehouseStocks[wid] = {};
    for (const it of Object.keys(full.warehouseStocks[wid])) {
      warehouseStocks[wid][it] = { qty: full.warehouseStocks[wid][it].qty };
    }
  }
  return {
    stock, entries, docs, contracts,
    warehouseStocks,
    warehouses: (full.warehouses || []).map(stripCostFields),
    warehouseRequests: (full.warehouseRequests || []).map(stripCostFields),
    transfers: (full.transfers || []).map(stripCostFields),
    stocktakes: (full.stocktakes || []).map(stripCostFields),
  };
}

function createApp({ db: initialDb, dbPath = null, now = () => Date.now(), iters = 600000 }) {
  // المقبض الحالي للقاعدة. يتغير بعد الاستعادة فقط، وكل الوصول يمر عبر D.
  const state = { cur: initialDb };
  const D = { prepare: (s) => state.cur.prepare(s), exec: (s) => state.cur.exec(s) };
  const secret = D.prepare("SELECT v FROM meta WHERE k = 'secret'").get();
  if (!secret) throw new Error('قاعدة البيانات غير مهيأة: شغّل init أولاً');
  let sKey = secret.v;

  function audit(action, ref, status, user, detail) {
    D.prepare('INSERT INTO audit_log (at, uid, user_name, action, ref, status, detail) VALUES (?,?,?,?,?,?,?)')
      .run(new Date(now()).toISOString(), user ? user.id : null, user ? user.name : null, action, ref || '', status, detail || '');
  }
  function currentUser(req) {
    const tok = auth.cookieOf(req, COOKIE);
    if (!tok) return null;
    const s = auth.sessionUser(D, { token: tok, now: now(), secret: sKey });
    return s ? { ...s.user, _sid: s.sid } : null;
  }
  // تنفيذ كتابة داخل معاملة واحدة مع قفل كامل لقاعدة البيانات
  function writeTx(fn) {
    D.exec('BEGIN IMMEDIATE');
    try {
      const out = fn();
      D.exec('COMMIT');
      return out;
    } catch (e) {
      try { D.exec('ROLLBACK'); } catch (_) { /* لا شيء يُتراجع */ }
      throw e;
    }
  }
  function errStatus(e) {
    if (e.status) return e.status;
    if (e.code === 'ERP_RULE') return 422;
    if (/append-only|CHECK constraint|UNIQUE constraint|FOREIGN KEY/i.test(e.message)) return 422;
    return 500;
  }
  function errMsg(e) {
    if (e.status || e.code === 'ERP_RULE') return e.message;
    if (/append-only/.test(e.message)) return 'محاولة تعديل سجل مالي مرفوضة';
    if (/UNIQUE|CHECK|FOREIGN/.test(e.message)) return 'البيانات تخالف قيد قاعدة البيانات';
    return 'خطأ داخلي. لم يُحفظ شيء';
  }

  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://x');
      const p = url.pathname;
      const m = req.method;

      if (m === 'POST' && p === '/api/login') {
        const body = await readJson(req);
        const r = auth.login(D, { id: body.id, password: body.password, now: now(), iters, secret: sKey });
        if (!r.ok) {
          audit('دخول', body.id || '', 'مرفوضة', null, r.error);
          return send(res, r.status, { error: r.error }, r.retryAfterMs ? { 'Retry-After': String(Math.ceil(r.retryAfterMs / 1000)) } : {});
        }
        audit('دخول', r.user.id, 'معتمدة', r.user, '');
        return send(res, 200, { user: r.user }, {
          'Set-Cookie': `${COOKIE}=${r.token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${auth.SESSION_MS / 1000}` + (process.env.ALBAIT_HTTPS === '1' ? '; Secure' : ''),
        });
      }
      if (m === 'POST' && p === '/api/logout') {
        const u = currentUser(req);
        if (u) auth.logout(D, u._sid);
        return send(res, 200, { ok: true }, { 'Set-Cookie': `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0` });
      }

      if (m === 'GET' && (p === '/' || p === '/index.html')) {
        const html = require('fs').readFileSync(require('path').join(__dirname, '..', 'app', 'index.html'));
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
          'X-Frame-Options': 'DENY',
          'Referrer-Policy': 'no-referrer',
          'Content-Security-Policy': "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'",
        });
        return res.end(html);
      }

      const user = currentUser(req);
      if (!user) return send(res, 401, { error: 'يلزم تسجيل الدخول' });

      if (m === 'GET' && p === '/api/me') return send(res, 200, { user: { id: user.id, name: user.name, role: user.role } });

      if (m === 'GET' && p === '/api/state') {
        const S = loadState(D);
        const full = {
          closedThrough: S.book.closedThrough, closures: S.book.closures,
          rates: S.rates, items: Object.values(S.items), stock: S.stock, contracts: S.contracts,
          expCats: S.expCats, docs: S.book.docs, entries: S.book.entries, warehouses: S.warehouses, warehouseStocks: S.warehouseStocks, warehouseRequests: S.warehouseRequests, transfers: S.transfers, stocktakes: S.stocktakes,
          trial: ERP.trialBalance(S.book),
        };
        // التكلفة والأرباح تُفرض هنا على الخادم. إخفاء الزر في الواجهة لا يحمي شيئاً.
        if (canSeeCostOnServer(D, user)) return send(res, 200, full);
        return send(res, 200, { ...full, ...costFreeView(full), trial: null, costHidden: true });
      }

      if (m === 'GET' && p === '/api/audit') {
        if (!rbac.can(D, user, 'audit')) { audit('عرض السجل', '', 'مرفوضة: لا صلاحية', user); return send(res, 403, { error: 'لا تملك صلاحية عرض السجل' }); }
        const rows = D.prepare('SELECT * FROM audit_log ORDER BY seq DESC LIMIT 500').all();
        return send(res, 200, { rows });
      }

      if (m === 'GET' && p === '/api/users') {
        const rows = D.prepare('SELECT id, name, role, active FROM users ORDER BY rowid').all().map((u) => ({ ...u, active: !!u.active }));
        return send(res, 200, { users: rows });
      }

      if (m === 'GET' && p === '/api/perms') {
        const roles = { manager: [], accountant: [] };
        for (const r of D.prepare('SELECT role, perm FROM role_perms ORDER BY perm').all()) roles[r.role].push(r.perm);
        return send(res, 200, { roles, locked: rbac.LOCKED });
      }

      if (m === 'POST' && p.startsWith('/api/op/')) {
        const name = decodeURIComponent(p.slice('/api/op/'.length));
        const op = OPS[name];
        if (!op) return send(res, 404, { error: 'عملية غير معروفة' });
        const body = await readJson(req);
        if (!rbac.can(D, user, op.perm)) {
          audit(name, '', 'مرفوضة: لا صلاحية', user);
          return send(res, 403, { error: 'لا تملك صلاحية هذه العملية' });
        }
        for (const key of ['date', 'through']) {
          if (body[key] !== undefined && body[key] !== '' && !validIsoDate(body[key])) {
            audit(name, '', 'مرفوضة: تاريخ غير صالح', user);
            return send(res, 422, { error: 'التاريخ يجب أن يكون بالصيغة YYYY-MM-DD وأن يكون تاريخاً صحيحاً' });
          }
        }
        const clientOpId = body.clientOpId;
        if (clientOpId !== undefined && (typeof clientOpId !== 'string' || !/^[A-Za-z0-9_-]{8,64}$/.test(clientOpId))) {
          return send(res, 422, { error: 'معرّف العملية من الواجهة غير صالح' });
        }
        try {
          const outcome = writeTx(() => {
            if (clientOpId) {
              const prev = D.prepare('SELECT uid, op, result FROM op_receipts WHERE client_op_id = ?').get(clientOpId);
              if (prev) {
                if (prev.uid !== user.id || prev.op !== name) throw httpErr(409, 'معرّف العملية مستخدم لعملية أخرى');
                // إعادة إرسال بعد انقطاع: تُعاد النتيجة الأصلية ولا تُنفَّذ العملية من جديد
                audit(name, '', 'معادة: لم تُكرَّر', user, 'إعادة إرسال للعملية ' + clientOpId);
                return { replayed: true, result: JSON.parse(prev.result) };
              }
            }
            const S0 = loadState(D);
            const S1 = loadState(D);
            const r = op.fn(S1, body, user);
            persist(D, S0, S1);
            audit(name, r && (r.id || r.entry || r.code || r.name) || '', 'معتمدة', user, '');
            if (clientOpId) {
              D.prepare('INSERT INTO op_receipts (client_op_id, uid, op, result, at) VALUES (?,?,?,?,?)')
                .run(clientOpId, user.id, name, JSON.stringify(r === undefined ? null : r), new Date(now()).toISOString());
            }
            return { replayed: false, result: r };
          });
          return send(res, 200, { ok: true, replayed: outcome.replayed, result: outcome.result });
        } catch (e) {
          audit(name, '', 'مرفوضة: ' + errMsg(e), user);
          return send(res, errStatus(e), { error: errMsg(e) });
        }
      }

      // ---- إدارة المستخدمين والصلاحيات: للمالك وحده ----
      if (m === 'POST' && p === '/api/users') {
        if (user.role !== 'owner') { audit('إضافة مستخدم', '', 'مرفوضة: لا صلاحية', user); return send(res, 403, { error: 'للمالك وحده' }); }
        const body = await readJson(req);
        try {
          const out = writeTx(() => {
            if (!['manager', 'accountant'].includes(body.role)) throw httpErr(422, 'الدور يجب أن يكون مديراً أو محاسباً');
            const name = String(body.name || '').trim();
            if (!name) throw httpErr(422, 'الاسم مطلوب');
            const id = 'u' + crypto.randomBytes(4).toString('hex');
            const pw = auth.newPassword(body.password, iters);
            D.prepare('INSERT INTO users (id, name, role, pass_salt, pass_hash, iters) VALUES (?,?,?,?,?,?)')
              .run(id, name, body.role, pw.salt, pw.hash, pw.iters);
            audit('إضافة مستخدم', id, 'معتمدة', user, name + ' (' + body.role + ')');
            return { id, name, role: body.role };
          });
          return send(res, 200, { ok: true, result: out });
        } catch (e) { audit('إضافة مستخدم', '', 'مرفوضة: ' + errMsg(e), user); return send(res, errStatus(e), { error: errMsg(e) }); }
      }

      const mu = p.match(/^\/api\/users\/([^/]+)\/(role|active|password)$/);
      if (m === 'POST' && mu) {
        if (user.role !== 'owner') { audit('تعديل مستخدم', mu[1], 'مرفوضة: لا صلاحية', user); return send(res, 403, { error: 'للمالك وحده' }); }
        const body = await readJson(req);
        try {
          const out = writeTx(() => {
            const t = D.prepare('SELECT * FROM users WHERE id = ?').get(mu[1]);
            if (!t) throw httpErr(404, 'المستخدم غير موجود');
            if (t.role === 'owner') throw httpErr(422, 'لا يُعدَّل المالك من هذه الواجهة');
            if (mu[2] === 'role') {
              if (!['manager', 'accountant'].includes(body.role)) throw httpErr(422, 'الدور يجب أن يكون مديراً أو محاسباً');
              D.prepare('UPDATE users SET role = ? WHERE id = ?').run(body.role, t.id);
              audit('تغيير دور', t.id, 'معتمدة', user, t.role + ' ← ' + body.role);
            } else if (mu[2] === 'active') {
              D.prepare('UPDATE users SET active = ? WHERE id = ?').run(body.active ? 1 : 0, t.id);
              audit(body.active ? 'تفعيل مستخدم' : 'تعطيل مستخدم', t.id, 'معتمدة', user, '');
            } else {
              const pw = auth.newPassword(body.password, iters);
              D.prepare('UPDATE users SET pass_salt = ?, pass_hash = ?, iters = ?, failed = 0, locked_until = 0 WHERE id = ?').run(pw.salt, pw.hash, pw.iters, t.id);
              D.prepare('UPDATE sessions SET revoked = 1 WHERE uid = ?').run(t.id);
              audit('إعادة تعيين كلمة مرور', t.id, 'معتمدة', user, 'أُلغيت جلساته');
            }
            return { id: t.id };
          });
          return send(res, 200, { ok: true, result: out });
        } catch (e) { audit('تعديل مستخدم', mu[1], 'مرفوضة: ' + errMsg(e), user); return send(res, errStatus(e), { error: errMsg(e) }); }
      }

      if (m === 'POST' && p === '/api/roles') {
        if (user.role !== 'owner') { audit('تعديل صلاحيات', '', 'مرفوضة: لا صلاحية', user); return send(res, 403, { error: 'للمالك وحده' }); }
        const body = await readJson(req);
        try {
          const out = writeTx(() => {
            if (!rbac.ROLES_EDITABLE.includes(body.role)) throw httpErr(422, 'لا يُعدَّل إلا دور المدير أو المحاسب');
            if (!rbac.PERMS.includes(body.perm)) throw httpErr(422, 'صلاحية غير معروفة');
            if (rbac.LOCKED.includes(body.perm)) throw httpErr(422, 'هذه الصلاحية للمالك وحده ولا تُمنح');
            if (body.on) D.prepare('INSERT OR IGNORE INTO role_perms (role, perm) VALUES (?,?)').run(body.role, body.perm);
            else D.prepare('DELETE FROM role_perms WHERE role = ? AND perm = ?').run(body.role, body.perm);
            audit('تعديل صلاحيات', body.role, 'معتمدة', user, body.perm + (body.on ? ' مفعّلة' : ' موقوفة'));
            return { role: body.role, perm: body.perm, on: !!body.on };
          });
          return send(res, 200, { ok: true, result: out });
        } catch (e) { audit('تعديل صلاحيات', '', 'مرفوضة: ' + errMsg(e), user); return send(res, errStatus(e), { error: errMsg(e) }); }
      }

      // ---- النسخ الاحتياطي والاستعادة: للمالك وحده ----
      if (p === '/api/backup' || p === '/api/backup/verify' || p === '/api/backup/restore') {
        if (user.role !== 'owner') { audit('نسخ احتياطي', '', 'مرفوضة: لا صلاحية', user); return send(res, 403, { error: 'للمالك وحده' }); }

        if (m === 'GET' && p === '/api/backup') {
          const out = backup.exportBackup(D, { now: now() });
          audit('إنشاء نسخة احتياطية', out.checksum.slice(0, 16), 'معتمدة', user, '');
          return send(res, 200, out, { 'Content-Disposition': `attachment; filename="albait-backup-${backup.stamp(now())}.json"` });
        }

        if (m === 'POST' && p === '/api/backup/verify') {
          const body = await readJson(req, BACKUP_MAX);
          try {
            const summary = backup.verifyBackup(body);
            audit('التحقق من نسخة احتياطية', body.checksum ? body.checksum.slice(0, 16) : '', 'معتمدة', user, '');
            return send(res, 200, { ok: true, summary });
          } catch (e) {
            audit('التحقق من نسخة احتياطية', '', 'مرفوضة: ' + e.message, user);
            throw e;
          }
        }

        if (m === 'POST' && p === '/api/backup/restore') {
          if (url.searchParams.get('confirm') !== 'REPLACE') {
            audit('استعادة نسخة', '', 'مرفوضة: لم يُؤكَّد الاستبدال', user);
            return send(res, 422, { error: 'الاستعادة تستبدل كل البيانات الحالية، وتحتاج تأكيداً صريحاً' });
          }
          if (!dbPath) return send(res, 503, { error: 'الخادم لا يعرف مسار قاعدة البيانات، والاستعادة معطلة' });
          const body = await readJson(req, BACKUP_MAX);
          try {
            const r = backup.restoreDatabase({ dbPath, obj: body, now: now(), state });
            sKey = r.secret; // الجلسات القديمة أُلغيت بتغيير المفتاح
            audit('استعادة نسخة', require('path').basename(r.keptFile), 'معتمدة', user,
              'من نسخة بتاريخ ' + r.summary.createdAt + ' — القاعدة السابقة محفوظة: ' + require('path').basename(r.keptFile));
            return send(res, 200, { ok: true, result: { summary: r.summary, previousFile: require('path').basename(r.keptFile) } });
          } catch (e) {
            audit('استعادة نسخة', '', 'مرفوضة: ' + e.message, user);
            throw e;
          }
        }
      }

      return send(res, 404, { error: 'غير موجود' });
    } catch (e) {
      if (e.status) return send(res, e.status, { error: e.message });
      console.error('[server]', e && e.stack || e);
      return send(res, 500, { error: 'خطأ داخلي' });
    }
  });
}

module.exports = { createApp };
