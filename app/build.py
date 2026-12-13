# يبني index.html الواحد من القالب ونواة المحاسبة ومنطق الواجهة. يعمل من أي مكان.
# ويكتب نسخة مطابقة باسم "Albait erp v5 light ui.html" (index.html يبقى للاختبارات ولنشر Netlify).
import pathlib
here = pathlib.Path(__file__).resolve().parent
core = (here.parent / 'core' / 'lib' / 'erp-core.js').read_text(encoding='utf-8')
app = (here / 'app.js').read_text(encoding='utf-8')
tpl = (here / 'app.html.tpl').read_text(encoding='utf-8')
out = tpl.replace('/*__CORE__*/', core).replace('/*__APP__*/', app)
for name in ('index.html', 'Albait erp v5 light ui.html'):
    (here / name).write_text(out, encoding='utf-8')
    print('built', here / name)
