// Revisor das etapas: percorre cada especial, tira duas imagens e verifica o que se pode medir.
// Uso: npm run build && npx vite preview --port 4173 --host 127.0.0.1
//      node ferramentas/revisor.cjs <pasta> [etapa ...]        (sem etapas: todas)
// Variáveis: PORTA=4173, TAMANHO=960x540, QUALIDADE=2, VEICULO=ultimate
// Sai com código 1 se alguma etapa reprovar. O juízo sobre a paisagem é do agente em .claude/agents/revisor-etapas.md.
const { chromium } = require('playwright');
const { mkdirSync, writeFileSync } = require('fs');
const [, , out = 'revisao', ...only] = process.argv;
const [W, H] = (process.env.TAMANHO ?? '960x540').split('x').map(Number), q = +(process.env.QUALIDADE ?? 2);
const TODAS = ['P', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];
/** Partes da especial a fotografar, onde 30 % e 72 % não mostram o que a etapa tem de seu: erg do Chegaga, Plage Blanche. */
const PARTES = { 5: [0.3, 0.5], 9: [0.38, 0.72], 11: [0.4, 0.55] };
/** Limites do que se mede; fora deles, a etapa volta para trás. */
const LIM = { media: [0.2, 0.62], queimado: 0.04, negro: 0.08, saturacao: 0.62, triangulos: 6.5e6, chamadas: 650 };
mkdirSync(out, { recursive: true });

