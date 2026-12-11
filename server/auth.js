'use strict';
// الدخول والجلسات. كلمة المرور لا تُحفظ، والخادم يخزّن ناتج PBKDF2-SHA256 مع ملح لكل مستخدم.
const crypto = require('crypto');

const SESSION_MS = 8 * 60 * 60 * 1000;
const MAX_FAILS = 5;
const LOCK_MS = 15 * 60 * 1000;
const MIN_PASS = 10;

function derive(pw, salt, iters) {
  return crypto.pbkdf2Sync(String(pw), salt, iters, 32, 'sha256').toString('hex');
}
function newPassword(pw, iters) {
  if (typeof pw !== 'string' || pw.length < MIN_PASS) {
    const e = new Error(`كلمة المرور يجب ألا تقل عن ${MIN_PASS} حروف`);
    e.code = 'ERP_RULE';
    throw e;
  }
  const salt = crypto.randomBytes(16).toString('hex');
  return { salt, hash: derive(pw, salt, iters), iters };
}
function safeEq(a, b) {
  const x = Buffer.from(a, 'utf8');
  const y = Buffer.from(b, 'utf8');
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
function sign(secret, payload) {
  return crypto.createHmac('sha256', secret).update(payload).digest('base64url');
}
function makeToken(secret, sid, exp) {
  const p = sid + '.' + exp;
  return p + '.' + sign(secret, p);
}
function parseToken(secret, tok) {
  if (typeof tok !== 'string') return null;
  const parts = tok.split('.');
  if (parts.length !== 3) return null;
  const good = sign(secret, parts[0] + '.' + parts[1]);
  if (!safeEq(parts[2], good)) return null;
  return { sid: parts[0], exp: Number(parts[1]) };
}

function login(db, { id, password, now, iters, secret }) {
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(String(id || ''));
  if (!u || !u.active) {
    // عمل موازٍ لمنع معرفة الأسماء الموجودة من زمن الاستجابة
    derive(password || '', 'x'.repeat(16), iters);
    return { ok: false, status: 401, error: 'بيانات الدخول غير صحيحة' };
  }
  if (u.locked_until > now) {
    return { ok: false, status: 423, error: 'الحساب مقفل مؤقتاً بسبب محاولات خاطئة كثيرة', retryAfterMs: u.locked_until - now };
  }
  const good = safeEq(derive(password || '', u.pass_salt, u.iters), u.pass_hash);
  if (!good) {
    const failed = u.failed + 1;
    const lockedUntil = failed >= MAX_FAILS ? now + LOCK_MS : 0;
    db.prepare('UPDATE users SET failed = ?, locked_until = ? WHERE id = ?').run(failed, lockedUntil, u.id);
    return { ok: false, status: 401, error: 'بيانات الدخول غير صحيحة' };
  }
  db.prepare('UPDATE users SET failed = 0, locked_until = 0 WHERE id = ?').run(u.id);
  const sid = crypto.randomUUID();
  const exp = now + SESSION_MS;
  db.prepare('INSERT INTO sessions (id, uid, exp, revoked) VALUES (?,?,?,0)').run(sid, u.id, exp);
  return { ok: true, token: makeToken(secret, sid, exp), user: publicUser(u) };
}

function sessionUser(db, { token, now, secret }) {
  const t = parseToken(secret, token);
  if (!t || t.exp < now) return null;
  const s = db.prepare('SELECT * FROM sessions WHERE id = ?').get(t.sid);
  if (!s || s.revoked || s.exp !== t.exp || s.exp < now) return null;
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(s.uid);
  if (!u || !u.active) return null;
  return { row: u, sid: t.sid, user: publicUser(u) };
}

function logout(db, sid) {
  db.prepare('UPDATE sessions SET revoked = 1 WHERE id = ?').run(sid);
}

function publicUser(u) {
  return { id: u.id, name: u.name, role: u.role, active: !!u.active };
}

function cookieOf(req, name) {
  const h = req.headers.cookie || '';
  for (const part of h.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}

module.exports = { newPassword, derive, login, sessionUser, logout, publicUser, cookieOf, MIN_PASS, SESSION_MS };
