import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { STAGES } from '../src/data/stages';
import { VEHICLES } from '../src/data/vehicles';
import { finishStage, newRally, rivalsToday } from '../src/rally/rally';
import { DEFAULTS } from '../src/save/storage';
import { bivouacScreen, dayScreen, optionsScreen, setupScreen, titleScreen } from '../src/ui/screens';
import { nearest } from '../src/ui/roam';
import { figures, header, photo, stageCard, strip, vehicleCard } from '../src/ui/showroom';

const specials = STAGES.filter((s) => s.gen), ids = (h: string) => [...h.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
const played = () => {
  const r = newRally('stock', 'normal', 7);
  finishStage(r, { t: rivalsToday(r)[0].t, p: 10 }, { parts: { suspensao: 0.5, motor: 0.1, direcao: 0.9 }, tyres: [1, 1, 1, 1] });
  return r;
};

describe('menus', () => {
  it('tira as notas da ficha do modelo físico, entre 0 e 10, sem dois veículos iguais', () => {
    const all = VEHICLES.map((v) => figures(v));
    for (const f of all) for (const [n, k] of f.notas) expect(k, n).toBeGreaterThan(0), expect(k, n).toBeLessThanOrEqual(10);
    expect(new Set(all.map((f) => f.notas.map((q) => q[1]).join())).size).toBe(VEHICLES.length);
    const by = (id: string) => figures(VEHICLES.find((v) => v.id === id)!);
    expect(by('mota').tracao).toBe('Traseira');
    expect(by('camiao').kg).toBeGreaterThan(9000);
    expect(by('ultimate').notas[0][1]).toBeGreaterThan(by('ssv').notas[0][1]);
  });

  it('mostra os seis veículos e marca o que está em prova', () => {
    const r = played();
    expect(strip('mota', r).match(/data-v=/g)).toHaveLength(6);
    expect(strip('mota', r)).toMatch(/data-v="stock"[^]*?Em prova/);
    expect(strip('mota', null)).not.toContain('Em prova');
    expect(vehicleCard('ssv')).toContain('cv');
  });

  it('tem imagem para cada veículo e para cada jornada', () => {
    for (const v of VEHICLES) expect(existsSync(`public/miniaturas/${v.id}.webp`), v.id).toBe(true);
    for (const s of STAGES) expect(existsSync(`public/${photo(s).replace('./', '')}`), s.id).toBe(true);
  });

  it('só oferece continuar quando há rali, com o progresso certo', () => {
    expect(ids(titleScreen(null, 'ultimate'))).not.toContain('b-continuar');
    const h = titleScreen(played(), 'ultimate');
    expect(ids(h)).toContain('b-continuar');
    expect(h).toContain(`1 de ${STAGES.length} jornadas`);
    expect(h).toContain('Projeto de fãs não oficial.');
    expect(header('Oficina', played(), 'normal', 0)).toContain('Geral');
    expect(header('Oficina', null, 'normal', 3)).toContain(`3 de ${specials.length}`);
  });

  it('lista todas as especiais e avisa do que cada uma tem', () => {
    const h = setupScreen('etapa', 'ultimate', 'normal', '5', null, (id) => (id === '5' ? 300 : null));
    expect(h.match(/data-s=/g)).toHaveLength(specials.length);
    expect(h).toContain('5:00,0');
    expect(stageCard(STAGES.find((s) => s.id === '9')!, null)).toContain('Tempestade');
    for (const k of ['rali', 'etapa', 'treino'] as const) expect(ids(setupScreen(k, 'ssv', 'normal', '5', null, () => null))).toEqual(expect.arrayContaining(['b-ir', 'b-voltar']));
  });

  it('as setas vão para o comando mais próximo desse lado', () => {
    // lista à esquerda (0 a 2) e faixa em baixo (3 a 5)
    const at = (left: number, top: number, w: number, h: number) => ({ left, top, right: left + w, bottom: top + h });
    const all = [at(20, 100, 280, 40), at(20, 145, 280, 40), at(20, 190, 280, 40), at(20, 600, 200, 100), at(225, 600, 200, 100), at(430, 600, 200, 100)];
    expect(nearest(all, 0, 0, 1)).toBe(1);
    expect(nearest(all, 2, 0, 1)).toBe(3);
    expect(nearest(all, 3, 1, 0)).toBe(4);
    expect(nearest(all, 5, -1, 0)).toBe(4);
    expect(nearest(all, 3, 0, -1)).toBe(2);
    expect(nearest(all, 0, 0, -1)).toBe(-1);
  });

  it('não repete identificadores nem deixa valores por preencher', () => {
    const r = played();
    for (const h of [titleScreen(r, 'mota'), dayScreen(r), bivouacScreen(r), optionsScreen(DEFAULTS), setupScreen('rali', 'mota', 'facil', '1', r, () => null)]) {
      expect(new Set(ids(h)).size).toBe(ids(h).length);
      expect(h).not.toMatch(/undefined|NaN|\[object/);
      expect((h.match(/<div/g) ?? []).length).toBe((h.match(/<\/div>/g) ?? []).length);
    }
  });
});
