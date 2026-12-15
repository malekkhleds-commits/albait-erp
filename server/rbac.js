'use strict';
// الصلاحيات تُفحص في الخادم قبل أي تنفيذ. الواجهة تخفي، لكنها لا تحمي.
const LOCKED = ['partner_activate', 'roles', 'owner_injection'];
const PERMS = ['master', 'rates', 'purchase', 'sale', 'return', 'exchange', 'expense', 'close', 'settle',
  'partner_create', 'partner_activate', 'partner_money', 'reports', 'audit', 'roles', 'owner_injection', 'warehouse', 'stocktake', 'stocktake_approve'];
const DEFAULT_ROLES = {
  manager: ['master', 'rates', 'purchase', 'sale', 'return', 'exchange', 'expense', 'settle', 'partner_create', 'reports', 'warehouse', 'stocktake'],
  accountant: ['rates', 'purchase', 'sale', 'return', 'exchange', 'expense', 'close', 'settle', 'partner_money', 'reports', 'audit', 'warehouse', 'stocktake', 'stocktake_approve'],
};
const ROLES_EDITABLE = ['manager', 'accountant'];

function can(db, user, perm) {
  if (!user || !user.active) return false;
  if (user.role === 'owner') return true;
  if (LOCKED.indexOf(perm) >= 0) return false;
  if (!PERMS.includes(perm)) return false;
  return !!db.prepare('SELECT 1 FROM role_perms WHERE role = ? AND perm = ?').get(user.role, perm);
}

module.exports = { LOCKED, PERMS, DEFAULT_ROLES, ROLES_EDITABLE, can };
