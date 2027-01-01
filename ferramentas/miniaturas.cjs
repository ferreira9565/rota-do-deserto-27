// Miniaturas dos veículos para os menus, com fundo transparente, tiradas da própria oficina.
// Uso: npm run build && npx vite preview --port 4173 --host 127.0.0.1
//      node ferramentas/miniaturas.cjs [pasta com as imagens "limpas" do revisor]
// Sem pasta: public/miniaturas/<classe>.webp. Com pasta: public/etapas/<etapa>.webp, a partir de <etapa>-1-limpa.png ou -2.
const { chromium } = require('playwright');
const { existsSync, mkdirSync, readFileSync, writeFileSync } = require('fs');
const [, , pasta] = process.argv, PORTA = process.env.PORTA ?? 4173;
/** Qual das duas imagens de cada especial conta melhor a paisagem. */
const MELHOR = JSON.parse(process.env.MELHOR ?? '{}');

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const pg = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  const save = (f, url) => writeFileSync(f, Buffer.from(url.split(',')[1], 'base64'));
  if (pasta) {
    mkdirSync('public/etapas', { recursive: true });
    for (const e of ['P', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12']) {
      const f = `${pasta}/${e}-${MELHOR[e] ?? 1}-limpa.png`;
      if (!existsSync(f)) { console.log('falta', f); continue; }
      const url = await pg.evaluate(async (d) => {
        const im = await createImageBitmap(await (await fetch(`data:image/png;base64,${d}`)).blob()), c = document.createElement('canvas');
        c.width = 960; c.height = 540;
        c.getContext('2d').drawImage(im, 0, 0, 960, 540);
        return c.toDataURL('image/webp', 0.72);
      }, readFileSync(f).toString('base64'));
      save(`public/etapas/${e}.webp`, url);
      console.log(e, Math.round(url.length * 0.75 / 1024), 'KB');
    }
    return b.close();
  }
  mkdirSync('public/miniaturas', { recursive: true });
  pg.on('pageerror', (e) => console.log(e.message));
  await pg.addInitScript(() => { localStorage.setItem('rd27.opcoes', JSON.stringify({ qualidade: 0, cat: 'mota' })); window.__raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = () => 0; });
  await pg.goto(`http://127.0.0.1:${PORTA}/?webgl`);
  await pg.waitForSelector('#b-etapa', { timeout: 120000 });
  for (const v of ['mota', 'ultimate', 'stock', 'challenger', 'ssv', 'camiao']) {
    await pg.evaluate(async (v) => {
      const { garage: G, renderer: R } = __jogo;
      (R.setAnimationLoop(null), window.__raf && (window.requestAnimationFrame = window.__raf));
      if (G.shown !== v) document.querySelector(`[data-v="${v}"]`).click();
      for (let k = 0; k < 200 && G.shown !== v; k++) await new Promise((r) => setTimeout(r, 100));
      document.getElementById('menu').style.visibility = 'hidden';
      G.room.visible = false;
    }, v);
    const shots = [];
    for (const cor of ['#000000', '#ffffff'])
      shots.push((await pg.evaluate(async (cor) => {
        const { garage: G, renderer: R, post: P } = __jogo;
        G.scene.background.set(cor);
        for (let k = 0; k < 90; k++) G.frame(0.1);
        for (let k = 0; k < 3; k++) { R._nodes.nodeFrame.update(); G.render(P, 1 / 60); await new Promise((r) => setTimeout(r, 120)); }
      }, cor), await pg.screenshot()).toString('base64'));
    // a diferença entre fundo preto e fundo branco dá a transparência
    const url = await pg.evaluate(async (two) => {
      const px = await Promise.all(two.map(async (d) => { const im = await createImageBitmap(await (await fetch(`data:image/png;base64,${d}`)).blob()), c = new OffscreenCanvas(im.width, im.height), x = c.getContext('2d'); x.drawImage(im, 0, 0); return x.getImageData(0, 0, im.width, im.height); }));
      const [K, B] = px, { width: w, height: h } = K, o = new ImageData(w, h), w0 = B.data[0] - K.data[0];
      let x0 = w, x1 = 0, y0 = h, y1 = 0;
      for (let i = 0; i < w * h * 4; i += 4) {
        const a = Math.max(0, Math.min(1, 1 - (B.data[i + 1] - K.data[i + 1]) / w0));
        for (let k = 0; k < 3; k++) o.data[i + k] = a > 0.02 ? Math.min(255, (K.data[i + k] / a) * 1.15) : 0;
        o.data[i + 3] = a * 255;
        if (a > 0.3) { const X = (i / 4) % w, Y = Math.floor(i / 4 / w); x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); }
      }
      const f = new OffscreenCanvas(w, h); f.getContext('2d').putImageData(o, 0, 0);
      const c = document.createElement('canvas'), x = c.getContext('2d'), k = Math.min(312 / (x1 - x0), 174 / (y1 - y0)), W = (x1 - x0) * k, Hh = (y1 - y0) * k;
      c.width = 320; c.height = 180;
      x.imageSmoothingQuality = 'high';
      x.drawImage(f, x0, y0, x1 - x0, y1 - y0, (320 - W) / 2, 177 - Hh, W, Hh);
      return c.toDataURL('image/webp', 0.86);
    }, shots);
    save(`public/miniaturas/${v}.webp`, url);
    console.log(v, Math.round(url.length * 0.75 / 1024), 'KB');
    await pg.evaluate(() => (document.getElementById('menu').style.visibility = ''));
  }
  await b.close();
})();
