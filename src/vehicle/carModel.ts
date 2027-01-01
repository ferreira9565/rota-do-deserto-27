import * as THREE from 'three';
import type { VehicleSpec } from '../data/vehicles';
import type { Assets } from '../gfx/assets';
import type { Sim } from '../physics/sim';
import type { Livery, VehicleView } from './livery';
import { RIGS, type Axle } from './rigs';
import { PANELS, Panels } from './panels';
import { Skin } from './skin';

const DOWN = new THREE.Vector3(0, -1, 0), UP = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
/** Comprimento do braço e do antebraço (m). */
const ARM = [0.3, 0.27];

interface Corner {
  q: number; z: number; i: number; axle: Axle; hub: THREE.Group; wheel: THREE.Group; wheelFar: THREE.Group; low: THREE.Group; top: THREE.Group; shaft: THREE.Group; rod: THREE.Group; leaf: THREE.Group | null;
  dampers: { body: THREE.Group; spring: THREE.Group; rod: THREE.Group; z: number }[];
}

/** Carro importado do Blender: rodas, suspensão, direção e braços do piloto mexidos pela física. */
export class CarModel implements VehicleView {
  readonly root = new THREE.Group();
  readonly dirt: { value: number };
  readonly dirtColor: { value: THREE.Color };
  private skin: Skin;
  private rig;
  private near = new THREE.Group();
  private far: THREE.Group[] = [];
  private inside = new THREE.Group();
  private interior = false;
  private corners: Corner[] = [];
  private axles: { g: THREE.Group; l: Corner; r: Corner }[] = [];
  private column = new THREE.Group();
  private wheelSpin = new THREE.Group();
  private grip = new THREE.Group();
  private arms: { q: number; upper: THREE.Group; fore: THREE.Group; wrist: THREE.Object3D }[] = [];
  private head: THREE.Object3D;
  readonly panels = new Panels();
  private lastVy = 0;

  constructor(readonly spec: VehicleSpec, private hardpointY: number, livery: Livery, a: Assets) {
    const rig = (this.rig = RIGS[spec.id]), skin = (this.skin = new Skin(spec, livery, rig, a, this.panels.dents)), make = (n: string, to: THREE.Object3D) => skin.make(n, to);
    this.dirt = skin.dirt;
    this.dirtColor = skin.dirtColor;
    this.root.add(this.near);
    this.near.add(this.inside);
    make('fora', this.near);
    for (const n of PANELS) this.panels.add(n, make(n, this.near));
    make('dentro', this.inside);
    this.head = make('piloto_cabeca', this.inside);
    for (const n of ['longe1', 'longe2']) {
      const g = make(n, this.root);
      g.visible = false;
      this.far.push(g);
    }
    for (const [i, q, z] of [[0, -1, spec.frontZ], [1, 1, spec.frontZ], [2, -1, spec.rearZ], [3, 1, spec.rearZ]]) {
      const axle = (i < 2 ? rig.front : rig.rear)!, hub = new THREE.Group(), side = new THREE.Group();
      hub.position.set(q * spec.halfTrack, 0, z);
      if (q < 0) side.rotation.y = Math.PI;
      hub.add(side);
      make('travao', side);
      const wheel = make('roda', side), wheelFar = make('roda_longe', side);
      wheelFar.visible = false;
      this.root.add(hub);
      const arm = (n: string, on: unknown = axle.arms) => make(on ? n : '', this.near), d = axle.shock.pair ?? 0;
      this.corners.push({
        q, z, i, axle, hub, wheel, wheelFar, low: arm('braco_inf'), top: arm('braco_sup'), shaft: arm('semieixo'), rod: arm('tirante', axle.arms?.rack), leaf: axle.leaf ? arm('feixe', true) : null,
        dampers: (d ? [-d, d] : [0]).map((k) => ({ body: arm('amort_corpo', true), spring: arm('mola', !axle.leaf), rod: arm('amort_haste', true), z: k })),
      });
    }
    for (const [k, l] of [[rig.front, 0], [rig.rear, 2]] as const) if (k?.solid) this.axles.push({ g: make(k.solid, this.near), l: this.corners[l], r: this.corners[l + 1] });
    // volante, mãos e braços
    const w = rig.wheel!;
    this.column.position.set(...w.at);
    this.column.rotation.x = w.tilt;
    this.column.add(this.wheelSpin, this.grip);
    make('volante', this.wheelSpin);
    this.inside.add(this.column);
    for (const q of [-1, 1]) {
      const hand = make('mao', this.grip);
      hand.position.set(q * 0.168, 0.02, 0);
      hand.scale.x = q;
      const wrist = new THREE.Object3D();
      wrist.position.set(q * 0.222, -0.022, 0.066);
      this.grip.add(wrist);
      this.arms.push({ q, upper: make('braco_cima', this.inside), fore: make('antebraco', this.inside), wrist });
    }
    skin.mountScreens(this.inside);
    this.linkAll();
    this.reach();
  }

