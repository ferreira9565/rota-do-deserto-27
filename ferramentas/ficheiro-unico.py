"""Junta a versão compilada num só HTML que abre sem servidor.
Uso: npm run build && python3 ferramentas/ficheiro-unico.py saida.html"""
import base64, json, pathlib, re, sys
D = pathlib.Path(__file__).resolve().parent.parent / 'dist'
h = (D / 'index.html').read_text()
js = next((D / 'assets').glob('index-*.js')).read_text().replace('</script', '<\\/script')
css = next((D / 'assets').glob('index-*.css')).read_text()
res = {}
for p in sorted(D.rglob('*')):
    if p.is_file() and p.suffix in ('.ktx2', '.glb', '.svg', '.webp', '.wasm') or p.name.startswith('basis_'):
        k = p.name if p.name.startswith('basis_') else p.relative_to(D).as_posix()
        res[k] = base64.b64encode(p.read_bytes()).decode()
h = re.sub(r'<script type="module"[^>]*></script>', '', h)
h = re.sub(r'<link rel="stylesheet"[^>]*>', lambda m: '<style>' + css + '</style>', h)
h = h.replace('</body>', '<script>globalThis.__recursos=' + json.dumps(res) + '</script>\n<script type="module">' + js + '</script>\n</body>')
pathlib.Path(sys.argv[1]).write_text(h)
print(round(len(h) / 1e6, 1), 'MB')
