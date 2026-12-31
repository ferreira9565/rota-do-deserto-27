import * as THREE from 'three';
import type { VehicleSpec } from '../data/vehicles';
import type { VehicleSim } from './vehicleSim';

const CREAM = '#efe5cf', RED = '#d3401d', PETROL = '#143c46', DARK = '#1d1c1b', METAL = '#8b8a86';

const lambert = (color: string, extra: THREE.MeshLambertMaterialParameters = {}) =>
  new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });

/** Extrusão lateral: pontos (para a frente, altura) → sólido centrado com a largura dada. */
function sideExtrude(shape: THREE.Shape, width: number, bevel = 0): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: width - bevel * 2,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 1,
    curveSegments: 10,
  });
  g.translate(0, 0, -(width - bevel * 2) / 2);
  g.rotateY(Math.PI / 2); // x da forma → -z
  return g;
}

function poly(points: [number, number][]): THREE.Shape {
  return new THREE.Shape(points.map(([a, b]) => new THREE.Vector2(a, b)));
}

/** Tronco de pirâmide de base e topo retangulares [x½, z frente, z trás, y]. */
function frustum(b: [number, number, number, number], t: [number, number, number, number]): THREE.BufferGeometry {
  const P = [
    [-b[0], b[3], b[1]], [b[0], b[3], b[1]], [b[0], b[3], b[2]], [-b[0], b[3], b[2]],
    [-t[0], t[3], t[1]], [t[0], t[3], t[1]], [t[0], t[3], t[2]], [-t[0], t[3], t[2]],
  ];
  const F = [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 6, 7]];
  const pos: number[] = [];
  for (const [a, c, d, e] of F) for (const i of [a, d, c, a, e, d]) pos.push(...P[i]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

function plate(text: string, bg: string, fg: string): THREE.MeshLambertMaterial {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 160;
  const x = c.getContext('2d')!;
  x.fillStyle = bg;
  x.fillRect(0, 0, 256, 160);
  x.fillStyle = fg;
  x.font = '900 132px "Arial Narrow", "Roboto Condensed", Arial, sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(text, 128, 88);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return new THREE.MeshLambertMaterial({ map: t });
}

function wheelGeometry(r: number, w: number): THREE.Group {
  const g = new THREE.Group(), rubber = lambert('#262421'), rim = lambert('#c9c4b8');
  const tyre = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.95, r * 0.95, w, 22), rubber);
  tyre.rotation.z = Math.PI / 2;
  const shoulders = new THREE.InstancedMesh(new THREE.BoxGeometry(w * 0.46, r * 0.1, r * 0.15), rubber, 40);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2, s = i % 2 ? 1 : -1;
    m.compose(
      new THREE.Vector3(s * w * 0.27, Math.cos(a) * r * 0.955, Math.sin(a) * r * 0.955),
      q.setFromEuler(e.set(a, 0, 0)),
      new THREE.Vector3(1, 1, 1),
    );
    shoulders.setMatrixAt(i, m);
  }
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.6, r * 0.6, w * 1.02, 16), rim);
  disc.rotation.z = Math.PI / 2;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.17, r * 0.17, w * 1.12, 6), lambert(RED));
  hub.rotation.z = Math.PI / 2;
  const holes = new THREE.InstancedMesh(new THREE.BoxGeometry(w * 1.035, r * 0.24, r * 0.15), lambert(DARK), 8);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    m.compose(new THREE.Vector3(0, Math.cos(a) * r * 0.39, Math.sin(a) * r * 0.39), q.setFromEuler(e.set(a, 0, 0)), new THREE.Vector3(1, 1, 1));
    holes.setMatrixAt(i, m);
  }
  g.add(tyre, shoulders, disc, hub, holes);
  g.traverse((o) => (o.castShadow = true));
  return g;
}

export class UltimateModel {
  readonly root = new THREE.Group();
  /** Peças escondidas na câmara interior. */
  private shell = new THREE.Group();
  readonly cockpit = new THREE.Group();
  private wheels: { yaw: THREE.Group; spin: THREE.Group; arm: THREE.Mesh; arm2: THREE.Mesh; shock: THREE.Mesh }[] = [];
  private steering = new THREE.Group();
  private brakeMat = new THREE.MeshBasicMaterial({ color: '#5b120a' });
  private screen: CanvasRenderingContext2D;
  private screenTex: THREE.CanvasTexture;
  private lastScreen = '';
  private speedScreen: THREE.Object3D[] = [];

