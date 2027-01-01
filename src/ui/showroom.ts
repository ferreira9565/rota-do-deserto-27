/** Peças comuns dos menus: cabeçalho, ficha do veículo, faixa de veículos e cartões de etapa. */
import { clamp } from '../core/math';
import { DIFFICULTIES, type DifficultyId } from '../data/difficulty';
import { STAGES, targetSeconds, type StageData } from '../data/stages';
import { VEHICLES, vehicleById, type VehicleId, type VehicleSpec } from '../data/vehicles';
import { pictureUrl } from '../gfx/assets';
import { general, PLAYER, position, rowTotal, today, type Rally } from '../rally/rally';
import { formatTime } from './hud';

/** Tempo com horas quando preciso. */
export const long = (s: number) => (s < 3600 ? formatTime(s) : `${Math.floor(s / 3600)}:${formatTime(s % 3600).padStart(7, '0')}`);
export const km = (n: number) => `${n.toLocaleString('pt-PT').replace(/\s/g, ' ')} km`;
export const thumb = (id: VehicleId) => `<img src="${pictureUrl(`miniaturas/${id}.webp`)}" alt="" width="320" height="180" draggable="false">`;
export const photo = (s: StageData) => pictureUrl(`etapas/${s.gen ? s.id : s.id === 'L' ? '2' : '6'}.webp`);

/** Números da ficha, todos tirados do modelo físico. As notas vão de 0 a 10. */
export function figures(v: VehicleSpec) {
  const p = v.phys, mass = Object.values(p.mass).reduce((a, b) => a + b, 0), watt = Math.max(...p.engine.torque.map(([r, t]) => (r * t * Math.PI) / 30));
  const mark = (x: number, lo: number, hi: number) => Math.round(clamp(((x - lo) / (hi - lo)) * 10, 0, 10) * 2) / 2;
  return {
    cv: Math.round(watt / 735.5), kg: Math.round(mass), curso: Math.round(p.suspension.travel * 1000), vmax: Math.round(v.topSpeed * 3.6),
    tracao: p.diff.frontShare > 0 ? '4x4' : 'Traseira', rodas: v.bike ? 2 : 4,
    notas: [['Velocidade', mark(v.topSpeed * 3.6, 80, 180)], ['Aceleração', mark(watt / mass, 30, 170)], ['Suspensão', mark(p.suspension.travel, 0.1, 0.47)], ['Areia', mark(1.6 - v.sandSink, 0.1, 1.15)], ['Resistência', mark(v.bike ? 0.7 : v.tough, 0.2, 1.55)]] as [string, number][],
  };
}

/** Cabeçalho: nome do ecrã, rali em curso e classificação. */
export function header(section: string, r: Rally | null, level: DifficultyId, done: number): string {
  const on = r && r.fase !== 'fim', s = r && today(r), v = r && vehicleById(r.cat), rows = r?.results.length ? general(r.results) : null, me = rows?.find((q) => q.id === PLAYER);
  const all = STAGES.filter((q) => q.gen).length;
  return `<div class="marca-j"><svg viewBox="0 0 64 48" aria-hidden="true"><path d="M2 42C14 18 27 12 36 24c5 7 9 13 26 18z" fill="#e2a512"/><path d="M36 24c5 7 9 13 26 18H34c7-5 7-11 2-18z" fill="#b8391a"/><circle cx="46" cy="12" r="6" fill="#f3ead6"/></svg><span><b>Rota do Deserto 27</b><small>${section}</small></span></div>
    ${on ? `<div class="em-curso"><b>${v!.nome}</b>${thumb(r.cat)}<span><strong><i>27</i> ${v!.modelo}</strong><small>${s!.nome}: ${s!.percurso}</small></span></div>` : ''}
    <dl class="conta">${
      on && me
        ? `<div><dt>Geral</dt><dd>${position(rows!, PLAYER)}.º</dd></div><div><dt>Tempo</dt><dd>${long(rowTotal(me))}</dd></div>`
        : `<div><dt>Etapas com tempo</dt><dd>${done} de ${all}</dd></div>`
    }<div><dt>Nível</dt><dd>${DIFFICULTIES[on ? r.level : level].nome}</dd></div></dl>`;
}

