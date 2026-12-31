import { describe, expect, it } from 'vitest';
import { rivalsFor } from '../src/data/rivals';
import { STAGES } from '../src/data/stages';
import { VEHICLES } from '../src/data/vehicles';
import {
  finishStage, general, isRefuge, isSpecial, newRally, nextDay, PLAYER, position, repairPart, rivalsToday, rowTotal, simulateRivals, stageRanking, startOrder, today, useKit, type Rally,
} from '../src/rally/rally';
import { Save } from '../src/save/storage';

function memory() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
}
const worn = () => ({ parts: { suspensao: 0.6, motor: 0.3, direcao: 0.5 }, tyres: [0.5, 1, 0, 0.8] });
/** Avança até à jornada `id`, sempre com `f` × tempo de referência. */
function until(r: Rally, id: string, f = 1.05) {
  while (today(r).id !== id) {
    if (isSpecial(today(r)) && r.fase === 'antes') finishStage(r, { t: today(r).gen!.ref * f, p: 0 }, worn());
    nextDay(r);
  }
}

describe('adversários', () => {
  it('há 15 por categoria, todos com nomes diferentes', () => {
    const names = VEHICLES.flatMap((v) => rivalsFor(v.id).map((r) => r.nome));
    expect(names).toHaveLength(90);
    expect(new Set(names).size).toBe(90);
  });
  it('os tempos são deterministas e realistas', () => {
    const s = STAGES.find((q) => q.id === '5')!;
    const a = simulateRivals(s, 'ultimate', 'normal', 42), b = simulateRivals(s, 'ultimate', 'normal', 42);
    expect(a).toEqual(b);
    expect(simulateRivals(s, 'ultimate', 'normal', 43)).not.toEqual(a);
    const best = Math.min(...a.map(rowTotal));
    expect(best / s.gen!.ref).toBeGreaterThan(0.92);
    expect(best / s.gen!.ref).toBeLessThan(1.08);
    const mean = (l: 'facil' | 'lenda') => simulateRivals(s, 'ultimate', l, 42).reduce((q, r) => q + r.t, 0);
    expect(mean('facil')).toBeGreaterThan(mean('lenda'));
  });
  it('ao longo do rali há desistências, mas a maioria chega', () => {
    let out = 0;
    for (let seed = 0; seed < 20; seed++) {
      const r = newRally('ssv', 'normal', seed);
      until(r, '12');
      out += general(r.results).filter((q) => q.out).length;
    }
    expect(out / 20).toBeGreaterThan(0.8);
    expect(out / 20).toBeLessThan(5);
  });
});

describe('classificação', () => {
  it('a geral soma tempos e penalizações de todas as especiais', () => {
    const r = newRally('ultimate', 'normal', 7);
    finishStage(r, { t: 150, p: 30 }, worn());
    nextDay(r);
    finishStage(r, { t: 200.25, p: 60 }, worn());
    const g = general(r.results), me = g.find((q) => q.id === PLAYER)!;
    expect(me.t).toBeCloseTo(350.3);
    expect(me.p).toBe(90);
    for (let i = 1; i < g.length; i++) if (g[i].out === g[i - 1].out) expect(rowTotal(g[i])).toBeGreaterThanOrEqual(rowTotal(g[i - 1]));
    for (const q of g) expect(rowTotal(q)).toBeCloseTo(r.results.reduce((a, s) => a + (s.rows.find((w) => w.id === q.id) ? rowTotal(s.rows.find((w) => w.id === q.id)!) : 0), 0));
  });
  it('a ordem de partida segue o resultado anterior', () => {
    const r = newRally('mota', 'normal', 3);
    expect(startOrder(r).indexOf(PLAYER)).toBe(7);
    finishStage(r, { t: 10, p: 0 }, worn());
    expect(position(stageRanking(r.results[0]), PLAYER)).toBe(1);
    nextDay(r);
    expect(startOrder(r)[0]).toBe(PLAYER);
  });
  it('quem desistiu não volta a partir', () => {
    for (let seed = 0; seed < 40; seed++) {
      const r = newRally('camiao', 'normal', seed);
      until(r, '9');
      const gone = general(r.results).filter((q) => q.out).map((q) => q.id);
      if (!gone.length) continue;
      const ids = rivalsToday(r).map((q) => q.id);
      for (const id of gone) expect(ids).not.toContain(id);
      return;
    }
    throw new Error('nenhuma desistência em 40 ralis');
  });
});

