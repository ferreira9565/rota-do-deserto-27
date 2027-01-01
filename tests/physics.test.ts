import { afterEach, describe, expect, it } from 'vitest';
import { ULTIMATE } from '../src/data/vehicles';
import { NO_AIDS } from '../src/physics/aids';
import { FixedClock, STEP } from '../src/physics/clock';
import { Ruts } from '../src/physics/ruts';
import { gripCurve } from '../src/physics/tyre';
import { NO_INPUT } from '../src/vehicle/vehicleSim';
import { accelerate, bench, braking, circle } from './bench';

const open: { dispose(): void }[] = [];
const keep = <T extends { phys: { dispose(): void } }>(b: T) => (open.push(b.phys), b);
afterEach(() => open.splice(0).forEach((p) => p.dispose()));
const report = (...a: unknown[]) => process.env.RELATORIO && console.log(...a);

describe('alvos de física do Ultimate', () => {
  it('pesa cerca de 2400 kg em ordem de marcha e alivia com o combustível', async () => {
    const b = keep(await accelerate());
    const full = ULTIMATE.phys!.mass;
    expect(full.dry + full.crew + full.spares + full.fuel).toBe(2400);
    expect(b.car.mass).toBeLessThan(2400);
    expect(b.car.body.mass()).toBeCloseTo(b.car.mass, -1);
  });

  it('0–100 km/h em gravilha entre 5,5 e 7,5 s, com e sem controlo de tração', async () => {
    for (const aids of [{ tc: true }, { tc: false }]) {
      const { t } = keep(await accelerate(aids));
      report('0–100', aids, t);
      expect(t).toBeGreaterThan(5.5);
      expect(t).toBeLessThan(7.5);
    }
  });

  it('trava de 100 a 0 em gravilha em 60 a 80 m, com e sem ABS', async () => {
    for (const aids of [{ abs: true }, { abs: false }]) {
      const { d } = keep(await braking(aids));
      report('travagem', aids, d);
      expect(d).toBeGreaterThan(60);
      expect(d).toBeLessThan(80);
    }
  });

  it('o limite num círculo de 50 m em gravilha fica entre 55 e 68 km/h', async () => {
    const { v } = keep(await circle());
    report('círculo', v);
    expect(v).toBeGreaterThan(55);
    expect(v).toBeLessThan(68);
  }, 20000);

  it('parado numa rampa de 15° com o travão, não escorrega nem treme durante 60 s', async () => {
    const { car, run } = keep(await bench('rampa'));
    run(5, () => ({ throttle: 0.6 }), () => car.curr.z < 235);
    run(4, () => ({ brake: 1 }));
    const q = car.curr, s = { ...q }, pitch = Math.asin(2 * (q.qw * q.qx - q.qy * q.qz)) * 57.3;
    expect(pitch).toBeGreaterThan(13);
    let v = 0, w = 0;
    run(60, () => ({ brake: 1 }), () => {
      const a = car.body.angvel();
      v = Math.max(v, car.speed);
      w = Math.max(w, Math.hypot(a.x, a.y, a.z));
    });
    const d = Math.hypot(car.curr.x - s.x, car.curr.y - s.y, car.curr.z - s.z);
    report('rampa', { pitch, d, v, w });
    expect(d).toBeLessThan(0.01);
    expect(v).toBeLessThan(0.005);
    expect(w).toBeLessThan(0.005);
  }, 20000);

  it('cai de 1 m, absorve sem capotar e estabiliza em menos de 2 oscilações', async () => {
    const { car, run } = keep(await bench('reta'));
    run(3, () => ({ brake: 1 }));
    const y = car.curr.y, t = car.body.translation(), ys: number[] = [];
    car.body.setTranslation({ x: t.x, y: t.y + 1, z: t.z }, true);
    let up = 1;
    run(4, () => ({ brake: 1 }), () => {
      const c = car.curr;
      ys.push(c.y - y);
      up = Math.min(up, 1 - 2 * (c.qx ** 2 + c.qz ** 2));
    });
    // extremos maiores do que 2 cm depois do impacto: cada par é uma oscilação
    const peaks = ys.slice(1, -1).filter((v, i) => (v - ys[i]) * (ys[i + 2] - v) < 0 && Math.abs(v) > 0.02);
    report('queda', peaks);
    expect(peaks.length / 2).toBeLessThan(2);
    expect(Math.max(...ys.slice(-120).map(Math.abs))).toBeLessThan(0.02);
    expect(up).toBeGreaterThan(0.99);
  });

  it('na duna mole sobe com pressão baixa e balanço; parado e com pressão alta atasca', async () => {
    const climb = async (p: 0 | 2, kmh: number) => {
      const { car, run } = keep(await bench('duna', { tc: false }));
      car.pressure = p;
      run(1, () => ({}));
      car.body.setLinvel({ x: 0, y: 0, z: -kmh / 3.6 }, true);
      for (const w of car.wheels) w.omega = kmh / 3.6 / ULTIMATE.wheelRadius;
      run(20, () => ({ throttle: 1 }), () => car.stuck || car.curr.z < 216);
      return { top: car.curr.z < 219, stuck: car.stuck };
    };
    const good = await climb(0, 55), bad = await climb(2, 0);
    expect(good).toEqual({ top: true, stuck: false });
    expect(bad).toEqual({ top: false, stuck: true });
  }, 20000);

  it('dá o mesmo resultado a 30, 60 e 144 fps', async () => {
    const ends: string[] = [];
    for (const fps of [30, 60, 144]) {
      const { car, tick } = keep(await bench('lombas', { tc: true, abs: true, esc: true })), clock = new FixedClock();
      let n = 0;
      for (let f = 0; f < fps * 8; f++)
        clock.advance(1 / fps, () => {
          const t = n++ * STEP;
          tick({ ...NO_INPUT, throttle: t < 5 ? 0.8 : 0, brake: t > 6 ? 0.7 : 0, steer: Math.sin(t * 1.3) * 0.15 });
        });
      expect(n).toBe(960);
      ends.push(JSON.stringify(car.curr));
    }
    expect(ends[1]).toBe(ends[0]);
    expect(ends[2]).toBe(ends[0]);
  }, 20000);
});