const AXLES = (four: boolean) =>
  `<svg viewBox="0 0 54 30" aria-hidden="true" fill="none" stroke-width="3"><path d="M10 15h34" stroke="${four ? '#ffdf1b' : '#6d7277'}"/><path d="M10 5v20" stroke="${four ? '#ffdf1b' : '#6d7277'}"/><path d="M44 5v20" stroke="#ffdf1b"/><g stroke-width="5"><path d="M5 4h10M5 26h10" stroke="${four ? '#ffdf1b' : '#6d7277'}"/><path d="M39 4h10M39 26h10" stroke="#ffdf1b"/></g></svg>`;

/** Ficha do veículo, à direita. */
export function vehicleCard(cat: VehicleId): string {
  const v = vehicleById(cat), f = figures(v);
  return `<header><small>Equipa</small><b>Rota 27</b><i>N. 27</i></header>
    <p class="trip"><small>${v.bike ? 'Piloto' : 'Piloto e copiloto'}</small>${v.bike ? 'Tu, sozinho a bordo' : 'Tu, com notas em voz'}</p>
    ${f.notas.map(([n, k]) => `<div class="nota-b"><span>${n}</span><i><u style="width:${k * 10}%"></u></i><b>${k.toLocaleString('pt-PT', { minimumFractionDigits: 1 })}</b></div>`).join('')}
    <div class="tracao"><b>${f.tracao}</b>${f.rodas === 4 ? AXLES(f.tracao === '4x4') : ''}</div>
    <dl><div><dt>Potência</dt><dd>${f.cv} cv</dd></div><div><dt>Peso</dt><dd>${km(f.kg).replace('km', 'kg')}</dd></div><div><dt>Curso</dt><dd>${f.curso} mm</dd></div></dl>`;
}

/** Ficha da etapa, à direita. */
export function stageCard(s: StageData, best: number | null): string {
  const g = s.gen!;
  return `<header style="background-image:linear-gradient(rgb(10 11 13 / 0.05),rgb(10 11 13 / 0.92)),url(${photo(s)})"><small>${s.data}</small><b>${s.nome}</b></header>
    <p class="trip"><small>Percurso</small>${s.percurso}</p><p class="trip"><small>Terreno</small>${s.terreno}</p>
    <dl><div><dt>Especial</dt><dd>${km(s.especialKm)}</dd></div><div><dt>Duração</dt><dd>${Math.round(targetSeconds(s) / 60)} min</dd></div><div><dt>O teu melhor</dt><dd>${best ? formatTime(best) : 'Por fazer'}</dd></div></dl>
    ${g.falsas ? '<p class="alerta">Pistas falsas: confirma o CAP</p>' : ''}${g.tempestade ? '<p class="alerta">Tempestade de areia prevista</p>' : ''}`;
}

/** Faixa de veículos, em baixo. */
export function strip(cat: VehicleId, r: Rally | null): string {
  return VEHICLES.map((v) => `<button class="carta" data-v="${v.id}" aria-pressed="${v.id === cat}"><small>${v.modelo}</small><b>${v.nome}</b>${thumb(v.id)}${r && r.fase !== 'fim' && r.cat === v.id ? '<em>Em prova</em>' : ''}</button>`).join('');
}

const TIPS = [
  'O desenho do cruzamento lê-se de baixo para cima: entras por baixo e sais pela seta.',
  'Trava antes de virar. A travar, o carro vira menos.',
  'Na areia mole, baixa a pressão dos pneus com Q até 20 km/h.',
  'Cada waypoint falhado custa 60 segundos.',
  'Depois de um cruzamento, confirma sempre o rumo na bússola.',
  'Com o motor quente, levanta o pé: o painel avisa antes de partir.',
  'Atacar a crista da duna de frente evita capotar.',
];
/** Ecrã de espera, com a fotografia da etapa. */
export function waiting(title: string, sub: string, pic: string, tag = ''): string {
  return `<div class="espera" style="background-image:linear-gradient(90deg,rgb(8 9 10 / 0.82),rgb(8 9 10 / 0.1) 70%),linear-gradient(transparent 55%,rgb(8 9 10 / 0.9)),url(${pic})"><div>${tag ? `<em>${tag}</em>` : ''}<h1>${title}</h1><p>${sub}</p><p class="dica-e">${TIPS[Math.floor(Math.random() * TIPS.length)]}</p><div class="carga"><i id="carga"></i></div></div></div>`;
}
