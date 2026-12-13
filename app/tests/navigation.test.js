'use strict';
const assert = require('assert');
const { build } = require('./harness');
const app = build();
const ctx = app.ctx;
const elements = {};
ctx.document.querySelector = (selector) => elements[selector] || (elements[selector] = {
  innerHTML: '', textContent: '', hidden: false, value: '', style: {},
  classList: { toggle() {}, add() {}, remove() {}, contains() { return false; } },
  appendChild() {}, remove() {}, focus() {}
});
ctx.ST = ctx.load();
ctx.window.scrollTo = () => {};

// Main navigation is intentionally concise; all secondary routes remain registered.
assert.deepStrictEqual(Array.from(ctx.PRIMARY_TABS), [
  'dashboard', 'sales', 'purchases', 'items', 'warehouses', 'cash', 'expenses', 'debts', 'reports', 'settings'
]);
['excel_import', 'close', 'partners', 'users', 'backup'].forEach((key) => {
  assert.ok(ctx.VIEWS[key], `secondary view ${key} remains available`);
  assert.ok(ctx.TABS.some((tab) => tab[0] === key), `secondary tab ${key} remains registered`);
});

ctx.go('settings');
const nav = elements['#nav'].innerHTML;
const settingsHtml = elements['#main'].innerHTML;
assert.ok(nav.includes('الإدارة'));
assert.ok(nav.includes('العمليات'));
assert.ok(nav.includes('المخزون'));
assert.ok(nav.includes('المالية'));
assert.ok(nav.includes('<details class="nav-group"'));
assert.ok(nav.includes('go(\'sales\')'));
assert.ok(nav.includes('go(\'purchases\')'));
assert.ok(nav.includes('go(\'cash\')'));
assert.ok(nav.includes('go(\'debts\')'));
assert.ok(!nav.includes('استيراد الأصناف والكميات من Excel'));
assert.ok(!nav.includes('النسخ الاحتياطي والاستعادة'));
assert.ok(settingsHtml.includes("go('excel_import')"));
assert.ok(settingsHtml.includes("go('close')"));
assert.ok(settingsHtml.includes("go('partners')"));
assert.ok(settingsHtml.includes("go('users')"));
assert.ok(settingsHtml.includes("go('backup')"));

// A manager retains only shortcuts allowed by the existing permission model.
ctx.ST.me = 'u2';
ctx.render();
const managerSettings = elements['#main'].innerHTML;
assert.ok(managerSettings.includes("go('users')"));
assert.ok(managerSettings.includes("go('excel_import')"));
assert.ok(managerSettings.includes("go('close')"));
assert.ok(!managerSettings.includes("go('backup')"));

// An accountant cannot see tools for which the existing role has no permission.
ctx.ST.me = 'u3';
ctx.render();
const accountantSettings = elements['#main'].innerHTML;
assert.ok(accountantSettings.includes("go('users')"));
assert.ok(!accountantSettings.includes("go('excel_import')"));
assert.ok(!accountantSettings.includes("go('partners')"));
assert.ok(!accountantSettings.includes("go('backup')"));
ctx.go('excel_import');
assert.strictEqual(ctx.TAB, 'dashboard', 'a user without master permission cannot open Excel import directly');
ctx.ST.me = 'u2';
ctx.go('backup');
assert.strictEqual(ctx.TAB, 'dashboard', 'a manager cannot open owner-only backup directly');

console.log('PASS concise primary navigation and secondary routes remain reachable');
console.log('PASS settings shortcuts preserve owner, manager and accountant visibility');
