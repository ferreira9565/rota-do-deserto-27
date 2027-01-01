// Capturas e medições sempre nos mesmos pontos, para comparar antes e depois.
// Uso: npm run build && npx vite preview --port 4173 --host 127.0.0.1
//      node ferramentas/capturas.cjs docs/capturas/<fase> [ponto ...]
const { chromium } = require('playwright');
const { mkdirSync, writeFileSync, existsSync, readFileSync } = require('fs');
const [, , out = 'docs/capturas/teste', ...only] = process.argv;
// etapa, metro de partida, segundos simulados, câmara (0 perseguição, 1 capô, 2 interior, lado, frente, chao, longe)
const PONTOS = {
  gravilha: ['5', 2300, 8, 0], dunas: ['5', 3000, 9, 0], interior: ['5', 2300, 8, 2], bivouac: ['P', 0, 0, 'bivouac'],
  'carro-gravilha': ['5', 2300, 8, 'lado'], 'carro-dunas': ['5', 3000, 9, 'frente'], chao: ['5', 2300, 8, 'chao'], panorama: ['5', 3000, 9, 'longe'],
};
mkdirSync(out, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const file = `${out}/medidas.json`, all = existsSync(file) ? JSON.parse(readFileSync(file)) : {};
  for (const n of only.length ? only : Object.keys(PONTOS)) {
    const [etapa, s, seg, cam] = PONTOS[n];
    const pg = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
    pg.on('pageerror', (e) => console.log(n, e.message));
    await pg.goto(`http://127.0.0.1:4173/?auto&s=${s}`);
    await pg.waitForSelector('#b-etapa', { timeout: 60000 });
    const tap = (q) => pg.waitForSelector(q, { timeout: 60000 }).then(() => pg.evaluate((q) => document.querySelector(q).click(), q));
    await tap(cam === 'bivouac' ? '#b-rali' : '#b-etapa');
    if (cam !== 'bivouac') await pg.selectOption('#s-etapa', etapa);
    await tap('#b-ir');
    if (cam === 'bivouac') {
      for (let i = 0; i < 8 && !/Bivouac/.test(await pg.innerText('#folha h1')); i++) {
        await tap('#b-ir');
        await pg.waitForTimeout(500);
        await pg.evaluate(() => { const S = __jogo.session; if (document.getElementById('menu').hidden) for (let k = 0; k < 60 * 500 && !S.run.finished; k++) S.simulate(1 / 60); });
        await pg.waitForTimeout(700);
      }
      await pg.screenshot({ path: `${out}/${n}.png` });
      await pg.close();
      continue;
    }
    await pg.waitForSelector('.mapa', { timeout: 60000 });
    await tap('#b-ir');
    all[n] = await pg.evaluate(([seg, cam]) => {
      const { session: S, renderer: R, post: P } = __jogo, T = S.o.terrain, I = R.info, med = (f, n) => { const t = []; for (let i = 0; i < n; i++) { const a = performance.now(); f(); t.push(performance.now() - a); } t.sort((a, b) => a - b); return +t[n >> 1].toFixed(2); };
      R.setAnimationLoop(null);
      Object.defineProperty(P, 'quality', { get: () => 2, set() {} });
      if (typeof cam === 'number') for (let i = 0; i < cam; i++) S.action('camera');
      S.setRunning(true);
      const dt = 1 / 30;
      for (let i = 0; i < seg * 30; i++) { S.simulate(dt / 2); S.simulate(dt / 2); S.pose(1); S.model.update(S.sim, dt); S.rig.update(S.model.root, S.sim.body.linvel(), S.sim.speed, 0, dt, S.model.lean); S.dust.update(dt); S.decorate(dt); }
      if (typeof cam === 'number') S.frame(1 / 60, 'drive', R.domElement.height);
      const c = S.rig.cam, h = () => R.domElement.height;
      S.pose(1);
      const p = S.model.root.position, q = T.track.pointAt(S.near.s), at = (a, l, u) => { const x = p.x + q.dx * a - q.dz * l, z = p.z + q.dz * a + q.dx * l; c.position.set(x, T.height(x, z) + u, z); };
      if (cam === 'lado') { at(2.5, 5.5, 1.5); c.lookAt(p); }
      if (cam === 'frente') { at(7, 3.5, 1.3); c.lookAt(p); }
      if (cam === 'chao') { at(6, 2.5, 0.9); c.lookAt(p.x + q.dx * 14, T.height(p.x + q.dx * 14, p.z + q.dz * 14), p.z + q.dz * 14); }
      if (cam === 'longe') { at(-30, 20, 16); c.lookAt(p.x + q.dx * 200, p.y, p.z + q.dz * 200); }
      if (typeof cam === 'string') { c.fov = 50; c.updateProjectionMatrix(); document.getElementById('hud').style.display = 'none'; }
      c.updateMatrixWorld();
      for (let i = 0; i < 400; i++) S.ground.update(c.position, 4);
      S.scatter.update(c.position.x, c.position.z);
      S.sky.update(c.position, p);
      S.dust.aim(h(), c, S.sky.dir, S.sky.sunColor);
      const gl = R.getContext(), px = new Uint8Array(4), draw = () => { S.render(P); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
      draw();
      I.autoReset = false; I.reset(); draw();
      const total = { calls: I.render.calls, tris: I.render.triangles };
      const gpu = med(draw, 3);
      let tex = 0; const seen = new Set(), add = (t) => { if (!t?.isTexture || seen.has(t)) return; seen.add(t); const i = t.image, w = i?.width || 0, hh = i?.height || 0; tex += w * hh * (t.type === 1016 ? 8 : 4) * (t.generateMipmaps ? 1.33 : 1); };
      S.scene.traverse((o) => { for (const m of [].concat(o.material || [])) { for (const k in m) add(m[k]); if (m.uniforms) for (const k in m.uniforms) add(m.uniforms[k].value); } });
      add(S.scene.environment);
      const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, sh = S.sky.sun.shadow.mapSize.x;
      const sim = med(() => S.simulate(1 / 60), 60);
      let carTris = 0; S.model.root.traverseVisible((o) => { if (o.geometry) carTris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3 * (o.count || 1); });
      return { kmh: +(S.sim.speed * 3.6).toFixed(0), metro: Math.round(S.near.s), desenho: total, trisCarro: Math.round(carTris), simulacaoMs: sim, desenhoSoftwareMs: gpu, texturasMB: +(tex / 1048576).toFixed(1), alvosMB: +((sh * sh * 4 + W * H * (8 * 4 + 4 * 4 + 8 + 4) + W * H / 4 * 8) / 1048576).toFixed(0), geometrias: I.memory.geometries, texturas: I.memory.textures, resolucao: `${W}x${H}` };
    }, [seg, cam]);
    await pg.evaluate(() => document.getElementById('grande').remove()); // o aviso de partida fica preso com o tempo parado
    await pg.screenshot({ path: `${out}/${n}.png` });
    console.log(n, JSON.stringify(all[n]));
    await pg.close();
  }
  writeFileSync(file, JSON.stringify(all, null, 1));
  await b.close();
})();
