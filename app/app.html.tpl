<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="icon" href="data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%20120%20120%22%20width%3D%2264%22%20height%3D%2264%22%3E%3Cdefs%3E%3ClinearGradient%20id%3D%22b%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%221%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%232563EB%22/%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%231D4ED8%22/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect%20width%3D%22120%22%20height%3D%22120%22%20rx%3D%2230%22%20fill%3D%22url%28%23b%29%22/%3E%0A%3Cpolyline%20points%3D%2224%2C48%2060%2C20%2096%2C48%22%20fill%3D%22none%22%20stroke%3D%22%23fff%22%20stroke-width%3D%228%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22/%3E%0A%3Cpath%20d%3D%22M46%2054%20q-6%20-7%200%20-13%20M60%2052%20q-6%20-7%200%20-14%20M74%2054%20q-6%20-7%200%20-13%22%20fill%3D%22none%22%20stroke%3D%22%23F59E0B%22%20stroke-width%3D%224.5%22%20stroke-linecap%3D%22round%22/%3E%0A%3Crect%20x%3D%2254%22%20y%3D%2258%22%20width%3D%2212%22%20height%3D%226%22%20rx%3D%223%22%20fill%3D%22%23fff%22/%3E%0A%3Crect%20x%3D%2224%22%20y%3D%2264%22%20width%3D%2272%22%20height%3D%228%22%20rx%3D%224%22%20fill%3D%22%23fff%22/%3E%0A%3Cpath%20d%3D%22M30%2074%20H90%20V76%20Q90%2097%2068%2097%20H52%20Q30%2097%2030%2076%20Z%22%20fill%3D%22%23fff%22/%3E%0A%3Crect%20x%3D%2215%22%20y%3D%2272%22%20width%3D%2211%22%20height%3D%227%22%20rx%3D%223.5%22%20fill%3D%22%23fff%22/%3E%3Crect%20x%3D%2294%22%20y%3D%2272%22%20width%3D%2211%22%20height%3D%227%22%20rx%3D%223.5%22%20fill%3D%22%23fff%22/%3E%0A%3Ccircle%20cx%3D%2260%22%20cy%3D%22109%22%20r%3D%226%22%20fill%3D%22%23F59E0B%22/%3E%3C/svg%3E">
<title>نظام البيت ERP - نسخة اختبار</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;800&display=swap">
<style>
:root{--bg1:#EEF4FF;--bg2:#F7FAFF;--card:rgba(255,255,255,.88);--solid:#fff;--tx:#12204A;--mut:#5F6F92;--bd:#E1E8F6;--acc:#1D4ED8;--acc2:#2563EB;--soft:#E6EEFF;--ok:#15803D;--okbg:#DCFCE7;--warn:#B45309;--warnbg:#FEF3C7;--bad:#B91C1C;--badbg:#FEE2E2;--sh:0 1px 2px rgba(18,32,74,.05),0 6px 18px rgba(18,32,74,.05);--side:264px}
*{box-sizing:border-box}
body{margin:0;font-family:"Tajawal","IBM Plex Sans Arabic","Cairo","Segoe UI",Tahoma,sans-serif;background:linear-gradient(160deg,var(--bg1),var(--bg2)) fixed;color:var(--tx);font-size:15px;line-height:1.65}
.app{display:grid;grid-template-columns:var(--side) minmax(0,1fr);min-height:100vh}
aside.side{position:sticky;top:0;height:100vh;display:flex;flex-direction:column;gap:10px;padding:16px 12px;background:var(--card);border-inline-end:1px solid var(--bd);overflow-y:auto}
.brand{display:flex;align-items:center;gap:10px;padding:4px 8px 10px}
.brand svg{width:46px;height:46px;flex:none}
.brand b{display:block;font-size:21px;font-weight:800;line-height:1.2}
.brand em{font-style:normal;color:var(--acc)}
.brand small{display:block;font-weight:500;font-size:12.5px;color:var(--mut)}
nav{display:flex;flex-direction:column;gap:2px}
nav .grp{font-size:12px;color:var(--mut);padding:10px 12px 4px}
nav button{display:flex;align-items:center;gap:10px;width:100%;text-align:start;border:0;background:transparent;padding:9px 12px;border-radius:12px;color:var(--tx)}
nav button svg{width:19px;height:19px;flex:none;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
nav button:hover{background:var(--soft)}
nav button.p,nav button.p:hover{background:var(--soft);color:var(--acc);font-weight:700;border:0}
.sidefoot{margin-top:auto;display:flex;flex-direction:column;gap:10px}
/* مركز الإعدادات: روابط للشاشات المتخصصة دون تغيير منطقها أو صلاحياتها */
.settings-hub h3{margin:16px 0 8px;color:var(--mut);font-size:13px}
.settings-links{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.settings-link{display:flex;align-items:center;gap:12px;width:100%;min-width:0;text-align:start;padding:13px;border:1px solid var(--bd);border-radius:14px;background:var(--solid)}
.settings-link:hover{border-color:var(--acc2);background:var(--soft)}
.settings-link-icon{display:grid;place-items:center;width:40px;height:40px;flex:none;border-radius:12px;background:var(--soft);color:var(--acc);font-size:20px}
.settings-link-copy{display:flex;flex:1;min-width:0;flex-direction:column;gap:2px}
.settings-link-copy b{font-size:14px;color:var(--tx)}
.settings-link-copy small{font-size:12px;color:var(--mut);font-weight:400}
.settings-link-arrow{color:var(--mut);font-size:18px}
@media(max-width:700px){.settings-links{grid-template-columns:1fr}}

.tipcard{background:var(--soft);border-radius:16px;padding:12px;font-size:13px;color:var(--tx)}
.tipcard button{margin-top:8px;width:100%}
.usercard{display:flex;align-items:center;gap:10px;background:var(--solid);border:1px solid var(--bd);border-radius:16px;padding:10px}
.avatar{display:grid;place-items:center;width:38px;height:38px;border-radius:50%;background:var(--acc2);color:#fff;font-weight:700;flex:none}
.usercard small{display:block;color:var(--mut);font-size:12px}
.col{min-width:0}
header.top{position:sticky;top:0;z-index:20;background:rgba(238,244,255,.86);backdrop-filter:blur(8px);border-bottom:1px solid var(--bd)}
.banner{background:var(--warnbg);color:var(--warn);font-size:12.5px;padding:4px 16px;text-align:center}
.bar{display:flex;align-items:center;gap:10px;padding:10px 18px}
.search{flex:1;max-width:620px;position:relative}
.search input{width:100%;padding:10px 14px;border-radius:14px;background:var(--solid)}
.ic{width:40px;height:40px;padding:0;display:grid;place-items:center;border-radius:12px;position:relative}
.ic svg{width:19px;height:19px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.dot{position:absolute;top:-4px;inset-inline-start:-4px;background:var(--bad);color:#fff;border-radius:10px;font-size:11px;min-width:18px;line-height:18px;text-align:center}
.menu{position:absolute;top:46px;inset-inline-end:0;background:var(--solid);border:1px solid var(--bd);border-radius:14px;box-shadow:var(--sh);padding:6px;min-width:200px;z-index:30}
.menu button{display:block;width:100%;text-align:start;border:0}
.qa{position:relative}
main{padding:20px 18px 40px;max-width:1280px;margin:0 auto}
h1{font-size:22px;margin:0 0 14px}
.card{background:var(--card);border:1px solid var(--bd);border-radius:18px;padding:16px;margin-bottom:16px;overflow-x:auto;box-shadow:var(--sh)}
h2{font-size:16px;margin:0 0 10px;color:var(--tx)}
h3{font-size:15px;margin:14px 0 8px}
button{font:inherit;border:1px solid var(--bd);background:var(--solid);padding:7px 14px;border-radius:12px;cursor:pointer;color:var(--tx)}
button:hover{border-color:var(--acc2)}
button.p{background:var(--acc);color:#fff;border-color:var(--acc)}
button.p:hover{background:var(--acc2)}
button.x{color:var(--bad);border-color:#F3C6C6;padding:4px 10px}
button:disabled{opacity:.5;cursor:not-allowed}
:focus-visible{outline:2px solid var(--acc2);outline-offset:2px}
input,select{font:inherit;padding:8px 10px;border:1px solid var(--bd);border-radius:12px;background:var(--solid);color:var(--tx);min-width:0;max-width:100%}
form.g,div.g{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end}
form.g label,div.g label{display:flex;flex-direction:column;font-size:12.5px;color:var(--mut);gap:3px}
.ln{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px;align-items:center}
table{width:100%;border-collapse:collapse;font-size:14px}
th,td{padding:10px 10px;border-bottom:1px solid var(--bd);text-align:start;vertical-align:middle}
th{color:var(--mut);font-weight:600;font-size:13px;background:rgba(230,238,255,.55)}
tr:last-child td{border-bottom:0}
td.n,th.n{text-align:end;direction:ltr;unicode-bidi:isolate;font-variant-numeric:tabular-nums;white-space:nowrap}
.num{direction:ltr;unicode-bidi:isolate;font-variant-numeric:tabular-nums}
.note{color:var(--mut);font-size:13px;margin:6px 0}
.ok{color:var(--ok);font-weight:600}.bad{color:var(--bad);font-weight:600}.warn{color:var(--warn)}
.tag{display:inline-block;padding:2px 10px;border-radius:20px;font-size:12px;font-weight:600}
.tag.ok{background:var(--okbg);color:var(--ok)}.tag.warn{background:var(--warnbg);color:var(--warn)}.tag.bad{background:var(--badbg);color:var(--bad)}
#toast{position:fixed;bottom:16px;left:50%;transform:translateX(-50%);display:flex;flex-direction:column;gap:6px;z-index:50;width:min(92vw,460px)}
.t{background:var(--tx);color:#fff;padding:10px 14px;border-radius:12px;font-size:14px}
.t.e{background:var(--bad)}
.kpi{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin-bottom:16px}
.kpi .k{background:var(--card);border:1px solid var(--bd);border-radius:18px;padding:14px;box-shadow:var(--sh);display:flex;gap:12px;align-items:center}
.kpi .k i{display:grid;place-items:center;width:44px;height:44px;border-radius:14px;font-style:normal;font-size:20px;flex:none}
.kpi small{display:block;color:var(--mut);font-size:12.5px}
.kpi b{font-size:19px;display:block}
.up{color:var(--ok)}.down{color:var(--bad)}
.dash{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:16px;align-items:start}
.chips{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px}
.chips button{border-radius:20px;padding:4px 14px}
.thumb{display:inline-grid;place-items:center;width:34px;height:34px;border-radius:10px;background:var(--soft);color:var(--acc);font-weight:700}
.split{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.5fr);gap:16px}
.qa2{display:grid;gap:8px}
.bar1{height:8px;border-radius:8px;background:var(--soft);overflow:hidden;margin-top:4px}.bar1 i{display:block;height:100%;background:var(--acc2)}
@media (max-width:1100px){.dash,.split{grid-template-columns:1fr}.kpi{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:900px){.app{grid-template-columns:minmax(0,1fr)}aside.side{position:static;height:auto;flex-direction:row;align-items:center;gap:6px;padding:8px 10px;border-inline-end:0;border-bottom:1px solid var(--bd);overflow:visible}.brand{padding:0 4px;white-space:nowrap}.brand small,.sidefoot,nav .grp{display:none}nav{flex-direction:row;overflow-x:auto;flex:1;min-width:0}nav button{width:auto;white-space:nowrap}}
@media (max-width:600px){.bar{flex-wrap:wrap}.search{order:5;flex:1 1 100%;max-width:none}.qa{flex:1}.qa>button{width:100%}.dash>*,.split>*,.kpi>*{min-width:0}main{padding:10px}.card{padding:12px}.kpi{grid-template-columns:1fr}input,select{width:100%}form.g label{width:100%}button{width:100%}.ln button,.ic,nav button,.chips button{width:auto}nav button{width:100%}.bar{padding:8px 10px}}
@media (prefers-reduced-motion:reduce){*{transition:none!important}}
@media print{body{background:#fff}aside.side,header.top,#toast,button,.chips{display:none!important}.app{display:block}main{max-width:none;padding:0}.card,.kpi .k{box-shadow:none;background:#fff;break-inside:avoid;border-color:#ccc}th{background:#eee!important;-webkit-print-color-adjust:exact}}

/* إضافة: المعاينة والطباعة */
.pv-bar{display:flex;flex-wrap:wrap;align-items:center;gap:10px}
button.pb{padding:2px 10px;font-size:12px;border-radius:10px;margin-inline-start:6px}
#pvModal{position:fixed;inset:0;z-index:60;background:rgba(18,32,74,.55);overflow:auto;padding:16px}
.pv-box{max-width:900px;margin:0 auto}
.pv-tools{background:var(--solid);border:1px solid var(--bd);border-radius:16px;padding:12px;margin-bottom:12px;display:flex;flex-direction:column;gap:10px}
.pv-btns{display:flex;gap:8px;flex-wrap:wrap}
.pv-paper{background:#fff;color:#111;border-radius:8px;padding:28px;box-shadow:var(--sh);min-height:300px;overflow-x:auto}
.pv-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;border-bottom:2px solid #111;padding-bottom:10px;margin-bottom:12px}
.pv-head b{font-size:20px;display:block}.pv-head small{color:#555}
.pv-t{text-align:end}.pv-t h2{margin:0;font-size:18px}.pv-sub{color:#444;font-size:13px}
.pv-foot{margin-top:16px;padding-top:8px;border-top:1px solid #ccc;color:#555;font-size:12px}
.pv-sum{width:auto;min-width:260px;margin-top:14px;margin-inline-start:auto}
@media print{
body.pv-on .app,body.pv-on #toast{display:none!important}
body.pv-on #pvModal{position:static;background:none;padding:0;overflow:visible}
body.pv-on .pv-tools{display:none!important}
body.pv-on .pv-paper{box-shadow:none;border-radius:0;padding:0;min-height:0;overflow:visible}
body.pv-on .pv-box{max-width:none}

}

.pv-brand{display:flex;align-items:center;gap:10px}.pv-brand svg{width:48px;height:48px;flex:none}.pv-brand small{display:block;color:#555;font-size:12px}
.pv-copy{display:inline-block;margin-top:4px;padding:2px 10px;border:2px solid #111;font-weight:700;font-size:13px}
.pv-thanks{margin-top:14px;text-align:center;font-weight:700}
.pv-head,.pv-sum,.pv-thanks,.pv-foot,.pv-body tr{break-inside:avoid;page-break-inside:avoid}
.pv-body thead{display:table-header-group}
body.pv-80 .pv-paper{max-width:302px;margin:0 auto;padding:14px;font-size:12px}
body.pv-80 .pv-head{flex-direction:column}
body.pv-80 .pv-body{overflow:hidden}body.pv-80 .pv-body table{font-size:10px;width:100%;table-layout:fixed}body.pv-80 .pv-body th,body.pv-80 .pv-body td{padding:2px 3px;word-break:break-word}body.pv-80 .pv-sum{min-width:0;width:100%}body.pv-80 .pv-cur-lbl{display:none}body.pv-80 .pv-body th{white-space:normal}
@media print{body.pv-on.pv-80 .pv-paper{width:100%;max-width:none;padding:0;font-size:11px}}

/* الطباعة الموحّدة: سندات وجداول ورؤوس وتذييلات */
.pv-logo-img{width:48px;height:48px;object-fit:contain;flex:none}
.pv-kv{margin-top:6px}
.pv-kv th{width:34%;text-align:start;background:#f3f4f6;color:#111}
.pv-body table.pv-kv{width:100%;border-collapse:collapse}
.pv-kv th,.pv-kv td{padding:8px 10px;border:1px solid #bbb}
.pv-sign{display:flex;justify-content:space-around;gap:24px;margin-top:48px}
.pv-sign div{width:200px;border-top:1px dotted #111;text-align:center;padding-top:6px;font-size:13px}
.pv-foot{display:flex;flex-direction:column;gap:4px}
.pv-body table{width:100%;border-collapse:collapse;margin-top:8px}
.pv-body table.pv-sum{width:auto}
.pv-body th,.pv-body td{border:1px solid #bbb;padding:5px 7px;font-size:12px}
.pv-body .card{border:0;box-shadow:none;padding:0;margin:0 0 12px;background:none}
.pv-body .card h2{font-size:15px;margin:10px 0 4px}
.pv-body h3{font-size:14px;margin:12px 0 4px;break-after:avoid}
@media (max-width:600px){.pv-paper{padding:14px}.pv-head{flex-direction:column}.pv-t{text-align:start}.pv-sum{min-width:0;width:100%}}
@media print{.no-print{display:none!important}.pv-kv tr,.pv-sign,.pv-foot{break-inside:avoid}}
/* الباركود والملصقات */
.bc-img{height:70px;width:100%;max-width:300px}
.bc-img svg,.lbl-bc svg{display:block;width:100%;height:100%}
.bc-txt{direction:ltr;text-align:start;letter-spacing:1px;margin-top:4px}
tr.sel td{background:rgba(245,158,11,.14)}
.lbl-grid{display:flex;flex-wrap:wrap;align-items:flex-start;width:var(--gw);margin:0 auto;background:#fff;color:#000}
.lbl{width:var(--lw);height:var(--lh);box-sizing:border-box;padding:1.2mm 1.5mm;overflow:hidden;display:flex;flex-direction:column;justify-content:space-between;align-items:center;text-align:center;background:#fff;color:#000;break-inside:avoid}
.lbl-n{font-size:7pt;line-height:1.15;font-weight:700;max-height:2.3em;overflow:hidden;width:100%}
.lbl-bc{flex:1 1 auto;min-height:0;width:100%}
.lbl-t{font-family:monospace;font-size:6.5pt;direction:ltr}
.lbl-p{font-size:7pt;font-weight:700}
.lbl-roll .lbl{break-after:page}
.lbl-roll .lbl:last-child{break-after:auto}
body.pv-lbl .pv-paper{max-width:none}

/* فاتورة المبيعات: شبكة سطح المكتب وبطاقات الهاتف */
#lines .ln{display:grid;grid-template-columns:minmax(170px,2fr) minmax(74px,.65fr) minmax(92px,.9fr) minmax(125px,1.15fr) minmax(82px,.7fr) minmax(100px,.95fr) minmax(100px,.95fr) 42px;gap:8px;align-items:end;position:relative;padding:12px;margin:0 0 9px;border:1px solid var(--bd);border-radius:14px;background:rgba(255,255,255,.72);min-width:0}
#lines .ln.no-cost{grid-template-columns:minmax(180px,2fr) minmax(90px,.8fr) minmax(125px,1.2fr) minmax(85px,.75fr) minmax(110px,1fr) 42px}
#lines .ln-field{display:flex;flex-direction:column;gap:4px;min-width:0;color:var(--mut);font-size:12px}
#lines .ln-field>span{font-weight:700;color:var(--mut)}
#lines .ln-field select,#lines .ln-field input{width:100%;min-width:0;min-height:40px}
#lines .ln-meta,#lines .ln-foot{display:contents}
#lines .ln-meta>span,#lines .ln-foot>span{display:flex;flex-direction:column;gap:3px;min-width:0;font-size:12px;color:var(--mut)}
#lines .ln-meta b,#lines .ln-foot b{font-size:14px;color:var(--tx);font-variant-numeric:tabular-nums}
#lines .ln .x{width:40px;height:40px;padding:0;display:grid;place-items:center;color:var(--bad);font-size:18px}
#lines .ln-note{grid-column:1/-1;margin:0;min-height:0;font-size:12px;color:var(--mut)}
#lines .ln.loss .pr{border-color:var(--bad);background:var(--badbg);color:var(--bad)}
#lines .ln.loss .ln-note{color:var(--bad);font-weight:700}
#lines .ln.overstock .avail{color:var(--bad)}
#lines .ln.fraction-error .pr{border-color:var(--bad);background:var(--badbg)}
.sale-live-summary{display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:8px;margin-top:12px;padding:12px;border:1px solid var(--bd);border-radius:14px;background:var(--soft)}
.sale-live-summary>div{display:flex;flex-direction:column;gap:2px}.sale-live-summary small{color:var(--mut);font-size:12px}.sale-live-summary b{font-size:15px;font-variant-numeric:tabular-nums}
.sale-head{justify-content:space-between;align-items:center;margin-bottom:8px}.sale-head h2{margin:0}
@media(max-width:759px){
  html,body{max-width:100%;overflow-x:hidden}
  #lines .ln,#lines .ln.no-cost{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;padding:12px;margin-bottom:10px;width:100%;}
  #lines .ln-item{grid-column:1/-1;padding-inline-end:52px}
  #lines .ln .x{position:absolute;top:12px;inset-inline-end:12px;width:40px;height:40px;z-index:1}
  #lines .ln-meta{display:grid;grid-column:1/-1;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
  #lines .ln.no-cost .ln-meta{grid-template-columns:1fr}
  #lines .ln-field{width:100%;min-width:0}
  #lines .ln-field select,#lines .ln-field input{height:46px;min-height:46px;font-size:16px;width:100%}
  #lines .ln-foot{display:grid;grid-column:1/-1;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
  #lines .ln-note{grid-column:1/-1;overflow-wrap:anywhere}
  #lines .ln .x{width:40px;min-width:40px}
  .sale-live-summary{grid-template-columns:repeat(2,minmax(0,1fr))}
  .sale-head{align-items:stretch}.sale-head button{width:auto}
  main,.card,#main{min-width:0;max-width:100%}
}

/* تحسينات نقاط البيع والمشتريات V5 */
#lines .ln{grid-template-columns:minmax(155px,1.8fr) minmax(76px,.7fr) minmax(76px,.7fr) minmax(82px,.8fr) minmax(125px,1.15fr) minmax(75px,.7fr) minmax(90px,.85fr) minmax(90px,.85fr) 42px}
#lines .ln.no-cost{grid-template-columns:minmax(160px,1.8fr) minmax(90px,.8fr) minmax(82px,.8fr) minmax(125px,1.2fr) minmax(75px,.7fr) minmax(95px,.9fr) 42px}
#lines .ln .un{min-height:40px;width:100%;min-width:0}
#lines .purch-line{grid-template-columns:minmax(150px,1.8fr) minmax(85px,.8fr) minmax(90px,.8fr) minmax(90px,.8fr) minmax(130px,1.1fr) minmax(150px,1.2fr) 40px;align-items:end}
#lines .purch-line .purch-mini{display:flex;flex-direction:column;gap:4px;min-width:0;font-size:12px;color:var(--mut)}
#lines .purch-line input,#lines .purch-line select{width:100%;min-width:0;min-height:40px}
#lines .purch-line .purch-last-price{font-size:11px;color:var(--mut);align-self:center;overflow-wrap:anywhere}
.purch-top{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}
.vendor-tools,.purch-scan{display:flex;align-items:end;gap:8px;flex-wrap:wrap;margin:8px 0 12px}
.vendor-tools .note{flex:1 1 220px;padding:8px;background:var(--soft);border-radius:8px}
.purch-scan label{min-width:min(280px,100%);flex:1}
.purch-live-summary{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px}
.purch-live-summary b{padding:10px;border:1px solid var(--bd);border-radius:10px}
.pos-error{border-color:var(--bad)!important;box-shadow:0 0 0 3px var(--badbg)!important}
.pos-ok{border-color:var(--ok)!important}
.bad-row{background:var(--badbg)}
.table-wrap{width:100%;overflow-x:auto}
.pui-cell{max-width:100%;border:1px solid var(--bd);border-radius:7px;padding:6px 7px;background:var(--card);color:var(--ink);font:inherit}
.pui-cell:focus{outline:2px solid var(--acc);outline-offset:1px}
.sale-price-policy span{display:flex;align-items:center;gap:7px;min-height:38px}
.sale-price-policy input{width:18px;height:18px;accent-color:var(--acc)}
.pos-shortcuts{margin-top:4px;margin-bottom:10px}
@media(max-width:759px){
  #lines .ln:not(.purch-line),#lines .ln.no-cost{grid-template-columns:repeat(2,minmax(0,1fr));}
  #lines .purch-line{grid-template-columns:repeat(2,minmax(0,1fr));width:100%;padding:12px;gap:9px}
  #lines .purch-line>.it{grid-column:1/-1;width:100%;min-height:44px}
  #lines .purch-line .purch-mini input,#lines .purch-line select{height:46px;min-height:46px;font-size:16px}
  #lines .purch-line .purch-last-price{grid-column:1/-1}
  .purch-top{grid-template-columns:repeat(2,minmax(0,1fr))}
  .purch-top label:first-child{grid-column:1/-1}
  .vendor-tools>*{min-width:0;flex:1 1 100%}
  .purch-scan{align-items:stretch}
  .purch-scan button{min-height:44px}
  .table-wrap{max-width:100%}
  #main,.col,main,.card{min-width:0;max-width:100%}
}



/* Navigation refresh: grouped, quiet and responsive; view logic remains untouched. */
nav{gap:7px;padding:2px 0}
.nav-single{display:block}
.nav-group{position:relative;border-radius:13px}
.nav-group>summary{list-style:none;display:flex;align-items:center;gap:10px;min-height:42px;padding:9px 12px;border-radius:12px;color:var(--tx);cursor:pointer;user-select:none;font-weight:600}
.nav-group>summary::-webkit-details-marker{display:none}
.nav-group>summary svg{width:19px;height:19px;flex:none;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.nav-group>summary i{margin-inline-start:auto;width:7px;height:7px;border-inline-end:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:rotate(45deg);transition:transform .16s ease;opacity:.6}
.nav-group[open]>summary i{transform:rotate(225deg)}
.nav-group>summary:hover,.nav-group>summary.is-active{background:var(--soft);color:var(--acc)}
.nav-sub{display:grid;gap:3px;margin:3px 8px 5px 14px;padding-inline-start:12px;border-inline-start:1px solid var(--bd)}
nav .nav-link{min-height:38px;padding:8px 10px;border-radius:10px;font-size:13.5px;color:var(--mut)}
nav .nav-link svg{width:17px;height:17px}
nav .nav-link:hover{background:var(--soft);color:var(--tx)}
nav .nav-link.p,nav .nav-link.p:hover{background:var(--acc);color:#fff;font-weight:700;box-shadow:0 3px 8px rgba(29,78,216,.16)}
.nav-single .nav-link{min-height:42px;font-weight:600;color:var(--tx)}
@media(max-width:900px){
  aside.side{align-items:center;gap:10px}
  nav{align-items:center;gap:5px;overflow:visible}
  .nav-group{flex:none}
  .nav-group>summary{white-space:nowrap;min-height:40px;padding:8px 10px;border:1px solid var(--bd);background:var(--solid);font-size:13px}
  .nav-group>summary.is-active{border-color:var(--acc2);background:var(--soft)}
  .nav-group>summary i{width:6px;height:6px}
  .nav-sub{position:absolute;top:calc(100% + 7px);inset-inline-start:0;z-index:50;min-width:205px;margin:0;padding:7px;border:1px solid var(--bd);border-radius:13px;background:var(--solid);box-shadow:var(--sh)}
  nav .nav-link{width:100%;white-space:nowrap}
  .nav-single .nav-link{white-space:nowrap;border:1px solid var(--bd);background:var(--solid);min-height:40px;padding:8px 10px;font-size:13px}
}
@media(max-width:600px){
  aside.side{display:block;padding:8px 10px}
  .brand{margin-bottom:7px}
  .brand svg{width:34px;height:34px}
  .brand b{font-size:17px}
  nav{display:flex;flex-wrap:nowrap;overflow-x:auto;overflow-y:visible;padding:2px 1px 6px;scrollbar-width:none}
  nav::-webkit-scrollbar{display:none}
  .nav-group>summary{min-height:38px;font-size:12.5px}
  .nav-single .nav-link{min-height:38px;font-size:12.5px}
}

</style>
</head>
<body>
<div class="app">
<aside class="side" id="side">
  <div class="brand"><svg viewBox="0 0 120 120" role="img" aria-label="شعار البيت الراقي"><defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2563EB"/><stop offset="1" stop-color="#1D4ED8"/></linearGradient></defs><rect width="120" height="120" rx="30" fill="url(#lg)"/>
<polyline points="24,48 60,20 96,48" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M46 54 q-6 -7 0 -13 M60 52 q-6 -7 0 -14 M74 54 q-6 -7 0 -13" fill="none" stroke="#F59E0B" stroke-width="4.5" stroke-linecap="round"/>
<rect x="54" y="58" width="12" height="6" rx="3" fill="#fff"/>
<rect x="24" y="64" width="72" height="8" rx="4" fill="#fff"/>
<path d="M30 74 H90 V76 Q90 97 68 97 H52 Q30 97 30 76 Z" fill="#fff"/>
<rect x="15" y="72" width="11" height="7" rx="3.5" fill="#fff"/><rect x="94" y="72" width="11" height="7" rx="3.5" fill="#fff"/>
<circle cx="60" cy="109" r="6" fill="#F59E0B"/></svg></svg><span><b>البيت <em>الراقي</em></b><small>للأدوات المنزلية</small></span></div>
  <nav id="nav"></nav>
  <div class="sidefoot">
    <div class="tipcard" id="tip"></div>
    <div class="usercard"><span class="avatar" id="av"></span><span><b id="who"></b><small id="role"></small></span></div>
  </div>
</aside>
<div class="col">
<header class="top">
  <div class="banner">بيانات اختبار منفصلة · لا تتصل بالنظام الحي ولا بالخادم</div>
  <div class="bar">
    <div class="search"><input type="search" id="gsearch" placeholder="ابحث برقم الصنف أو الباركود أو اسم المنتج..." onkeydown="if(event.key==='Enter')globalSearch(this.value)"></div>
    <button class="ic" aria-label="التنبيهات" onclick="go('dashboard')"><svg viewBox="0 0 24 24"><path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7M10 20a2 2 0 0 0 4 0"/></svg><span class="dot" id="bell" hidden></span></button>
    <button class="ic" aria-label="مساعدة" onclick="toast('سعر الصرف يُدخل يدوياً لكل عملة وتاريخ، ولا تُسجَّل فاتورة بعملة أجنبية قبله.')"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01"/></svg></button>
    <div class="qa"><button class="p" id="qabtn" onclick="quickMenu()">+ إنشاء فاتورة / قيد</button></div>
  </div>
</header>
<div id="loginScreen" style="display:none;position:fixed;inset:0;background:#fff;z-index:9999;align-items:center;justify-content:center;flex-direction:column;gap:12px;padding:24px"><h2>تسجيل الدخول</h2><input id="loginId" placeholder="اسم المستخدم" style="width:100%;max-width:300px;padding:10px"><input id="loginPw" type="password" placeholder="كلمة المرور" style="width:100%;max-width:300px;padding:10px"><button id="loginBtn" style="padding:10px 24px">دخول</button><div id="loginErr" style="color:#b00020"></div></div><main id="main"></main>
</div>
</div>
<div id="toast"></div>

<script>
var ERP=(function(module){
/*__CORE__*/
return module.exports;
})({exports:{}});
</script>
<script>
/*__APP__*/
</script>
</body>
</html>