describe('bivouac e maratona', () => {
  it('o tempo de assistência é limitado', () => {
    const r = newRally('ultimate', 'normal', 1);
    finishStage(r, { t: 150, p: 0 }, worn());
    expect(r.service).toBe(60);
    expect(repairPart(r, 'suspensao', 100)).toBe(33);
    expect(r.car.parts.suspensao).toBe(0);
    expect(repairPart(r, 'motor', 10)).toBe(10);
    expect(repairPart(r, 'direcao', 100)).toBe(17);
    expect(r.service).toBe(0);
    expect(r.car.parts.direcao).toBeGreaterThan(0);
    expect(r.car.tyres).toEqual([1, 1, 1, 1]);
  });
  it('no refúgio não há assistência, só as peças levadas', () => {
    const r = newRally('ultimate', 'normal', 1);
    until(r, '8');
    finishStage(r, { t: 400, p: 0 }, worn());
    expect(isRefuge(r)).toBe(true);
    expect(repairPart(r, 'motor', 30)).toBe(0);
    expect(r.car.tyres[2]).toBe(0);
    expect(useKit(r, 'suspensao')).toBe(true);
    expect(useKit(r, 'suspensao')).toBe(false);
    expect(useKit(r, 'motor')).toBe(false);
    expect(r.car.parts.suspensao).toBeCloseTo(0.15);
    expect(useKit(r, 'pneu')).toBe(true);
    expect(r.car.tyres[2]).toBe(1);
  });
  it('o descanso repara tudo e o rali chega ao fim', () => {
    const r = newRally('stock', 'facil', 9);
    until(r, 'D');
    expect(r.car.parts.suspensao).toBe(0);
    until(r, '12');
    finishStage(r, { t: 140, p: 0 }, worn());
    nextDay(r);
    expect(r.fase).toBe('fim');
    expect(r.results).toHaveLength(13);
  });
});

describe('gravação', () => {
  it('retoma o rali tal como ficou, em qualquer jornada', () => {
    const store = memory(), r = newRally('ssv', 'lenda', 99);
    for (;;) {
      new Save(store).saveRally(r);
      const back = new Save(store).loadRally();
      expect(back).toEqual(r);
      if (r.fase === 'fim') break;
      if (isSpecial(today(r)) && r.fase === 'antes') {
        expect(rivalsToday(back!)).toEqual(rivalsToday(r));
        finishStage(r, { t: 300, p: 10 }, worn());
      } else nextDay(r);
    }
  });
  it('ignora gravações corrompidas e armazenamento bloqueado', () => {
    const store = memory();
    const s = new Save(store);
    for (const bad of ['{', 'null', '{"v":1}', JSON.stringify({ ...newRally('mota', 'normal', 1), day: 5 })]) {
      store.m.set('rd27.rali', bad);
      expect(s.loadRally()).toBeNull();
    }
    const boom = () => {
      throw new Error('bloqueado');
    };
    const broken = new Save({ getItem: boom, setItem: boom, removeItem: boom });
    expect(broken.saveRally(newRally('mota', 'normal', 1))).toBe(false);
    expect(broken.loadRally()).toBeNull();
    expect(broken.loadOptions().level).toBe('normal');
  });
  it('só guarda recordes melhores', () => {
    const s = new Save(memory());
    expect(s.record('5.mota', 300)).toBe(true);
    expect(s.record('5.mota', 310)).toBe(false);
    expect(s.best('5.mota')).toBe(300);
  });
});