  constructor(private spec: VehicleSpec, private hardpointY: number) {
    const add = (g: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0, parent: THREE.Object3D = this.shell) => {
      const o = new THREE.Mesh(g, m);
      o.position.set(x, y, z);
      o.castShadow = o.receiveShadow = true;
      parent.add(o);
      return o;
    };
    const body = new THREE.Group();
    this.root.add(body, this.shell);
    const cream = lambert(CREAM), red = lambert(RED), petrol = lambert(PETROL), dark = lambert(DARK), metal = lambert(METAL);
    const glass = new THREE.MeshPhongMaterial({ color: '#0f1a1e', specular: '#b9c9cc', shininess: 90, flatShading: true });

    // chassis e proteção inferior
    add(sideExtrude(poly([[-1.72, 0.0], [1.5, 0.0], [2.02, 0.26], [1.95, 0.5], [-1.85, 0.55], [-2.0, 0.3]]), 1.24), dark, 0, 0, 0, body);

    // carroçaria com cavas das rodas
    const R = 0.63, s = new THREE.Shape();
    s.moveTo(-0.84, 0.1);
    s.lineTo(0.84, 0.1);
    s.lineTo(0.87, 0.12);
    s.absarc(1.5, 0.05, R, Math.PI * 0.97, Math.PI * 0.12, true);
    s.lineTo(2.16, 0.32);
    s.lineTo(2.14, 0.52);
    s.lineTo(1.86, 0.7);
    s.lineTo(0.86, 0.86);
    s.lineTo(-1.25, 0.93);
    s.lineTo(-1.98, 0.86);
    s.lineTo(-2.08, 0.5);
    s.lineTo(-2.1, 0.3);
    s.absarc(-1.5, 0.05, R, Math.PI * 0.88, Math.PI * 0.03, true);
    add(sideExtrude(s, 1.86, 0.05), cream);

    // guarda-lamas salientes
    for (const zf of [1.5, -1.5]) {
      const f = new THREE.Shape();
      f.absarc(zf, 0.05, 0.76, 0.12, Math.PI - 0.12, false);
      f.absarc(zf, 0.05, 0.64, Math.PI - 0.12, 0.12, true);
      const g = sideExtrude(f, 0.24, 0.02);
      for (const k of [-1, 1]) add(g, red, k * 1.03, 0, 0);
    }
    // faixas e embaladeiras
    for (const k of [-1, 1]) {
      add(sideExtrude(poly([[-0.75, 0.42], [0.72, 0.42], [0.78, 0.62], [-0.95, 0.76]]), 0.02), petrol, k * 0.935, 0, 0);
      add(new THREE.BoxGeometry(0.1, 0.12, 1.55), dark, k * 0.95, 0.12, 0);
      const num = add(new THREE.PlaneGeometry(0.5, 0.31), plate('327', '#fffaf0', '#181513'), k * 0.965, 0.6, 0.02);
      num.rotation.y = (k * Math.PI) / 2;
      num.castShadow = false;
    }
    // capô: faixa e entradas de ar
    const hood = add(new THREE.BoxGeometry(0.62, 0.03, 1.0), petrol, 0, 0.835, -1.36);
    hood.rotation.x = -0.158;
    for (const k of [-1, 1]) {
      const v = add(new THREE.BoxGeometry(0.2, 0.05, 0.3), dark, k * 0.52, 0.835, -1.3);
      v.rotation.x = -0.158;
    }
    // habitáculo
    add(frustum([0.84, -1.0, 1.0, 0.86], [0.63, -0.26, 0.72, 1.33]), glass);
    add(frustum([0.655, -0.3, 0.78, 1.32], [0.6, -0.22, 0.7, 1.39]), cream);
    add(frustum([0.2, -0.26, 0.6, 1.38], [0.15, -0.05, 0.6, 1.56]), red);
    add(new THREE.BoxGeometry(0.3, 0.12, 0.02), dark, 0, 1.45, -0.2);
    const bar = (a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material, parent: THREE.Object3D = this.shell) => {
      const o = add(new THREE.CylinderGeometry(r, r, a.distanceTo(b), 6), m, 0, 0, 0, parent);
      o.position.copy(a).lerp(b, 0.5);
      o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      return o;
    };
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    for (const k of [-1, 1]) {
      bar(V(k * 0.84, 0.86, -1.0), V(k * 0.635, 1.34, -0.27), 0.034, cream);
      bar(V(k * 0.85, 0.88, 0.12), V(k * 0.64, 1.34, 0.12), 0.045, cream);
      bar(V(k * 0.84, 0.88, 1.0), V(k * 0.635, 1.34, 0.73), 0.045, cream);
      // para-lamas de borracha
      for (const z of [-0.8, 2.18]) add(new THREE.BoxGeometry(0.3, 0.34, 0.03), dark, k * 0.98, 0.02, z);
    }
    // traseira: roda suplente, asa e luzes
    const spare = wheelGeometry(spec.wheelRadius * 0.96, spec.wheelWidth * 0.9);
    spare.rotation.z = Math.PI / 2;
    spare.position.set(0, 1.0, 1.52);
    this.shell.add(spare);
    add(new THREE.BoxGeometry(1.56, 0.04, 0.32), red, 0, 1.36, 1.86).rotation.x = 0.12;
    for (const k of [-1, 1]) add(new THREE.BoxGeometry(0.04, 0.5, 0.3), petrol, k * 0.74, 1.12, 1.86);
    for (const k of [-1, 1]) add(new THREE.BoxGeometry(0.34, 0.09, 0.04), this.brakeMat, k * 0.68, 0.72, 2.1);
    const rn = add(new THREE.PlaneGeometry(0.44, 0.27), plate('327', '#fffaf0', '#181513'), 0, 0.62, 2.12);
    rn.castShadow = false;
    // frente: grelha, faróis e barra de luzes
    add(new THREE.BoxGeometry(0.9, 0.15, 0.05), dark, 0, 0.45, -2.17);
    const lamp = new THREE.MeshBasicMaterial({ color: '#fff4d2' });
    for (const k of [-1, 1]) {
      add(new THREE.BoxGeometry(0.32, 0.1, 0.05), lamp, k * 0.68, 0.55, -2.13);
      add(new THREE.CylinderGeometry(0.095, 0.095, 0.08, 10).rotateX(Math.PI / 2), lamp, k * 0.2, 0.69, -2.04);
      add(new THREE.CylinderGeometry(0.115, 0.1, 0.09, 10).rotateX(Math.PI / 2), petrol, k * 0.2, 0.69, -2.0);
      bar(V(k * 0.4, 0.26, -2.16), V(k * 0.4, 0.62, -2.18), 0.03, metal);
      // espelhos
      add(new THREE.BoxGeometry(0.2, 0.13, 0.08), red, k * 1.0, 1.0, -0.72);
    }
    bar(V(-0.75, 0.3, -2.18), V(0.75, 0.3, -2.18), 0.035, metal);

    // rodas, braços e amortecedores
    const unit = new THREE.CylinderGeometry(1, 1, 1, 6);
    for (const [k, z] of [[-1, spec.frontZ], [1, spec.frontZ], [-1, spec.rearZ], [1, spec.rearZ]]) {
      const yaw = new THREE.Group(), spin = wheelGeometry(spec.wheelRadius, spec.wheelWidth);
      yaw.position.set(k * spec.halfTrack, 0, z);
      yaw.add(spin);
      this.root.add(yaw);
      const mk = (m: THREE.Material) => {
        const o = new THREE.Mesh(unit, m);
        o.castShadow = true;
        this.root.add(o);
        return o;
      };
      this.wheels.push({ yaw, spin, arm: mk(metal), arm2: mk(metal), shock: mk(red) });
    }

    // --- interior ---
    const cp = this.cockpit;
    this.root.add(cp);
    const soft = lambert('#4a4640', { emissive: '#1c1a17' }), frame = lambert('#38342f', { emissive: '#16130f' });
    add(new THREE.BoxGeometry(1.7, 0.8, 0.5), soft, 0, 0.55, -0.67, cp);
    add(new THREE.BoxGeometry(0.7, 0.07, 0.4), frame, -0.36, 0.97, -0.62, cp);
    add(new THREE.BoxGeometry(1.7, 0.05, 1.2), frame, 0, 1.5, 0.22, cp);
    add(new THREE.BoxGeometry(1.7, 0.05, 1.6), dark, 0, 0.15, 0.2, cp);
    add(sideExtrude(poly([[0.92, 0.84], [1.95, 0.7], [1.95, 0.5], [0.92, 0.5]]), 1.7), cream, 0, -0.02, 0, cp);
    const h2 = add(new THREE.BoxGeometry(0.62, 0.02, 1.0), petrol, 0, 0.79, -1.42, cp);
    h2.rotation.x = -0.14;
    for (const k of [-1, 1]) {
      bar(V(k * 0.88, 0.84, -1.0), V(k * 0.76, 1.5, -0.36), 0.032, frame, cp);
      bar(V(k * 0.88, 0.9, 0.35), V(k * 0.76, 1.5, 0.35), 0.04, frame, cp);
      add(new THREE.BoxGeometry(0.05, 0.42, 1.5), soft, k * 0.86, 0.66, 0.0, cp);
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.017, 6, 24), frame);
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.045, 0.02), metal);
    const mark = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.036, 0.037), red);
    mark.position.y = 0.17;
    this.steering.add(ring, spoke, mark);
    const column = new THREE.Group();
    column.position.set(-0.34, 0.93, -0.32);
    column.rotation.x = -0.35;
    column.add(this.steering);
    cp.add(column);
    const c = document.createElement('canvas');
    c.width = 320;
    c.height = 200;
    this.screen = c.getContext('2d')!;
    this.screenTex = new THREE.CanvasTexture(c);
    this.screenTex.colorSpace = THREE.SRGBColorSpace;
    const scr = this.speedScreen[0] = add(new THREE.PlaneGeometry(0.3, 0.19), new THREE.MeshBasicMaterial({ map: this.screenTex }), 0.1, 1.1, -0.42, cp);
    scr.rotation.set(-0.2, -0.22, 0);
    this.speedScreen[1] = add(new THREE.BoxGeometry(0.33, 0.22, 0.03), dark, 0.103, 1.098, -0.44, cp);
    this.speedScreen[1].rotation.set(-0.2, -0.22, 0);
    cp.visible = false;
  }

  /** Tablet do roadbook à direita do volante. */
  mountRoadbook(tex: THREE.Texture) {
    const h = 0.4, w = (h * 720) / 860;
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }));
    const b = new THREE.Mesh(new THREE.BoxGeometry(w + 0.025, h + 0.025, 0.02), new THREE.MeshLambertMaterial({ color: '#1d1c1b' }));
    b.position.z = -0.012;
    const g = new THREE.Group();
    g.add(p, b);
    g.position.set(0.07, 1.06, -0.38);
    g.rotation.set(-0.12, -0.3, 0);
    this.cockpit.add(g);
    for (const o of this.speedScreen) o.position.x = 0.5;
  }

  setInterior(on: boolean) {
    this.cockpit.visible = on;
    this.shell.visible = !on;
  }

  update(sim: VehicleSim, dt: number) {
    const a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const link = (m: THREE.Mesh, r: number) => {
      m.position.copy(a).lerp(b, 0.5);
      m.scale.set(r, a.distanceTo(b), r);
      m.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize());
    };
    sim.wheels.forEach((w, i) => {
      const o = this.wheels[i], y = this.hardpointY - w.len, k = Math.sign(w.x);
      o.yaw.position.y += (y - o.yaw.position.y) * Math.min(1, dt * 40);
      o.yaw.rotation.y = -w.steer;
      o.spin.rotation.x = -w.spin;
      const wy = o.yaw.position.y;
      for (const [m, dz] of [[o.arm, -0.2], [o.arm2, 0.2]] as const) {
        a.set(k * 0.5, 0.1, w.z + dz);
        b.set(k * (this.spec.halfTrack - 0.12), wy - 0.03, w.z);
        link(m, 0.032);
      }
      a.set(k * 0.52, 0.62, w.z + 0.12);
      b.set(k * (this.spec.halfTrack - 0.24), wy, w.z + 0.04);
      link(o.shock, 0.05);
    });
    this.steering.rotation.z = -sim.steerAngle * 4;
  }

  setBrake(on: boolean) {
    this.brakeMat.color.set(on ? '#ff2a12' : '#5b120a');
  }

  drawScreen(speed: number, cap: number, gear: string) {
    const id = `${speed}|${cap}|${gear}`;
    if (!this.cockpit.visible || id === this.lastScreen) return;
    this.lastScreen = id;
    const x = this.screen;
    x.fillStyle = '#f4ecd9';
    x.fillRect(0, 0, 320, 200);
    x.fillStyle = '#1a1611';
    x.textBaseline = 'alphabetic';
    x.textAlign = 'left';
    x.font = '700 24px Arial, sans-serif';
    x.fillText('CAP', 16, 34);
    x.fillText('km/h', 16, 122);
    x.textAlign = 'right';
    x.font = '900 82px "Arial Narrow", Arial, sans-serif';
    x.fillText(String(cap).padStart(3, '0') + '°', 306, 82);
    x.fillText(String(speed), 306, 182);
    x.fillStyle = RED;
    x.font = '900 48px Arial, sans-serif';
    x.textAlign = 'left';
    x.fillText(gear, 16, 182);
    x.fillStyle = '#1a1611';
    x.fillRect(0, 95, 320, 4);
    this.screenTex.needsUpdate = true;
  }
}
