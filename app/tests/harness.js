const fs = require('fs'), vm = require('vm');
const html = fs.readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
function makeEl() {
  return new Proxy({ value: '', innerHTML: '', textContent: '', style: {}, disabled: false, hidden: false, children: [], classList: { toggle() {}, add() {}, remove() {}, contains() { return false; } } }, {
    get(t, k) { if (k in t) return t[k]; if (k === 'querySelector' || k === 'querySelectorAll') return () => null; if (k === 'appendChild' || k === 'remove' || k === 'click' || k === 'focus') return () => {}; return undefined; },
    set(t, k, v) { t[k] = v; return true; }
  });
}
function build(opts = {}) {
  const store = new Map();
  const ls = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { if (opts.failWrites) throw new Error('QuotaExceededError'); store.set(k, String(v)); },
    removeItem: k => store.delete(k)
  };
  const downloads = [];
  const els = {};
  const ctx = {
    console, Set, Map, JSON, Math, Date, Number, Object, Array, String, Error, Promise, RegExp, unescape, encodeURIComponent,
    setTimeout: () => 0, parseInt, parseFloat, isFinite, isNaN,
    localStorage: ls, confirm: () => true, alert: () => {},
    window: { addEventListener: () => {}, location: {} },
    document: (() => { const d = makeEl(); d.head = makeEl(); d.body = makeEl(); d.addEventListener = () => {};
      d.querySelector = () => makeEl(); d.querySelectorAll = () => []; d.createElement = () => makeEl();
      d.getElementById = (id) => { if (id === 'bkConfirmInput') return els.confirm; if (id === 'bkGo') return els.go; return makeEl(); }; return d; })(),
    Blob: class { constructor(parts) { this.parts = parts; this.text = parts.map(x => typeof x === 'string' ? x : '').join(''); } },
    URL: { createObjectURL: (b) => { downloads.push(b); return 'blob:' + downloads.length; }, revokeObjectURL: () => {} },
    FileReader: class {}, navigator: {}, TextEncoder, TextDecoder, DecompressionStream
  };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  // ERP core + app are plain top-level declarations in the built page
  for (const s of scripts) vm.runInContext(s, ctx, { filename: 'page.js' });
  return { ctx, store, downloads, els, run: (code) => vm.runInContext(code, ctx) };
}
module.exports = { build };
