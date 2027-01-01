import * as THREE from 'three';
import { expect, it } from 'vitest';
import { Panels } from '../src/vehicle/panels';

/** Carro de caixas: capô à frente e uma porta de cada lado. */
function car() {
  const p = new Panels(), fallen: THREE.Group[] = [], make = (n: string, x: number, z: number) => {
    const g = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, 0.8));
    m.position.set(x, 0.6, z);
    g.add(m);
    p.add(n, g);
    return g;
  };
  const capot = make('capot', 0, -1.5), left = make('porta_e', -0.9, 0), right = make('porta_d', 0.9, 0);
  p.onShed = (g) => fallen.push(g);
  return { p, fallen, capot, left, right, hit: (dv: number, x: number, z: number) => p.hit({ dv, x, z }, 0.9, -2, 2) };
}

it('uma pancada leve só amolga, sem soltar nada', () => {
  const c = car();
  c.hit(2.5, 0, -1);
  for (let i = 0; i < 300; i++) c.p.update(1 / 60, 3, 20);
  expect(c.p.dents[0].z).toBeCloseTo(-2);
  expect(c.p.dents[0].w).toBeGreaterThan(0);
  expect(c.fallen).toHaveLength(0);
  expect(c.capot.quaternion.w).toBe(1);
});
it('pancadas fortes à direita levam a porta direita e deixam a esquerda', () => {
  const c = car();
  for (let i = 0; i < 3; i++) c.hit(10, 1, 0);
  expect(c.fallen).toEqual([c.right]);
});
it('uma peça solta abana dentro da abertura da dobradiça', () => {
  const c = car();
  c.hit(9, 0, -1);
  let most = 0;
  for (let i = 0; i < 240; i++) {
    c.p.update(1 / 60, i % 30 ? 2 : 20, 15);
    most = Math.max(most, 2 * Math.acos(Math.min(1, c.capot.quaternion.w)));
  }
  expect(most).toBeGreaterThan(0.02);
  expect(most).toBeLessThanOrEqual(0.51);
});
it('as amolgadelas não passam do limite por mais que se bata', () => {
  const c = car();
  for (let i = 0; i < 40; i++) c.hit(20, 0, -1);
  for (const d of c.p.dents) expect(d.w).toBeLessThanOrEqual(0.26);
});
