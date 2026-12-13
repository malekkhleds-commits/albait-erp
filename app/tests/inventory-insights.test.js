'use strict';
const assert = require('assert');
const { build } = require('./harness.js');
let pass = 0; const fails = [];
function t(name, fn) { try { fn(); pass++; console.log('PASS', name); } catch (e) { fails.push(name); console.log('FAIL', name, '\n    ', e.stack || e.message); } }
function setup() {
  const h=build(); h.run('seedData()');
  h.run("ST.items={A:{code:'A',name:'صنف سريع'},B:{code:'B',name:'صنف راكد'}}; ST.warehouses=[{id:'main',name:'الرئيسي',active:true},{id:'branch',name:'الفرع',active:true}]; ST.warehouseStocks={main:{A:{qty:3,value:3000},B:{qty:20,value:20000}},branch:{A:{qty:5,value:5000},B:{qty:0,value:0}}}; ST.stock={A:{qty:8,value:8000},B:{qty:20,value:20000}}; ST.book.docs=[]; REP.warehouse='all';");
  h.run("ST.book.docs.push({type:'sale',id:'S1',date:todayIso(),lines:[{item:'A',qty:12,warehouse:'main'},{item:'A',qty:2,warehouse:'branch'}]}); ST.book.docs.push({type:'sale_return',id:'R1',date:todayIso(),lines:[{item:'A',qty:2,warehouse:'main'}]});");
  return h;
}
t('insights separate stock and net sales by warehouse and subtract returns',()=>{
 const h=setup(); const d=h.run('inventoryInsightRows(todayIso())');
 const main=d.rows.find(x=>x.warehouseId==='main'&&x.item==='A');
 const branch=d.rows.find(x=>x.warehouseId==='branch'&&x.item==='A');
 assert.strictEqual(main.qty,3); assert.strictEqual(main.sold30,10); assert.strictEqual(branch.qty,5); assert.strictEqual(branch.sold30,2);
 assert.strictEqual(main.target,2); assert.strictEqual(branch.target,0);
});
t('slow moving classification requires prior sales history and stock on hand',()=>{
 const h=setup(); h.run("ST.book.docs[0].date='2026-01-01'; ST.book.docs[1].date='2026-01-02'; ST.warehouseStocks.main.A.qty=20");
 const d=h.run('inventoryInsightRows(todayIso())');
 const slow=d.rows.find(x=>x.warehouseId==='main'&&x.item==='A');
 assert.ok(slow && slow.old===true && slow.status==='راكد');
});
t('report filter limits analysis to selected warehouse',()=>{
 const h=setup(); h.run("REP.warehouse='branch'");
 const d=h.run('inventoryInsightRows(todayIso())');
 assert.ok(d.rows.every(x=>x.warehouseId==='branch'));
});
t('dashboard includes smart inventory panel and report shortcut',()=>{
 const h=setup(); const html=h.run('inventoryInsightsDashboard()');
 assert.match(html,/مراقبة المخزون الذكية/); assert.match(html,/فتح التقرير التفصيلي/); assert.match(html,/اقتراح إعادة الطلب/);
});
t('insights report is registered in report selector and print view',()=>{
 const h=setup(); h.run("REP.kind='insights'");
 assert.ok(h.run("REPORTS.some(x=>x[0]==='insights')"));
 assert.match(h.run('pvReportBody()'),/تحليل حسب الصنف والمستودع/);
});
console.log(`\n${pass} passed, ${fails.length} failed`);
if(fails.length) process.exitCode=1;
