// Capturas e medições sempre nos mesmos pontos, para comparar antes e depois.
// Uso: npm run build && npx vite preview --port 4173 --host 127.0.0.1
//      node ferramentas/capturas.cjs docs/capturas/<fase> [ponto ...]
// Variáveis: WEBGPU=1 (em software, com um ecrã simulado), QUALIDADE=0|1|2, TAMANHO=1280x720
const { chromium } = require('playwright');
const { mkdirSync, writeFileSync, existsSync, readFileSync } = require('fs');
const [, , out = 'docs/capturas/teste', ...only] = process.argv;
// etapa, metro de partida, segundos simulados, câmara (0 perseguição, 1 capô, 2 interior, lado, frente, chao, longe)
const PONTOS = {
  gravilha: ['5', 2300, 8, 0], dunas: ['5', 3000, 9, 0], interior: ['5', 2300, 8, 2], bivouac: ['P', 0, 0, 'bivouac'],
  'carro-gravilha': ['5', 2300, 8, 'lado'], 'carro-dunas': ['5', 3000, 9, 'frente'], chao: ['5', 2300, 8, 'chao'], panorama: ['5', 3000, 9, 'longe'],
  rasto: ['5', 3250, 9, 'rasto'], perto: ['5', 3250, 9, 'perto'],
  // um ponto por região
  prologo: ['P', 380, 6, 0], sobreiros: ['P', 380, 6, 'longe'], agua: ['1', 560, 3, 0], algarve: ['1', 1300, 8, 0], 'aldeia-algarve': ['1', 1955, 4, 0],
  rekkam: ['2', 1500, 9, 0], 'rekkam-longe': ['2', 1500, 9, 'longe'], merzouga: ['4', 2600, 9, 0], 'merzouga-longe': ['4', 2600, 9, 'longe'], gara: ['4', 6600, 8, 'gara'],
  sahara: ['8', 600, 9, 0], aldeia: ['5', 1240, 4, 0], 'aldeia-longe': ['5', 1240, 4, 'longe'], 'plage-blanche': ['11', 4300, 9, 0], mar: ['11', 4300, 9, 'mar'], marraquexe: ['12', 700, 8, 0], 'marraquexe-longe': ['12', 700, 8, 'longe'],
};
const gpu = !!process.env.WEBGPU, q = +(process.env.QUALIDADE ?? 2), [W, H] = (process.env.TAMANHO ?? '1280x720').split('x').map(Number);
mkdirSync(out, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: gpu ? ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--disable-gpu-watchdog'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const file = `${out}/medidas.json`, all = existsSync(file) ? JSON.parse(readFileSync(file)) : {};
  for (const n of only.length ? only : Object.keys(PONTOS)) {
    const [etapa, s, seg, cam] = PONTOS[n];
    const pg = await (await b.newContext({ viewport: { width: W, height: H } })).newPage();
    pg.on('pageerror', (e) => console.log(n, e.message));
    await pg.addInitScript((q) => localStorage.setItem('rd27.opcoes', JSON.stringify({ qualidade: q })), q);
    if (gpu) await pg.addInitScript(ecra);
    await pg.goto(`http://127.0.0.1:4173/?auto&s=${s}${gpu ? '' : '&webgl'}`);
    await pg.waitForSelector('#b-etapa', { timeout: 60000 });
    // o menu não precisa de se desenhar enquanto se espera
    if (cam !== 'bivouac') await pg.evaluate(() => __jogo.renderer.setAnimationLoop(null));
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
    all[n] = await pg.evaluate(async ([seg, cam]) => {
      const { session: S, renderer: R, post: P } = __jogo, T = S.o.terrain;
      R.setAnimationLoop(null);
      if (typeof cam === 'number') for (let i = 0; i < cam; i++) S.action('camera');
      S.setRunning(true);
      const dt = 1 / 30, c = S.rig.cam;
      for (let i = 0; i < seg * 30; i++) { S.simulate(dt / 2); S.simulate(dt / 2); S.pose(1); S.model.update(S.sim, dt); S.rig.update(S.model.root, S.sim.body.linvel(), S.sim.speed, 0, dt, S.model.lean); S.dust.update(dt); S.decorate(dt); }
      const p = S.model.root.position, place = () => {
        const q = T.track.pointAt(S.near.s), at = (a, l, u) => { const x = p.x + q.dx * a - q.dz * l, z = p.z + q.dz * a + q.dx * l; c.position.set(x, T.height(x, z) + u, z); };
        if (cam === 'lado') { at(2.5, 5.5, 1.5); c.lookAt(p); }
        if (cam === 'frente') { at(7, 3.5, 1.3); c.lookAt(p); }
        if (cam === 'perto') { at(3.4, 2.6, 1.25); c.lookAt(p); }
        if (cam === 'rasto') { S.dust.points.visible = false; at(-2.2, 2.2, 1.5); c.lookAt(p.x - q.dx * 7, T.height(p.x - q.dx * 7, p.z - q.dz * 7), p.z - q.dz * 7); }
        if (cam === 'chao') { at(6, 2.5, 0.9); c.lookAt(p.x + q.dx * 14, T.height(p.x + q.dx * 14, p.z + q.dz * 14), p.z + q.dz * 14); }
        if (cam === 'longe') { at(-30, 20, 16); c.lookAt(p.x + q.dx * 200, p.y, p.z + q.dz * 200); }
        if (cam === 'mar') { at(-14, 9, 5); c.lookAt(p.x + q.dx * 60 + q.dz * 90, p.y - 3, p.z + q.dz * 60 - q.dx * 90); }
        if (cam === 'gara') { const m = T.mesaAt; at(0, 0, 5); c.lookAt(m.x, p.y + 14, m.z); }
        c.updateMatrixWorld();
      };
      if (typeof cam === 'string') { c.fov = 50; c.updateProjectionMatrix(); document.getElementById('hud').style.display = 'none'; place(); }
      for (let i = 0; i < 600; i++) S.ground.update(c.position, 4);
      const N = P.quality === 2 ? 7 : 4;
      for (let i = 0; i < N; i++) {
        if (typeof cam === 'string') { S.pose(1); place(); S.scatter.update(c.position.x, c.position.z); S.sky.update(c.position, p); S.sky.lens(); S.dust.aim(R.domElement.height, c, S.sky.dir, S.sky.sunColor, S.sky.sun.intensity, S.sky.ambient); S.ground.near.follow(p.x, p.z); }
        else S.frame(1 / 60, 'drive', R.domElement.height);
        R._nodes.nodeFrame.update(); // sem ciclo de animação, o número do fotograma não avança sozinho
        S.render(P, 1 / 60);
        await R.backend.device?.queue?.onSubmittedWorkDone?.();
        // a exposição mede-se com atraso: salta logo para o valor final
        await new Promise((r) => setTimeout(r, i < N - 2 ? 230 : 30));
        if (i < N - 2) { P.meter.now = P.meter.want; P.meter.wait = 0; }
      }
      const sim = []; for (let i = 0; i < 60; i++) { const t = performance.now(); S.simulate(1 / 60); sim.push(performance.now() - t); }
      sim.sort((a, b) => a - b);
      let carTris = 0; S.model.root.traverseVisible((o) => { if (o.geometry) carTris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3 * (o.count || 1); });
      const M = R.info.memory;
      return { api: R.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL 2', qualidade: P.quality, kmh: Math.round(S.sim.speed * 3.6), metro: Math.round(S.near.s), chamadas: P.stats.calls, triangulos: P.stats.tris, trisCarro: Math.round(carTris), simulacaoMs: +sim[30].toFixed(2), exposicao: +P.exposure.toFixed(2), texturas: M.textures, texturasMB: M.texturesSize ? Math.round(M.texturesSize / 1048576) : undefined, memoriaMB: M.total ? Math.round(M.total / 1048576) : undefined };
    }, [seg, cam]);
    await pg.evaluate(() => document.getElementById('grande').style.display = 'none'); // o aviso de partida fica preso com o tempo parado
    if (gpu) writeFileSync(`${out}/${n}.png`, Buffer.from((await pg.evaluate(() => __ler())).split(',')[1], 'base64'));
    else await pg.screenshot({ path: `${out}/${n}.png` });
    console.log(n, JSON.stringify(all[n]));
    await pg.close();
  }
  // lê outra vez: podem correr várias cópias ao mesmo tempo
  writeFileSync(file, JSON.stringify({ ...(existsSync(file) ? JSON.parse(readFileSync(file)) : {}), ...all }, null, 1));
  await b.close();
})();

