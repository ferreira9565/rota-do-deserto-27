// Capturas de cada veículo sempre no mesmo sítio (etapa 5, metro 2300) e com as mesmas vistas.
// Uso: node ferramentas/veiculos.cjs <pasta> <veiculo[,veiculo]> [vista ...]   (com o vite preview na porta 4173)
// Variáveis: WEBGPU=1, QUALIDADE=0|1|2, TAMANHO, ETAPA, METRO, SEG (segundos simulados), LONGE (afasta a câmara)
const { chromium } = require('playwright');
const { mkdirSync, writeFileSync } = require('fs');
const { ecra, GPU } = require('./ecra.cjs');
const [, , out, quais, ...so] = process.argv;
const [W, H] = (process.env.TAMANHO ?? '1280x720').split('x').map(Number), q = +(process.env.QUALIDADE ?? 2), ETAPA = process.env.ETAPA ?? '5', METRO = process.env.METRO ?? 2300, SEG = +(process.env.SEG ?? 8), LONGE = +(process.env.LONGE ?? 1), gpu = !!process.env.WEBGPU;
// olho e alvo no referencial do veículo, em comprimentos dele: [lado, altura, frente]
const VISTAS = { frente: [0.75, 0.42, 1.05, 0, 0.1, 0.05], tras: [-0.8, 0.45, -1.05, 0, 0.1, -0.05], lado: [1.15, 0.2, 0, 0, 0.12, 0], perto: [0.45, 0.28, 0.72, 0.05, 0.1, 0.25], topo: [0.5, 1.1, -0.3, 0, 0, 0], interior: 2, capo: 1, perseguicao: 0 };
mkdirSync(out, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: gpu ? GPU : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const v of quais.split(',')) {
    const pg = await (await b.newContext({ viewport: { width: W, height: H } })).newPage();
    pg.on('pageerror', (e) => console.log(v, e.message));
    pg.on('console', (m) => m.type() === 'error' && console.log(v, m.text().slice(0, 300)));
    await pg.addInitScript((q) => localStorage.setItem('rd27.opcoes', JSON.stringify({ qualidade: q })), q);
    if (gpu) await pg.addInitScript(ecra);
    await pg.goto(`http://127.0.0.1:4173/?auto&s=${METRO}${gpu ? '' : '&webgl'}`);
    await pg.waitForSelector('#b-etapa', { timeout: 60000 });
    await pg.evaluate(() => __jogo.renderer.setAnimationLoop(null));
    const tap = (s) => pg.waitForSelector(s, { timeout: 60000 }).then(() => pg.evaluate((s) => document.querySelector(s).click(), s));
    await tap('#b-etapa');
    await pg.selectOption('#s-etapa', ETAPA);
    await tap(`[data-v="${v}"]`);
    await tap('#b-ir');
    await pg.waitForSelector('.mapa', { timeout: 60000 });
    await tap('#b-ir');
    await pg.evaluate((seg) => {
      const { session: S, renderer: R } = __jogo, dt = 1 / 30;
      R.setAnimationLoop(null);
      S.setRunning(true);
      for (let i = 0; i < seg * 30; i++) { S.simulate(dt / 2); S.simulate(dt / 2); S.pose(1); S.model.update(S.sim, dt); S.rig.update(S.model.root, S.sim.body.linvel(), S.sim.speed, 0, dt, S.model.lean); S.dust.update(dt); S.decorate(dt); }
    }, SEG);
    for (const n of so.length ? so : ['frente', 'tras', 'interior', 'perseguicao']) {
      const r = await pg.evaluate(async (cam) => {
        const { session: S, renderer: R, post: P } = __jogo, c = S.rig.cam, root = S.model.root, L = S.sim.spec.body.rear - S.sim.spec.body.front, fixa = typeof cam !== 'number';
        for (const id of ['hud', 'grande']) document.getElementById(id).style.display = fixa || id === 'grande' ? 'none' : '';
        if (!fixa) while (S.rig.mode !== cam) S.action('camera'); else { while (S.rig.mode !== 0) S.action('camera'); S.dust.points.visible = false; }
        const place = () => {
          root.updateMatrixWorld();
          const p = (x, y, f) => root.position.clone().set(x * L, y * L, -f * L).applyMatrix4(root.matrixWorld), e = p(...cam.slice(0, 3)), t = p(...cam.slice(3));
          e.y = Math.max(e.y, S.o.terrain.height(e.x, e.z) + 0.35);
          c.position.copy(e); c.fov = 42; c.near = 0.1; c.updateProjectionMatrix(); c.lookAt(t); c.updateMatrixWorld();
        };
        if (fixa) place();
        for (let i = 0; i < 400; i++) S.ground.update(c.position, 4);
        for (let i = 0; i < 7; i++) {
          if (fixa) { S.pose(1); place(); S.scatter.update(c.position.x, c.position.z); S.sky.update(c.position, root.position); S.sky.lens(); S.ground.near.follow(root.position.x, root.position.z); } else S.frame(1 / 60, 'drive', R.domElement.height);
          R._nodes.nodeFrame.update();
          S.render(P, 1 / 60);
          await new Promise((r) => setTimeout(r, i < 5 ? 230 : 30));
          if (i < 5) { P.meter.now = P.meter.want; P.meter.wait = 0; }
        }
        S.dust.points.visible = true;
        let tris = 0, draws = 0;
        root.traverseVisible((o) => { if (o.geometry) { draws++; tris += ((o.geometry.index ?? o.geometry.attributes.position).count / 3) * (o.count || 1); } });
        return { tris: Math.round(tris), draws, total: P.stats.tris, kmh: Math.round(S.sim.speed * 3.6) };
      }, Array.isArray(VISTAS[n]) ? VISTAS[n].map((x, i) => (i < 3 ? x * LONGE : x)) : VISTAS[n]);
      if (gpu) writeFileSync(`${out}/${v}-${n}.png`, Buffer.from((await pg.evaluate(() => __ler())).split(',')[1], 'base64'));
      else await pg.screenshot({ path: `${out}/${v}-${n}.png` });
      console.log(v, n, JSON.stringify(r));
    }
    await pg.close();
  }
  await b.close();
})();