  /** Peça com o eixo +x entre dois pontos, esticada ao comprimento. */
  private stretch(g: THREE.Group, ax: number, ay: number, bx: number, by: number, z: number) {
    g.position.set(ax, ay, z);
    g.rotation.z = Math.atan2(by - ay, bx - ax);
    g.scale.x = Math.hypot(bx - ax, by - ay);
  }

  private v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];

  private linkAll() {
    const [a, b, d] = this.v;
    for (const c of this.corners) {
      const { q, z } = c, y = c.hub.position.y, { arms, shock: { top, foot }, leaf } = c.axle;
      if (arms) {
        const hx = q * (this.spec.halfTrack - arms.hub);
        this.stretch(c.low, q * arms.low[0], arms.low[1], hx, y - 0.12, z);
        this.stretch(c.top, q * arms.top[0], arms.top[1], hx, y + 0.13, z);
        this.stretch(c.shaft, q * arms.shaft[0], arms.shaft[1], q * (this.spec.halfTrack - arms.hub + 0.03), y, z);
        if (arms.rack) this.stretch(c.rod, q * arms.rack[0], arms.rack[1], hx, y + 0.02, z + 0.17);
      }
      if (leaf && c.leaf) {
        // o feixe achata quando o eixo sobe
        c.leaf.position.set(q * leaf.x, leaf.y, z);
        c.leaf.scale.y = Math.max(0.15, leaf.y - y);
      }
      for (const k of c.dampers) {
        a.set(q * top[0], top[1], z + top[2] + k.z);
        b.set(q * foot[0], y + foot[1], z + foot[2] + k.z * 0.8);
        d.copy(b).sub(a);
        const l = d.length();
        d.divideScalar(l);
        k.body.position.copy(a);
        k.spring.position.copy(a).addScaledVector(d, 0.02);
        k.body.quaternion.setFromUnitVectors(DOWN, d);
        k.spring.quaternion.copy(k.body.quaternion);
        k.spring.scale.y = l - 0.08;
        k.rod.position.copy(b);
        k.rod.quaternion.setFromUnitVectors(UP, d.negate());
      }
    }
    for (const { g, l, r } of this.axles) {
      const yl = l.hub.position.y, yr = r.hub.position.y;
      g.position.set(0, (yl + yr) / 2, l.z);
      g.rotation.z = l.hub.rotation.z = r.hub.rotation.z = Math.atan2(yr - yl, 2 * this.spec.halfTrack);
    }
  }

  /** Braços do piloto: dois ossos entre o ombro e o pulso, cotovelo para baixo e para fora. */
  private reach() {
    const [s, w, d, e, p] = this.v, { driver, shoulder } = this.rig;
    this.column.updateMatrix();
    this.grip.updateMatrix();
    for (const o of this.arms) {
      s.set(driver + o.q * shoulder![0], shoulder![1], shoulder![2]);
      w.copy(o.wrist.position).applyMatrix4(this.grip.matrix).applyMatrix4(this.column.matrix);
      d.copy(w).sub(s);
      const l = Math.min(d.length(), ARM[0] + ARM[1] - 0.004);
      d.normalize();
      const x = (l * l + ARM[0] ** 2 - ARM[1] ** 2) / (2 * l), h = Math.sqrt(Math.max(0, ARM[0] ** 2 - x * x));
      p.set(o.q * 0.75, -1, 0.1);
      p.addScaledVector(d, -p.dot(d)).normalize();
      e.copy(s).addScaledVector(d, x).addScaledVector(p, h);
      this.bone(o.upper, s, e);
      this.bone(o.fore, e, w);
    }
  }

  private bone(g: THREE.Group, a: THREE.Vector3, b: THREE.Vector3) {
    const d = b.clone().sub(a), l = d.length();
    g.position.copy(a);
    g.quaternion.setFromUnitVectors(X, d.divideScalar(l));
    g.scale.x = l;
  }

  update(sim: Sim, dt: number) {
    const b = this.spec.body, vy = sim.body.linvel().y;
    for (const h of sim.damage.takeHits()) this.panels.hit(h, b.half, b.front, b.rear);
    if (dt > 0) this.panels.update(dt, (vy - this.lastVy) / dt, sim.speed);
    this.lastVy = vy;
    this.skin.uDirt.value = this.dirt.value;
    const k = Math.min(1, dt * 60);
    for (const c of this.corners) {
      const w = sim.wheels[c.i];
      this.pose(c, this.hardpointY - w.len, w.steer, w.spin, k);
    }
    const turn = sim.steerAngle * this.rig.wheel!.ratio;
    this.wheelSpin.rotation.z = -turn;
    // passado um quarto de volta, as mãos deslizam no aro
    this.grip.rotation.z = -Math.max(-1.45, Math.min(1.45, turn));
    this.linkAll();
    if (this.near.visible) this.reach();
  }

  updateGhost(spin: number, steer: number, _lean: number) {
    this.skin.uDirt.value = this.dirt.value;
    for (const c of this.corners) this.pose(c, 0, c.i < 2 ? steer : 0, spin, 1);
    this.grip.rotation.z = this.wheelSpin.rotation.z = -steer * this.rig.wheel!.ratio;
    this.linkAll();
    this.reach();
  }

  private pose(c: Corner, y: number, steer: number, spin: number, k: number) {
    c.hub.position.y += (y - c.hub.position.y) * k;
    c.hub.rotation.set(0, -steer, c.hub.rotation.z, 'ZYX');
    c.wheel.rotation.x = c.wheelFar.rotation.x = -spin * c.q;
  }

  /** Nível de detalhe conforme a distância à câmara. */
  lod(d: number) {
    const l = d < this.rig.far[0] ? 0 : d < this.rig.far[1] ? 1 : 2;
    this.near.visible = l === 0;
    this.far.forEach((g, i) => (g.visible = l === i + 1));
    for (const c of this.corners) {
      c.wheel.visible = l === 0;
      c.wheelFar.visible = l > 0;
    }
  }

  setInterior(on: boolean) {
    // com o painel do carro à frente, o do ecrã só repetia e tapava o volante
    document.body.classList.toggle('cabina', on);
    this.interior = on;
    this.head.visible = !on;
  }

  setBrake(on: boolean) {
    this.skin.uBrake.value = on ? 1 : 0;
  }

  mountRoadbook(tex: THREE.Texture) {
    this.skin.mount('ecra_roadbook', tex, this.inside);
  }

  drawScreen(speed: number, cap: number, gear: string) {
    this.skin.drawScreen(speed, cap, gear, this.interior);
  }

  dispose() {
    if (this.interior) document.body.classList.remove('cabina');
    this.skin.dispose();
  }
}