// ecrã WebGPU simulado: devolve uma textura comum em vez da do visor
function ecra() {
  if (!window.GPUCanvasContext) return;
  const P = GPUCanvasContext.prototype;
  P.configure = function (c) { this._c = c; window.__gpu = this; };
  P.unconfigure = () => {};
  P.getCurrentTexture = function () {
    const c = this._c, w = this.canvas.width, h = this.canvas.height;
    if (!this._t || this._t.width !== w || this._t.height !== h) this._t = c.device.createTexture({ size: [w, h], format: c.format, usage: 0x1f & ~0x8 | 0x10, label: 'ecra' });
    return this._t;
  };
  window.__ler = async () => {
    const t = __gpu._t, d = __gpu._c.device, r = Math.ceil(t.width * 4 / 256) * 256, b = d.createBuffer({ size: r * t.height, usage: 9 }), e = d.createCommandEncoder();
    e.copyTextureToBuffer({ texture: t }, { buffer: b, bytesPerRow: r }, [t.width, t.height]); d.queue.submit([e.finish()]); await b.mapAsync(1);
    const s = new Uint8Array(b.getMappedRange()), c = document.createElement('canvas'); c.width = t.width; c.height = t.height; const x = c.getContext('2d'), m = x.createImageData(t.width, t.height), bg = t.format.startsWith('bgra');
    for (let j = 0; j < t.height; j++) for (let i = 0; i < t.width; i++) { const o = (j * t.width + i) * 4, k = j * r + i * 4; m.data[o] = s[k + (bg ? 2 : 0)]; m.data[o + 1] = s[k + 1]; m.data[o + 2] = s[k + (bg ? 0 : 2)]; m.data[o + 3] = 255; }
    x.putImageData(m, 0, 0); return c.toDataURL();
  };
}
