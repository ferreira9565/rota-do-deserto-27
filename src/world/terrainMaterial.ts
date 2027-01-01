import * as THREE from 'three';
import { MeshPhysicalNodeMaterial } from 'three/webgpu';
import type { Assets } from '../gfx/assets';
import { noiseTexture } from '../gfx/noise';
import { T, type N } from '../gfx/tsl';

/** Metros por repetição de cada camada: gravilha, pedra, areia dura, areia fina, pista. */
const TILE = [3.1, 4.3, 2.6, 1.7, 3.6];
/** Relevo de cada camada (m), visto em paralaxe perto do carro: as pedras tapam o que está atrás e fazem sombra. */
const DEEP = [0.055, 0, 0.022, 0, 0.034];
/** Direção do sol, partilhada por todos os chãos da cena. */
export const sunDir: N = T.uniform(new THREE.Vector3(0, 1, 0));
/** Vento dominante: o mesmo que dá forma às dunas. */
const WIND = [0.94, 0.34];

/** Zona próxima do carro, com relevo fino. */
export interface NearZone { center: N; half: number }
/** O que a região dá ao chão. */
export interface GroundRegion {
  strata: number;
  tint?: { layer: number; color: string; amount: number };
  /** Nível do mar, se a etapa passa na costa. */
  sea?: number;
}
/** O que muda entre os blocos do terreno e a malha próxima. */
export interface GroundInputs {
  color: N;
  /** Areia solta, areia dura, pedra, pista. */
  mix: N;
  normal: N;
  /** Face de escorregamento das dunas, sem ondulação; negativo = chão molhado. */
  lee: N;
  /** Lugar na pista: afastamento ao eixo com sinal (m) e direção em que cresce. */
  lane: N;
  /** Marca das rodas: (altura em metros, terra remexida). */
  rut?: { value: N; slope: N };
}

