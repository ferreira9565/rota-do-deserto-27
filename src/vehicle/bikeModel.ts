import * as THREE from 'three';
import { clamp, damp } from '../core/math';
import type { VehicleSpec } from '../data/vehicles';
import type { Assets } from '../gfx/assets';
import type { BikeSim } from '../physics/bike';
import type { Sim } from '../physics/sim';
import type { Livery, VehicleView } from './livery';
import { RIGS } from './rigs';
import { Skin } from './skin';

const V = THREE.Vector3, X = new V(1, 0, 0);
/** Coluna de direção: inclinação, e ponto por onde passa (eixos do jogo). */
const RAKE = (26 * Math.PI) / 180, AXIS = new V(0, Math.cos(RAKE), Math.sin(RAKE)), HEAD = new V(0, 0, -0.75).addScaledVector(AXIS, 0.7);
/** Eixo da balança e anca do piloto. */
const PIVOT = new V(0, 0.035, 0.13), HIP = new V(0, 0.72, 0.23);
/** Braço, antebraço, coxa e canela (m). */
const ARM = [0.3, 0.27], LEG = [0.43, 0.42];

interface Limb { q: number; upper: THREE.Group; lower: THREE.Group; root: THREE.Vector3 }
interface Pose { side: number; along: number; stand: number; feet: number; lean: number }
const SEATED: Pose = { side: 0, along: 0, stand: 0, feet: 0, lean: 0 };

/** Mota importada do Blender: forqueta, balança e um piloto que se desloca com o corpo que a física lhe dá. */
export class BikeModel implements VehicleView {
  readonly root = new THREE.Group();
  readonly dirt: { value: number };
  readonly dirtColor: { value: THREE.Color };
  private skin: Skin;
  private near = new THREE.Group();
  private far: THREE.Group[] = [];
  private steer = new THREE.Group();
  private slide = new THREE.Group();
  private swing = new THREE.Group();
  private wheels: { near: THREE.Group; far: THREE.Group }[] = [];
  private torso = new THREE.Group();
  private trunk: THREE.Group;
  private head: THREE.Group;
  private headPivot = new THREE.Group();
  private arms: (Limb & { wrist: THREE.Object3D })[] = [];
  private legs: Limb[] = [];
  private stand = 0;
  private interior = false;
  private v = [new V(), new V(), new V(), new V(), new V()];

  constructor(readonly spec: VehicleSpec, private hardpointY: number, livery: Livery, a: Assets) {
    const skin = (this.skin = new Skin(spec, livery, RIGS[spec.id], a));
    this.dirt = skin.dirt;
    this.dirtColor = skin.dirtColor;
    const { root, near, steer, slide, swing, torso } = this;
    /** Peça desenhada nos eixos da mota, presa a um grupo que roda em torno de `at`. */
    const hang = (n: string, to: THREE.Group, at: THREE.Vector3) => {
      const g = skin.make(n, to);
      g.position.copy(at).negate();
      return g;
    };
    root.add(near, steer, swing);
    skin.make('fora', near);
    for (const n of ['longe1', 'longe2']) {
      const g = skin.make(n, root);
      g.visible = false;
      this.far.push(g);
    }
    steer.position.copy(HEAD);
    steer.add(slide);
    hang('garfo', steer, HEAD);
    hang('garfo_baixo', slide, HEAD);
    swing.position.copy(PIVOT);
    hang('balanca', swing, PIVOT);
    for (const [to, at, z] of [[slide, HEAD, spec.frontZ], [swing, PIVOT, spec.rearZ]] as const) {
      const hub = new THREE.Group();
      hub.position.set(0, 0, z).sub(at);
      to.add(hub);
      this.wheels.push({ near: skin.make('roda', hub), far: skin.make('roda_longe', hub) });
      this.wheels[this.wheels.length - 1].far.visible = false;
    }
    // piloto: o tronco roda na anca e leva a cabeça e os ombros
    near.add(torso);
    this.trunk = hang('tronco', torso, HIP);
    const neck = new V(0, 1.29, 0.09);
    this.headPivot.position.copy(neck).sub(HIP);
    torso.add(this.headPivot);
    this.head = hang('piloto_cabeca', this.headPivot, neck);
    for (const q of [-1, 1]) {
      const fist = new THREE.Group(), hand = skin.make('mao', fist), wrist = new THREE.Object3D();
      hand.scale.x = q;
      wrist.position.set(q * 0.054, -0.042, 0.066);
      fist.add(wrist);
      // punho: o aro da mão fica ao longo do guiador
      fist.position.set(q * 0.372, 0.855, -0.283).sub(HEAD);
      fist.rotation.set(0.35, 0, (q * Math.PI) / 2, 'XYZ');
      steer.add(fist);
      this.arms.push({ q, upper: skin.make('braco_cima', near), lower: skin.make('antebraco', near), wrist, root: new V(q * 0.185, 1.16, 0.12).sub(HIP) });
      this.legs.push({ q, upper: skin.make('perna_cima', near), lower: skin.make('perna_baixo', near), root: new V(q * 0.105, 0.7, 0.2).sub(HIP) });
    }
    skin.mountScreens(near);
    this.bend(SEATED);
  }

  mountRoadbook(tex: THREE.Texture) {
    this.skin.mount('ecra_roadbook', tex, this.near);
  }