describe('componentes', () => {
  it('a curva do pneu tem o pico em 1 e cai a deslizar', () => {
    for (const slide of [0.8, 0.9, 0.95]) {
      expect(gripCurve(1, slide)).toBeCloseTo(1, 2);
      expect(gripCurve(0.4, slide)).toBeLessThan(0.95);
      expect(gripCurve(8, slide)).toBeLessThan(gripCurve(2, slide));
      expect(gripCurve(200, slide)).toBeCloseTo(slide, 1);
    }
  });

  it('no ar só atuam a gravidade, a resistência do ar e a inércia das rodas', async () => {
    const { car, run } = keep(await bench('reta', { ...NO_AIDS, auto: true }));
    const t = car.body.translation();
    car.body.setTranslation({ x: t.x, y: 60, z: t.z }, true);
    // rotação em torno do eixo transversal: principal, por isso constante sem binários
    car.body.setAngvel({ x: 0.5, y: 0, z: 0 }, true);
    run(0.3, () => ({}));
    const a = car.body.angvel(), vy = car.body.linvel().y;
    run(1.2, () => ({ steer: 1 }));
    const b = car.body.angvel();
    expect(b.x).toBeCloseTo(a.x, 2);
    expect(Math.abs(b.y) + Math.abs(b.z)).toBeLessThan(0.01);
    expect(car.body.linvel().y - vy).toBeCloseTo(-9.81 * 1.2, 0);
    // acelerar no ar levanta o nariz; travar baixa-o
    const x0 = car.body.angvel().x;
    run(0.4, () => ({ throttle: 1 }));
    const x1 = car.body.angvel().x;
    run(0.4, () => ({ brake: 1 }));
    expect(x1).toBeGreaterThan(x0 + 0.02);
    expect(car.body.angvel().x).toBeLessThan(x1 - 0.02);
  });

  it('sem ABS as rodas bloqueiam; sem controlo de tração patinam', async () => {
    const lock = async (abs: boolean) => {
      const { car, run } = keep(await accelerate({ abs }));
      let n = 0;
      run(1.5, () => ({ brake: 1 }), () => void (n += car.wheels.filter((w) => w.omega < 0.5).length));
      return n;
    };
    expect(await lock(false)).toBeGreaterThan(300);
    expect(await lock(true)).toBeLessThan(40);
    const spin = async (tc: boolean) => {
      const { car, run } = keep(await bench('reta', { tc }));
      let most = 0;
      run(1.5, () => ({ throttle: 1 }), () => void (most = Math.max(most, ...car.wheels.map((w) => w.slip))));
      return most;
    };
    const on = await spin(true), off = await spin(false);
    report({ on, off });
    expect(off).toBeGreaterThan(on);
  });

  it('a caixa manual só muda quando se pede', async () => {
    const { car, run } = keep(await bench('reta', { auto: false }));
    run(3, () => ({ throttle: 1 }));
    expect(car.gear).toBe(0);
    run(0.1, (t) => ({ throttle: 1, shift: t === 0 ? 1 : 0 }));
    expect(car.gear).toBe(1);
  });

  it('os sulcos ficam na areia e quem passa depois anda mais com o mesmo gás', async () => {
    const r = new Ruts();
    r.press(10, 20, 0.1);
    expect(r.depth(10.1, 20.1)).toBeCloseTo(0.1);
    expect(r.depth(12, 20)).toBe(0);
    const { car, run } = keep(await bench('duna'));
    const pass = () => {
      car.place(-260, 335, 0, -1);
      let rut = 0;
      run(3, () => ({ throttle: 0.35 }), () => void (rut = Math.max(rut, car.ruts.depth(car.wheels[0].contact.x, car.wheels[0].contact.z))));
      return { andou: 335 - car.curr.z, rut };
    };
    const first = pass(), second = pass();
    report({ first, second });
    expect(first.rut).toBeGreaterThan(0.01);
    expect(second.andou).toBeGreaterThan(first.andou * 1.2);
  });
});
