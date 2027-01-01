import { afterEach, describe, expect, it } from 'vitest';
import { VEHICLES, vehicleById, type VehicleId } from '../src/data/vehicles';
import type { BikeSim } from '../src/physics';
import { bench, braking, circle } from './bench';

const open: { dispose(): void }[] = [];
const keep = <T extends { phys: { dispose(): void } }>(b: T) => (open.push(b.phys), b);
afterEach(() => open.splice(0).forEach((p) => p.dispose()));
const report = (...a: unknown[]) => process.env.RELATORIO && console.log(...a);

/** Alvos em gravilha: massa em andamento (kg), 0–100 (s), 100–0 (m) e limite no círculo de 50 m (km/h). Estimativas por classe, ver docs/fisica.md. */
const ALVOS: Partial<Record<VehicleId, { massa: [number, number]; arranque: [number, number]; travagem: [number, number]; circulo: [number, number]; ponta: number }>> = {
  mota: { massa: [255, 275], arranque: [7, 11], travagem: [58, 80], circulo: [42, 62], ponta: 160 },
  stock: { massa: [2600, 2750], arranque: [8, 11], travagem: [65, 85], circulo: [54, 66], ponta: 170 },
  challenger: { massa: [1150, 1230], arranque: [5.5, 8], travagem: [60, 80], circulo: [54, 66], ponta: 135 },
  ssv: { massa: [1200, 1290], arranque: [7, 9.5], travagem: [62, 82], circulo: [54, 66], ponta: 125 },
  camiao: { massa: [9600, 9900], arranque: [9, 13], travagem: [70, 95], circulo: [50, 62], ponta: 135 },
};

describe.each(VEHICLES.filter((v) => v.id !== 'ultimate'))('$nome', (v) => {
  const A = ALVOS[v.id]!, inside = (x: number, [a, b]: [number, number]) => (expect(x).toBeGreaterThan(a), expect(x).toBeLessThan(b));

  it('pesa, arranca, trava e curva dentro dos alvos', async () => {
    const b = keep(await braking(undefined, v)), c = keep(await circle(v.bike ? { tc: true, abs: true, esc: true } : {}, v));
    report(v.id, { massa: b.car.mass, arranque: b.t, travagem: b.d, circulo: c.v });
    inside(b.car.mass, A.massa);
    inside(b.t, A.arranque);
    inside(b.d, A.travagem);
    inside(c.v, A.circulo);
  }, 30000);

  it('não passa do limite de velocidade da classe', async () => {
    expect(v.topSpeed * 3.6).toBeCloseTo(A.ponta, -0.5);
    const { car, run } = keep(await bench('reta', { tc: true }, v));
    let top = 0;
    run(26, () => ({ throttle: 1 }), () => void (top = Math.max(top, car.forwardSpeed * 3.6)));
    report(v.id, 'ponta', top);
    expect(top).toBeLessThan(A.ponta * 1.02);
    expect(top).toBeGreaterThan(A.ponta * 0.9);
  }, 20000);

  it('segura-se numa rampa de 15° e absorve uma queda de 1 m', async () => {
    const r = keep(await bench('rampa', {}, v));
    r.run(5, () => ({ throttle: 0.6 }), () => r.car.curr.z < 235);
    r.run(4, () => ({ brake: 1 }));
    const s = { ...r.car.curr };
    r.run(15, () => ({ brake: 1 }));
    expect(Math.hypot(r.car.curr.x - s.x, r.car.curr.y - s.y, r.car.curr.z - s.z)).toBeLessThan(0.02);
    const { car, run } = keep(await bench('reta', {}, v));
    run(3, () => ({ brake: 1 }));
    const y = car.curr.y, t = car.body.translation(), ys: number[] = [];
    car.body.setTranslation({ x: t.x, y: t.y + 1, z: t.z }, true);
    run(4, () => ({ brake: 1 }), () => void ys.push(car.curr.y - y));
    const peaks = ys.slice(1, -1).filter((q, i) => (q - ys[i]) * (ys[i + 2] - q) < 0 && Math.abs(q) > 0.02);
    report(v.id, 'queda', peaks);
    expect(peaks.length / 2).toBeLessThan(2);
    expect(Math.max(...ys.slice(-120).map(Math.abs))).toBeLessThan(0.02);
  }, 20000);
});

describe('mota', () => {
  const moto = vehicleById('mota');
  const ride = async (at: 'reta' | 'lombas' = 'reta', aids = {}) => {
    const b = keep(await bench(at, aids, moto));
    return { ...b, car: b.car as BikeSim };
  };

  it('inclina o que a curva pede: tan(inclinação) = v²/(g·R)', async () => {
    const { car, run } = await ride();
    run(6, () => ({ throttle: 1 }), () => car.speed > 15);
    const was: number[] = [], yaw: number[] = [];
    run(4, () => ({ steer: 0.5, throttle: 0.25 }), (t) => {
      if (t > 2) {
        was.push(Math.tan(car.lean));
        yaw.push((-car.body.angvel().y * car.speed) / 9.81);
      }
    });
    const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
    report('inclinação', mean(was), mean(yaw));
    expect(car.fallen).toBe(false);
    expect(mean(was)).toBeGreaterThan(0.12);
    expect(mean(was) / mean(yaw)).toBeGreaterThan(0.8);
    expect(mean(was) / mean(yaw)).toBeLessThan(1.25);
  });

  it('aguenta ondulação e mudanças de direção sem cair', async () => {
    const { car, run } = await ride('lombas', { tc: true, abs: true, esc: true });
    run(12, (t) => ({ throttle: 0.5, steer: Math.sin(t * 1.1) * 0.25 }));
    expect(car.fallen).toBe(false);
  });

  it('cai quando a empurram para lá do que o piloto segura, e só volta a andar depois de a levantarem', async () => {
    const { car, run } = await ride();
    run(5, () => ({ throttle: 1 }), () => car.speed > 12);
    const f = car.body.rotation(), a = car.body.angvel();
    expect(f).toBeTruthy();
    // pancada de lado: 5 rad/s de rolamento (o eixo da mota aponta para -z)
    car.body.setAngvel({ x: a.x, y: a.y, z: a.z - 5 }, true);
    run(2, () => ({ throttle: 1 }), () => car.fallen);
    expect(car.fallen).toBe(true);
    run(5, () => ({ throttle: 1 }));
    expect(car.speed).toBeLessThan(2);
    car.place(car.curr.x, car.curr.z, 0, -1);
    run(3, () => ({ throttle: 1 }));
    expect(car.speed).toBeGreaterThan(6);
  });

  it('no ar, o piloto só troca rotação com o próprio corpo', async () => {
    const { car, run } = await ride();
    run(1, () => ({}));
    const t = car.body.translation();
    car.body.setTranslation({ x: t.x, y: 80, z: t.z }, true);
    car.body.setAngvel({ x: 0.8, y: 0, z: 0 }, true);
    const I = moto.phys.inertia[0], total = () => I * car.body.angvel().x + 11 * car.swing.wp;
    run(0.1, () => ({}));
    const L = total();
    run(0.5, () => ({}));
    expect(Math.abs(car.body.angvel().x)).toBeLessThan(0.7);
    expect(Math.abs(total() - L)).toBeLessThan(0.15 * I * 0.8);
  });
});