  update(sim: Sim, dt: number) {
    this.skin.uDirt.value = this.dirt.value;
    const bike = sim as BikeSim, [f, b] = bike.real, k = Math.min(1, dt * 60);
    this.pose(this.hardpointY - f.len, this.hardpointY - b.len, f.steer, f.spin, b.spin, k);
    // de pé nos pousa-pés quando a mota voa ou a suspensão vai ao fundo
    this.stand = damp(this.stand, bike.airTime > 0.08 ? 1 : clamp(Math.abs(f.len - b.len) * 3, 0, 0.5), 6, dt);
    if (this.near.visible) this.bend({ side: bike.body2.x, along: bike.body2.z, stand: this.stand, feet: bike.feet, lean: bike.fallen ? 0 : sim.lean });
  }

  updateGhost(spin: number, steer: number, lean: number) {
    this.skin.uDirt.value = this.dirt.value;
    this.pose(0, 0, steer, spin, spin, 1);
    if (this.near.visible) this.bend({ ...SEATED, lean });
  }

  private pose(yf: number, yb: number, steer: number, sf: number, sb: number, k: number) {
    this.steer.quaternion.setFromAxisAngle(AXIS, -steer);
    // a roda da frente sobe ao longo da forqueta; a de trás roda com a balança
    const s = clamp(yf, -0.2, 0.24) / AXIS.y, now = this.slide.position.dot(AXIS);
    this.slide.position.copy(AXIS).multiplyScalar(now + (s - now) * k);
    const L = this.spec.rearZ - PIVOT.z, to = Math.atan2(-PIVOT.y, L) - Math.asin(clamp((yb - PIVOT.y) / Math.hypot(L, PIVOT.y), -0.7, 0.7));
    this.swing.rotation.x += (to - this.swing.rotation.x) * k;
    [sf, sb].forEach((a, i) => (this.wheels[i].near.rotation.x = this.wheels[i].far.rotation.x = -a));
  }

  /** Dobra o piloto: anca, tronco, cabeça, braços até ao guiador e pernas até aos pousa-pés ou ao chão. */
  private bend({ side, along, stand, feet, lean }: Pose) {
    const { torso, v: [a, b, pole] } = this;
    torso.position.copy(HIP).add(a.set(side * 0.55, 0.13 * stand, along * 0.5 - 0.05 * stand));
    torso.rotation.set(along * 1.1 - 0.16 * stand, 0, -side * 1.5);
    // a cabeça procura o horizonte
    this.headPivot.rotation.set(-torso.rotation.x * 0.7, 0, clamp(lean * 0.55, -0.45, 0.45) + side);
    torso.updateMatrix();
    this.steer.updateMatrix();
    for (const o of this.arms) {
      const fist = o.wrist.parent!;
      fist.updateMatrix();
      a.copy(o.root).applyMatrix4(torso.matrix);
      b.copy(o.wrist.position).applyMatrix4(fist.matrix).applyMatrix4(this.steer.matrix);
      this.reach(o, a, b, pole.set(o.q * 1, -0.35, 0.35), ARM);
    }
    for (const o of this.legs) {
      a.copy(o.root).applyMatrix4(torso.matrix);
      // parado, o pé do lado para onde a mota pende vai ao chão
      const down = clamp(feet * 1.6 - 0.5, 0, 1) * (o.q * lean >= 0 || Math.abs(lean) < 0.02 ? 1 : 0.15);
      b.set(o.q * 0.2, 0.075, 0.12).lerp(pole.set(o.q * 0.36, -0.2, 0.06), down);
      this.reach(o, a, b, pole.set(o.q * 0.42, 0.25, -1), LEG);
    }
  }

  /** Dois ossos entre `s` e `w`, com a articulação a apontar para `pole`. */
  private reach(o: Limb, s: THREE.Vector3, w: THREE.Vector3, pole: THREE.Vector3, [A, B]: number[]) {
    const [, , , d, e] = this.v;
    d.copy(w).sub(s);
    const l = Math.min(d.length(), A + B - 0.004);
    d.normalize();
    const x = (l * l + A * A - B * B) / (2 * l), h = Math.sqrt(Math.max(0, A * A - x * x));
    pole.addScaledVector(d, -pole.dot(d)).normalize();
    e.copy(s).addScaledVector(d, x).addScaledVector(pole, h);
    const arm = o.upper !== this.legs.find((q) => q === o)?.upper;
    o.upper.position.copy(s);
    o.upper.quaternion.setFromUnitVectors(X, d.copy(e).sub(s).normalize());
    o.lower.position.copy(e);
    o.lower.quaternion.setFromUnitVectors(X, d.copy(w).sub(e).normalize());
    // os braços têm comprimento 1 no modelo; as pernas estão à medida
    if (arm) {
      o.upper.scale.x = A;
      o.lower.scale.x = B;
    }
  }

  lod(d: number) {
    const [n, m] = RIGS[this.spec.id].far, l = d < n ? 0 : d < m ? 1 : 2;
    this.near.visible = l === 0;
    this.far.forEach((g, i) => (g.visible = l === i + 1));
    // longe, forqueta e balança vêm já na malha simplificada: ficam só as rodas
    for (const g of [this.steer, this.slide, this.swing]) for (const c of g.children) if (c !== this.slide && !this.wheels.some((w) => w.near.parent === c)) c.visible = l === 0;
    for (const w of this.wheels) {
      w.near.visible = l === 0;
      w.far.visible = l > 0;
    }
  }

  setInterior(on: boolean) {
    document.body.classList.toggle('cabina', on);
    this.interior = on;
    this.head.visible = this.trunk.visible = !on;
  }

  setBrake(on: boolean) {
    this.skin.uBrake.value = on ? 1 : 0;
  }

  drawScreen(speed: number, cap: number, gear: string) {
    this.skin.drawScreen(speed, cap, gear, this.interior);
  }

  dispose() {
    if (this.interior) document.body.classList.remove('cabina');
    this.skin.dispose();
  }
}
