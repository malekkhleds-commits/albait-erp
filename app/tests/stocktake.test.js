'use strict';
const assert = require('assert');
const { build } = require('./harness.js');
let pass = 0; const fails = [];
function t(name, fn) { try { fn(); pass++; console.log('PASS', name); } catch (e) { fails.push(name); console.log('FAIL', name, '\n    ', e.stack || e.message); } }
function setup() {
  const h = build(); h.run('seedData()');
  h.run("ST.items={A:{code:'A',name:'صنف أ'},B:{code:'B',name:'صنف ب'}}; ST.warehouseStocks={main:{A:{qty:10,value:10000},B:{qty:10,value:20000}}}; ST.stock={A:{qty:10,value:10000},B:{qty:10,value:20000}};");
  h.run("ST.stocktakes=[{id:'STK-00001',date:'2026-12-10',warehouse:'main',status:'pending',by:'المحاسب',lines:[{item:'A',expected:10,counted:8},{item:'B',expected:10,counted:12}]}]; ST.me='u2';");
  return h;
}
t('manager approves stocktake with shortage and surplus and posts a balanced journal', () => {
  const h = setup();
  assert.strictEqual(h.run("approveStocktake('STK-00001')"), true);
  assert.strictEqual(h.run('ST.warehouseStocks.main.A.qty'), 8);
  assert.strictEqual(h.run('ST.warehouseStocks.main.A.value'), 8000);
  assert.strictEqual(h.run('ST.warehouseStocks.main.B.qty'), 12);
  assert.strictEqual(h.run('ST.warehouseStocks.main.B.value'), 24000);
  assert.strictEqual(h.run('ST.stock.A.qty'), 8);
  assert.strictEqual(h.run('ST.stock.B.qty'), 12);
  assert.strictEqual(h.run('ERP.trialBalance(ST.book).balanced'), true);
  assert.strictEqual(h.run("ST.book.entries.slice(-1)[0].ref"), 'STK:STK-00001');
  assert.strictEqual(h.run("ST.stocktakes[0].status"), 'approved');
});
t('accountant cannot approve stocktake and no stock value or quantity changes', () => {
  const h = setup(); h.run("ST.me='u3'");
  assert.strictEqual(h.run("approveStocktake('STK-00001')"), false);
  assert.strictEqual(h.run('ST.warehouseStocks.main.A.qty'), 10);
  assert.strictEqual(h.run('ST.warehouseStocks.main.A.value'), 10000);
  assert.strictEqual(h.run("ST.stocktakes[0].status"), 'pending');
});
t('approval refuses a stale count if stock moved after counting', () => {
  const h = setup(); const entriesBefore = h.run('ST.book.entries.length'); h.run("ST.warehouseStocks.main.A.qty=9");
  assert.strictEqual(h.run("approveStocktake('STK-00001')"), false);
  assert.strictEqual(h.run('ST.warehouseStocks.main.A.qty'), 9);
  assert.strictEqual(h.run("ST.stocktakes[0].status"), 'pending');
  assert.strictEqual(h.run('ST.book.entries.length'), entriesBefore);
});
t('approval refuses backdated stocktake in a closed period without changing inventory', () => {
  const h = setup(); const entriesBefore = h.run('ST.book.entries.length'); h.run("ST.book.closedThrough='2026-12-11'");
  assert.strictEqual(h.run("approveStocktake('STK-00001')"), false);
  assert.strictEqual(h.run('ST.warehouseStocks.main.A.qty'), 10);
  assert.strictEqual(h.run('ST.book.entries.length'), entriesBefore);
});
t('stocktake approval panel distinguishes pending and approved counts', () => {
  const h = setup();
  const html = h.run('stocktakePanel()');
  assert.match(html, /مسودات الجرد بانتظار اعتماد المدير/);
  assert.match(html, /مراجعة واعتماد الفروقات/);
  assert.match(html, /حفظ مسودة الجرد/);
});
t('legacy default manager role receives stocktake approval and close permissions without changing custom roles', () => {
  const h = setup();
  h.run("var legacy= fresh(); legacy.roles.manager=['master','rates','purchase','sale','return','exchange','expense','settle','partner_create','reports']; ST=normalize(legacy)");
  assert.strictEqual(h.run("ST.roles.manager.includes('stocktake_approve')"), true);
  assert.strictEqual(h.run("ST.roles.manager.includes('close')"), true);
  h.run("var custom=fresh(); custom.roles.manager=['reports']; ST=normalize(custom)");
  assert.deepStrictEqual(Array.from(h.run("ST.roles.manager")), ['reports']);
});
t('counting saves a pending snapshot without changing warehouse stock', () => {
  const h = setup();
  h.run("document.querySelectorAll=function(sel){return sel==='[data-stocktake-item]'?[{getAttribute:function(){return 'A'},value:'7'}]:[]}");
  const form = {warehouse:{value:'main'},date:{value:'2026-12-12'},note:{value:'جرد تجريبي'}};
  assert.strictEqual(h.run('createStocktake')(form), true);
  assert.strictEqual(h.run('ST.warehouseStocks.main.A.qty'), 10);
  assert.strictEqual(h.run("ST.stocktakes.slice(-1)[0].status"), 'pending');
  assert.strictEqual(h.run("ST.stocktakes.slice(-1)[0].lines[0].expected"), 10);
  assert.strictEqual(h.run("ST.stocktakes.slice(-1)[0].lines[0].counted"), 7);
});
console.log(`\n${pass} passed, ${fails.length} failed`);
if (fails.length) process.exitCode = 1;