async function rever(b, etapa) {
  const pg = await (await b.newContext({ viewport: { width: W, height: H } })).newPage(), erros = [], falhas = [];
  pg.on('pageerror', (e) => erros.push(e.message));
  pg.on('console', (m) => m.type() === 'error' && erros.push(m.text().slice(0, 300)));
  await pg.addInitScript(([q, c]) => localStorage.setItem('rd27.opcoes', JSON.stringify({ qualidade: q, cat: c, dinamica: false, level: 'facil' })), [q, process.env.VEICULO ?? 'ultimate']);
  await pg.addInitScript(() => { window.__raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = () => 0; });
  await pg.goto(`http://127.0.0.1:${process.env.PORTA ?? 4173}/?auto&webgl`);
  const tap = (s) => pg.waitForSelector(s, { timeout: 60000 }).then(() => pg.evaluate((s) => document.querySelector(s).click(), s));
  await tap('#b-etapa');
  await pg.evaluate(() => (__jogo.renderer.setAnimationLoop(null), window.__raf && (window.requestAnimationFrame = window.__raf)));
  await tap(`[data-s="${etapa}"]`);
  const nome = await pg.evaluate((e) => document.querySelector(`[data-s="${e}"] b`).textContent, etapa);
  await tap('#b-ir');
  await pg.waitForSelector('.mapa', { timeout: 60000 });
  await tap('#b-ir');
  await pg.evaluate(() => { (__jogo.renderer.setAnimationLoop(null), window.__raf && (window.requestAnimationFrame = window.__raf)); __jogo.session.setRunning(true); });
  const fotos = [];
  for (const [i, parte] of (PARTES[etapa] ?? [0.3, 0.72]).entries()) {
    const m = await pg.evaluate(async (parte) => {
      const { session: S, renderer: R, post: P } = __jogo, T = S.o.terrain, L = T.track.length, s = L * parte;
      // coloca o carro neste ponto e deixa o piloto automático conduzir quatro segundos
      const p = T.track.pointAt(s);
      S.countdown = 0;
      S.sim.place(p.x, p.z, p.dx, p.dz);
      S.nav.setTo(s);
      S.lastS = s;
      for (let k = 0; k < S.run.state.length; k++) if (T.waypoints[k].s < s) S.run.state[k] = 'validado';
      const v0 = 12;
      S.sim.body.setLinvel({ x: p.dx * v0, y: 0, z: p.dz * v0 }, true);
      S.pose(1);
      S.rig.snap(S.model.root);
      const dt = 1 / 30;
      for (let k = 0; k < 120; k++) { S.simulate(dt / 2); S.simulate(dt / 2); S.pose(1); S.model.update(S.sim, dt); S.rig.update(S.model.root, S.sim.body.linvel(), S.sim.speed, 0, dt, S.model.lean); S.dust.update(dt); S.decorate(dt); }
      for (let k = 0; k < 600; k++) S.ground.update(S.rig.cam.position, 4);
      S.fresh = true;
      document.getElementById('grande').style.display = 'none';
      for (let k = 0; k < 12; k++) { S.hud.slow = 1; S.frame(1 / 60, 'drive', R.domElement.height); R._nodes.nodeFrame.update(); S.render(P, 1 / 60); await new Promise((r) => setTimeout(r, k < 4 ? 200 : 20)); if (k < 4) { P.meter.now = P.meter.want; P.meter.wait = 0; } }
      // paisagem à volta: pesos do chão e árvores a menos de 200 m
      const c = S.model.root.position, chao = {}, w = new Float32Array(8), nomes = ['gravilha', 'pedra', 'areia dura', 'areia mole', 'duna', 'água'];
      for (let k = 0; k < 200; k++) { const a = k * 2.4, d = 8 + k * 0.9; T.weights(c.x + Math.cos(a) * d, c.z + Math.sin(a) * d, w); nomes.forEach((n, j) => (chao[n] = +((chao[n] ?? 0) + w[j] / 200).toFixed(3))); }
      const arvores = {};
      for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) for (const t of T.trees(Math.floor(c.x / 64) + x, Math.floor(c.z / 64) + z)) arvores[t.kind] = (arvores[t.kind] ?? 0) + 1;
      // indicações: dentro do ecrã e sem se taparem
      const ids = ['prova', 'bal-d', 'barra-etapa', 'rumo', 'notas', 'tempo', 'classif', 'painel'], rs = ids.map((id) => ({ id, r: document.getElementById(id).getBoundingClientRect() })).filter(({ r }) => r.width > 1), hud = [];
      for (const { id, r } of rs) if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) hud.push(`${id} sai do ecrã`);
      const falta = ids.filter((i) => i !== 'bal-d' && !rs.some((r) => r.id === i));
      if (falta.length) hud.push(`faltam ${falta}`);
      for (let a = 0; a < rs.length; a++) for (let k = a + 1; k < rs.length; k++) { const A = rs[a].r, B = rs[k].r; if (rs[a].id === 'tempo' && rs[k].id === 'classif') continue; if (A.left < B.right - 2 && B.left < A.right - 2 && A.top < B.bottom - 2 && B.top < A.bottom - 2) hud.push(`${rs[a].id} tapa ${rs[k].id}`); }
      return { metro: Math.round(S.near.s), fora: +S.near.dist.toFixed(1), kmh: Math.round(S.sim.speed * 3.6), capotado: S.sim.upsideDown > 0.5, regiao: T.stage.gen.regiao, terreno: T.stage.terreno, tempestade: +S.storm.toFixed(2), chao, arvores, hud, triangulos: P.stats.tris, chamadas: P.stats.calls, exposicao: +P.exposure.toFixed(2) };
    }, parte);
    const file = `${out}/${etapa}-${i + 1}.png`, png = await pg.screenshot({ path: file });
    // LIMPAS=1: guarda também a paisagem sem indicações, de onde saem as fotografias dos menus
    if (process.env.LIMPAS) {
      await pg.evaluate(() => ['hud', 'baliza'].forEach((i) => (document.getElementById(i).style.visibility = 'hidden')));
      await pg.screenshot({ path: `${out}/${etapa}-${i + 1}-limpa.png` });
      await pg.evaluate(() => ['hud', 'baliza'].forEach((i) => (document.getElementById(i).style.visibility = '')));
    }
    // medidas da imagem, sem o que é indicação
    Object.assign(m, await pg.evaluate(async (b64) => {
      const im = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob()), c = new OffscreenCanvas(320, 180), x = c.getContext('2d');
      x.drawImage(im, 0, 0, 320, 180);
      const d = x.getImageData(0, 0, 320, 180).data;
      let l = 0, white = 0, black = 0, sat = 0, n = 0;
      for (let y = 42; y < 150; y++) for (let i = 30; i < 290; i++) { const k = (y * 320 + i) * 4, a = Math.max(d[k], d[k + 1], d[k + 2]), z = Math.min(d[k], d[k + 1], d[k + 2]); l += (d[k] * 0.2126 + d[k + 1] * 0.7152 + d[k + 2] * 0.0722) / 255; if (z > 249) white++; if (a < 6) black++; sat += a ? (a - z) / a : 0; n++; }
      return { media: +(l / n).toFixed(3), queimado: +(white / n).toFixed(4), negro: +(black / n).toFixed(4), saturacao: +(sat / n).toFixed(3) };
    }, png.toString('base64')));
    const bad = (t) => falhas.push(`${i + 1}: ${t}`);
    if (m.media < LIM.media[0] || m.media > LIM.media[1]) bad(`luminância ${m.media}`);
    for (const k of ['queimado', 'negro', 'saturacao', 'triangulos', 'chamadas']) if (m[k] > LIM[k]) bad(`${k} ${m[k]}`);
    if (m.capotado) bad('capotou');
    if (m.fora > 12) bad(`${m.fora} m fora da pista`);
    m.hud.forEach(bad);
    fotos.push({ imagem: `${etapa}-${i + 1}.png`, ...m });
  }
  await pg.context().close();
  if (erros.length) falhas.push(...erros.map((e) => `erro: ${e}`));
  return { etapa, nome, aprovada: !falhas.length, falhas, fotos };
}

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), list = only.length ? only : TODAS;
  let bad = 0;
  for (const e of list) {
    const r = await rever(b, e).catch((x) => ({ etapa: e, aprovada: false, falhas: [`não correu: ${x.message.slice(0, 200)}`], fotos: [] }));
    writeFileSync(`${out}/${e}.json`, JSON.stringify(r, null, 1));
    console.log(r.aprovada ? 'APROVADA ' : 'REPROVADA', e, r.nome ?? '', r.falhas.join('; '));
    bad += +!r.aprovada;
  }
  await b.close();
  process.exitCode = bad ? 1 : 0;
})();