/** Chão fotográfico: camadas misturadas por altura, projeção tripla na rocha, ondulação do vento e sem repetição à vista. */
export function groundMaterial(a: Assets, g: GroundInputs, quality: number, uT: N, uCloud: N, region: GroundRegion, zone?: NearZone): MeshPhysicalNodeMaterial {
  const m = new MeshPhysicalNodeMaterial({ metalness: 0 });
  const noise = noiseTexture(), cor = a.groundColor, rel = a.groundRelief;
  const P: N = T.positionWorld, dist: N = T.cameraPosition.sub(P).length();

  /** Duas amostras com deslocamentos diferentes, escolhidas por ruído largo: quebra o padrão. */
  const sample = (tex: THREE.Texture, layer: number, uv: N, gx: N, gy: N, k: N) => {
    const at = (o: N) => T.texture(tex, uv.add(o)).depth(T.int(layer)).grad(gx, gy);
    if (quality === 0) return at(T.vec2(0));
    const i = T.floor(k), f = T.fract(k);
    return T.mix(at(T.sin(T.vec2(3, 7).mul(i))), at(T.sin(T.vec2(3, 7).mul(i.add(1)))), T.smoothstep(0.25, 0.75, f));
  };

  const shaded = T.Fn(() => {
    const n0 = T.normalize(g.normal).toVar(), mix = g.mix.toVar(), soft = mix.x, hard = mix.y, rock = mix.z, mark = mix.w;
    const wide = T.texture(noise, P.xz.mul(0.0031)).toVar(), mid = T.texture(noise, P.zx.mul(0.021)).toVar(), fine = T.texture(noise, P.xz.mul(0.13)).toVar();
    // a areia invade a gravilha em línguas; a rocha aparece nas encostas
    const steep = T.smoothstep(0.9, 0.74, n0.y).mul(soft.oneMinus());
    const tongue = T.smoothstep(region.tint ? 0.36 : 0.5, region.tint ? 0.56 : 0.72, mid.x.mul(0.6).add(wide.y.mul(0.4)).add(soft.mul(0.25))).mul(region.tint ? 0.95 : 0.75);
    // a pista por dentro: dois pares de trilhos batidos pelos carros, cascalho solto no meio e um cordão dele em cada borda
    const lat = g.lane.x.toVar(), firm = soft.oneMinus().mul(T.smoothstep(0.1, 0.45, mark)).toVar();
    const wear = T.float(0).toVar(), dip = T.float(0).toVar();
    for (const [at, deep, turn] of [[0, 1, 0], [1.9, 0.6, 1], [-2.05, 0.5, 2]] as const) {
      const c = lat.sub(at).add((turn ? mid.w : mid.y).sub(0.5).mul(turn === 2 ? -0.7 : 0.55)).add(wide.w.sub(0.5).mul(1.9)), u = c.abs().sub(0.86).div(0.3).toVar(), e = T.exp(u.mul(u).negate()).mul(deep).mul(T.smoothstep(0.14, 0.52, turn ? wide[turn === 1 ? 'x' : 'z'].mul(0.5).add(mid.z.mul(0.5)) : T.float(1))).toVar();
      wear.assign(wear.max(e));
      dip.addAssign(e.mul(u).mul(T.sign(c)).mul(0.5));
    }
    // riscos finos ao comprido, das rodas de quem já passou
    const g0 = T.texture(noise, T.vec2(lat.mul(0.31).add(mid.y.mul(0.14)), wide.x.mul(0.9))).toVar(), g1 = T.texture(noise, T.vec2(lat.add(0.05).mul(0.31).add(mid.y.mul(0.14)), wide.x.mul(0.9)));
    // aos bocados: nenhum sulco vai inteiro de uma ponta à outra
    const groove = T.smoothstep(70, 18, dist).mul(firm).mul(T.smoothstep(0.4, 0.62, mid.x.mul(0.5).add(fine.y.mul(0.5)))).toVar();
    dip.addAssign(g1.y.sub(g0.y).mul(groove).mul(1.35));
    wear.assign(wear.mul(firm).mul(fine.w.mul(0.5).add(0.75)).clamp(0, 1));
    // cordão: onde a pista acaba, com a largura a variar
    const rim = T.smoothstep(0.1, 0.38, mark).mul(T.smoothstep(0.92, 0.5, mark)).mul(soft.oneMinus()).mul(mid.x.mul(0.9).add(0.45)).clamp(0, 1).toVar();
    const stray = firm.mul(wear.oneMinus()).mul(rim.mul(0.55).add(T.smoothstep(0.42, 0.7, fine.z.mul(0.55).add(mid.w.mul(0.45))).mul(0.55))).clamp(0, 1).toVar();
    const w = [
      soft.add(hard).add(rock).oneMinus().max(0).mul(tongue.oneMinus()).add(stray.mul(1.3)),
      rock.add(steep),
      hard.add(soft.add(hard).add(rock).oneMinus().max(0).mul(tongue)),
      soft,
      mark.mul(soft.mul(0.85).oneMinus()).mul(1.1).mul(stray.mul(0.8).oneMinus()).add(wear.mul(0.5)),
    ];
    const k = mid.z.mul(0.55).add(wide.z.mul(0.9)).mul(7).toVar();
    const col = T.vec3(0).toVar(), nrm = T.vec2(0).toVar(), rough = T.float(0).toVar(), occ = T.float(0).toVar(), sum = T.float(1e-4).toVar(), side = T.vec3(0).toVar();
    const gx = T.dFdx(P).toVar(), gy = T.dFdy(P).toVar();
    const tinted = T.float(0).toVar(), lee = g.lee.max(0);
    // perto do carro o chão tem fundo: desce-se pelo relevo ao longo do olhar, e depois sobe-se até ao sol à procura de quem faça sombra.
    // Faz-se uma só vez, para a camada que manda em cada ponto, e o desvio serve às outras
    const slide = T.vec2(0).toVar(), open = T.float(1).toVar();
    if (quality > 1)
      T.If(dist.lessThan(15), () => {
        const lead = T.float(0.25).toVar(), l = T.int(0).toVar(), deep = T.float(0).toVar(), s = T.float(1).toVar();
        DEEP.forEach((d, i) => T.If(w[i].greaterThan(lead), () => {
          lead.assign(w[i]);
          l.assign(T.int(i));
          deep.assign(d);
          s.assign(1 / TILE[i]);
        }));
        const amp = T.smoothstep(15, 7, dist).mul(T.smoothstep(0.25, 0.5, lead)).mul(deep).toVar(), o = T.sin(T.vec2(3, 7).mul(T.floor(k.add(0.5)))).toVar(), gu = gx.xz.mul(s).toVar(), gv = gy.xz.mul(s).toVar();
        const high = (q: N) => T.texture(cor, P.xz.add(q).mul(s).add(o)).depth(l).grad(gu, gv).w, eye = T.normalize(T.cameraPosition.sub(P));
        const go = eye.xz.div(eye.y.max(0.28)).mul(amp).div(8).toVar(), down = T.float(0).toVar();
        for (let i = 0; i < 8; i++) {
          const under = T.step(high(slide).add(down), 0.999).toVar();
          slide.subAssign(go.mul(under));
          down.addAssign(under.div(8));
        }
        const sun = sunDir.xz.div(sunDir.y.max(0.25)).mul(amp).toVar(), here = high(slide).toVar(), shut = T.float(0).toVar();
        for (const t of [0.12, 0.28, 0.5]) shut.assign(shut.max(high(slide.add(sun.mul(t))).sub(here).sub(t)));
        open.assign(T.smoothstep(0.02, 0.3, shut).mul(T.smoothstep(14, 5, dist)).mul(0.58).oneMinus());
      });
    w.forEach((wi, l) => {
      const q = wi.toVar();
      T.If(q.greaterThan(0.015), () => {
        const s = 1 / TILE[l];
        if (l === 1 && quality > 0) {
          const b = T.pow(T.abs(n0), T.vec3(5)).toVar();
          b.divAssign(b.x.add(b.y).add(b.z));
          const c = T.vec4(0).toVar(), r = T.vec2(0).toVar();
          for (const [ax, sw] of [['xz', 'y'], ['xy', 'z'], ['zy', 'x']] as const) {
            T.If(b[sw].greaterThan(0.06), () => {
              const uv = P[ax].mul(s), c1 = sample(cor, l, uv, gx[ax].mul(s), gy[ax].mul(s), k), r1 = sample(rel, l, uv, gx[ax].mul(s), gy[ax].mul(s), k);
              const t = r1.xy.mul(2).sub(1).mul(b[sw]);
              c.addAssign(c1.mul(b[sw]));
              r.addAssign(r1.zw.mul(b[sw]));
              side.addAssign((ax === 'xz' ? T.vec3(t.x, 0, t.y.negate()) : ax === 'xy' ? T.vec3(t.x, t.y, 0) : T.vec3(0, t.y, t.x)).mul(q).mul(1.3));
            });
          }
          const hq = q.mul(c.w.add(0.25)).pow(1.6).toVar();
          col.addAssign(c.rgb.mul(hq));
          rough.addAssign(r.x.mul(hq));
          occ.addAssign(r.y.mul(hq));
          sum.addAssign(hq);
        } else {
          const uv = P.xz.add(slide).mul(s);
          const c = sample(cor, l, uv, gx.xz.mul(s), gy.xz.mul(s), k).toVar(), r = sample(rel, l, uv, gx.xz.mul(s), gy.xz.mul(s), k).toVar();
          const hq = q.mul(c.w.add(0.25)).pow(1.6).toVar();
          col.addAssign(c.rgb.mul(hq));
          nrm.addAssign(r.xy.mul(2).sub(1).mul(hq));
          rough.addAssign(r.z.mul(hq));
          occ.addAssign(r.w.mul(hq));
          sum.addAssign(hq);
          if (region.tint?.layer === l) tinted.assign(hq);
        }
      });
    });
    col.divAssign(sum);
    nrm.divAssign(sum);
    rough.divAssign(sum);
    occ.divAssign(sum);
    tinted.divAssign(sum);

    const rut = g.rut ? g.rut.value.toVar() : T.vec2(0);
    const broken = T.smoothstep(0.02, 0.5, rut.y).toVar();
    // ondulação do vento: crista viva a favor, três tamanhos, some quando deixa de caber num píxel
    const loose = soft.add(hard.mul(0.35)).mul(lee.oneMinus()).mul(steep.oneMinus()).mul(broken.oneMinus()).toVar();
    const dir = T.vec2(WIND[0], WIND[1]), along = P.xz.dot(dir), rip = T.vec2(0).toVar(), ripH = T.float(0).toVar();
    for (const [len, amp, warp, seed] of [[0.115, 0.2, 1.5, 0], [0.19, 0.16, 1.9, 0.37], [1.7, 0.05, 0.4, 0.71]] as const) {
      const ph = along.div(len).add(mid.y.mul(warp * 9)).add(fine.y.mul(warp)).add(seed).toVar();
      const keep = T.smoothstep(0.42, 0.12, T.fwidth(along).div(len)).mul(len < 1 ? T.smoothstep(seed ? 0.35 : 0.62, seed ? 0.62 : 0.35, fine.z.mul(0.5).add(wide.w.mul(0.5))) : 1);
      const f = T.fract(ph), sl = T.mix(T.float(-0.55), T.float(1.25), T.smoothstep(0.6, 0.74, f).mul(T.smoothstep(1, 0.93, f)));
      rip.addAssign(dir.mul(sl).mul(keep).mul(amp));
      ripH.addAssign(T.smoothstep(0, 0.64, f).mul(T.smoothstep(1, 0.66, f)).sub(0.5).mul(keep).mul(amp));
    }
    const lumpy = T.smoothstep(160, 20, dist).mul(0.1);
    const n = T.vec3(n0.x, n0.y, n0.z).toVar();
    n.xz.addAssign(T.vec2(nrm.x, nrm.y.negate()).mul(T.mix(T.float(1.25), T.float(0.35), broken)).mul(wear.mul(0.62).oneMinus()).mul(stray.mul(0.5).add(1)));
    n.addAssign(side);
    n.xz.addAssign(rip.mul(loose));
    n.xz.addAssign(T.vec2(fine.x.sub(0.5), fine.w.sub(0.5)).mul(lumpy).mul(soft.mul(0.6).oneMinus()));
    n.xz.addAssign(T.vec2(mid.w.sub(0.5), mid.y.sub(0.5)).mul(0.22).mul(soft.mul(0.5).oneMinus()));
    if (g.rut) n.xz.subAssign(g.rut.slope);
    // o sulco dos trilhos e o rebordo só existem na luz: a malha da física não muda
    const across = g.lane.yz, near = T.smoothstep(150, 45, dist);
    n.xz.addAssign(across.mul(dip.mul(firm).sub(rim.mul(T.sign(lat)).mul(mark.sub(0.5)).mul(0.9))).mul(near));

    // cor da região, com o grão da fotografia e variação em três escalas
    const tone = g.color.toVar();
    if (region.tint) {
      const q = new THREE.Color(region.tint.color);
      tone.assign(T.mix(tone, T.vec3(q.r, q.g, q.b), tinted.mul(region.tint.amount).mul(T.smoothstep(0.2, 0.5, wide.w.mul(0.5).add(mid.w.mul(0.5))))));
    }
    if (region.strata > 0) {
      // camadas de sedimento: bancadas claras duras e escuras moles, um pouco onduladas
      const y = P.y.add(mid.x.sub(0.5).mul(1.6)).add(wide.y.sub(0.5).mul(7));
      const bed = T.texture(noise, T.vec2(y.mul(0.021), 0.37)).x.sub(0.5).mul(2.6).add(T.texture(noise, T.vec2(y.mul(0.11), 0.71)).y.sub(0.5).mul(1.5));
      const face = T.smoothstep(0.93, 0.7, n0.y).mul(soft.oneMinus()).mul(region.strata);
      tone.mulAssign(T.mix(T.vec3(1), T.vec3(1.0, 0.94, 0.88).mul(bed.add(1).clamp(0.45, 1.7)), face));
      n.y.subAssign(T.smoothstep(0.25, 0.55, bed.abs()).mul(face).mul(0.18));
    }
    const shade = T.float(1).add(wide.x.sub(0.5).mul(0.42)).add(mid.z.sub(0.5).mul(0.3).mul(soft.mul(0.55).oneMinus())).add(fine.y.sub(0.5).mul(0.16)).toVar();
    shade.addAssign(ripH.mul(loose).mul(0.55));
    const detail = T.mix(T.vec3(1), col.mul(4), T.mix(T.float(0.95), T.float(0.5), soft.max(hard.mul(0.7))));
    const c = tone.mul(detail).mul(shade).mul(open).toVar();
    // trilhos: pó fino e claro batido pelos pneus; cascalho solto e bordas mais escuros e com mais contraste
    c.mulAssign(T.float(1).add(wear.mul(0.36)).sub(stray.mul(0.28)).sub(rim.mul(0.34)).add(g0.y.sub(0.5).mul(groove).mul(0.35)));
    // terra remexida: mais escura e fresca no sulco, mais clara no rebordo
    c.mulAssign(T.float(1).sub(broken.mul(0.2)).add(rut.x.max(0).mul(2.2)));
    // junto à água e no leito dos ribeiros: escuro, liso e a brilhar
    const wet = (region.sea === undefined ? T.smoothstep(0.45, 1, g.lee.negate()) : T.smoothstep(region.sea + 0.95, region.sea + 0.4, P.y.add(mid.x.sub(0.5).mul(0.35)))).toVar();
    c.mulAssign(T.mix(T.vec3(1), T.vec3(0.62, 0.57, 0.5), wet));
    n.xz.mulAssign(wet.mul(0.8).oneMinus());
    const cl = T.texture(noise, P.xz.mul(0.00021).add(uT.mul(T.vec2(0.0003, 0.00016)))).x;
    c.mulAssign(T.float(1).sub(T.smoothstep(0.55, 0.68, cl).mul(uCloud).mul(0.5)));
    // brilhos de quartzo na areia fina
    const cell = T.floor(P.xz.mul(140)), sp = T.step(0.9975, T.hash(cell.x.add(cell.y.mul(7919))));
    return T.mat3(T.normalize(n), c, T.vec3(T.mix(T.mix(rough, 0.94, T.float(0.5)), T.float(0.3), T.smoothstep(0.6, 1, wet).mul(0.8)).sub(sp.mul(soft).mul(T.smoothstep(9, 2, dist)).mul(0.5)), T.mix(1, occ, 0.8).mul(rut.x.min(0).mul(2).add(1)), 0));
  });
  const all: N = shaded().toVar('chao');
  m.normalNode = T.transformNormalToView ? T.normalize(T.cameraViewMatrix.mul(T.vec4(all.element(0), 0)).xyz) : all.element(0);
  m.colorNode = all.element(1);
  m.roughnessNode = all.element(2).x.clamp(0.25, 1);
  m.aoNode = all.element(2).y;
  // chão seco espalha a luz: pouco brilho rasante, mais quando está molhado
  m.specularIntensityNode = T.mix(T.float(1), T.float(0.45), T.smoothstep(0.4, 0.75, all.element(2).x));
  if (zone) {
    // a malha próxima substitui os blocos nesta zona; nas sombras, o bloco desce para não a manchar
    const q = T.abs(P.xz.sub(zone.center)), out = T.max(q.x, q.y);
    m.maskNode = out.greaterThan(zone.half);
    m.maskShadowNode = T.bool(true);
    m.castShadowPositionNode = T.positionLocal.sub(T.vec3(0, T.smoothstep(zone.half + 6, zone.half - 2, out).mul(0.14), 0));
  }
  return m;
}
