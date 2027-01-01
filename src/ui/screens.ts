import { QUALITIES } from '../gfx/post';
import { DIFFICULTIES, type DifficultyId } from '../data/difficulty';
import { rivalsFor } from '../data/rivals';
import { STAGES, targetSeconds, type StageData } from '../data/stages';
import { VEHICLES, vehicleById, type VehicleId } from '../data/vehicles';
import { general, isRefuge, KIT_SIZE, PLAYER, position, REPAIR_MINUTES, rowTotal, stageRanking, startOrder, today, type KitItem, type Rally, type Row } from '../rally/rally';
import type { Options } from '../save/storage';
import type { Part } from '../vehicle/damage';
import { formatTime } from './hud';
import { routeMap } from './routeMap';

/** Tempo com horas quando preciso. */
export const long = (s: number) => (s < 3600 ? formatTime(s) : `${Math.floor(s / 3600)}:${formatTime(s % 3600).padStart(7, '0')}`);
const PARTS: [Part, string][] = [['suspensao', 'Suspensão'], ['motor', 'Motor'], ['direcao', 'Direção']];
const KIT_NAME: Record<KitItem, string> = { suspensao: 'Amortecedor', motor: 'Peças de motor', direcao: 'Barra de direção', pneu: 'Pneu' };

export const KEYS = `<table class="teclas">
  <tr><td><kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd></td><td>Conduzir (ou setas), <kbd>Espaço</kbd> trava de mão</td></tr>
  <tr><td><kbd>F</kbd> <kbd>Z</kbd> <kbd>X</kbd></td><td>Acertar o conta-quilómetros à nota, −10 m, +10 m</td></tr>
  <tr><td><kbd>Q</kbd> <kbd>T</kbd></td><td>Pressão dos pneus (até 20 km/h)</td></tr>
  <tr><td><kbd>G</kbd> <kbd>E</kbd></td><td>Reparar parado, cavar atascado</td></tr>
  <tr><td><kbd>R</kbd></td><td>Recuperar para a pista, com penalização</td></tr>
  <tr><td><kbd>J</kbd> <kbd>K</kbd> <kbd>F2</kbd></td><td>Reduzir e subir com caixa manual, painel de telemetria</td></tr>
  <tr><td><kbd>C</kbd> <kbd>V</kbd> <kbd>P</kbd></td><td>Câmara, voz do copiloto, pausa</td></tr></table>`;

export function titleScreen(save: Rally | null): string {
  const go = save && save.fase !== 'fim' ? `<button class="bt" id="b-continuar">Continuar o rali: ${today(save).nome}</button>` : save ? '<button class="bt sec" id="b-continuar">Ver a classificação final</button>' : '';
  const first = !save || save.fase === 'fim';
  return `<h1>Rota do Deserto 27</h1><p class="sub">Prólogo e doze etapas, do Algarve a Marraquexe. Navega com o roadbook, poupa a máquina, gere o tempo.</p>
    ${go}<button class="bt ${first ? '' : 'sec'}" id="b-rali">Rali completo</button><button class="bt sec" id="b-etapa">Etapa única</button>
    <button class="bt sec" id="b-treino">Treino de condução</button><button class="bt sec" id="b-opcoes">Opções e comandos</button>
    <p class="nota">Projeto de fãs não oficial.</p>`;
}

const meter = (n: string, v: number) => `<div class="med"><span>${n}</span><i class="est"><u style="width:${Math.round(v * 100)}%"></u></i></div>`;

export function setupScreen(kind: 'rali' | 'etapa' | 'treino', cat: VehicleId, level: DifficultyId, stage: string, save: Rally | null, best: number | null, place = 'circuito'): string {
  const v = vehicleById(cat), title = { rali: 'Rali completo', etapa: 'Etapa única', treino: 'Treino' }[kind];
  const s = STAGES.find((q) => q.id === stage)!;
  const opts = STAGES.filter((q) => q.gen).map((q) => `<option value="${q.id}" ${q.id === stage ? 'selected' : ''}>${q.nome}: ${q.percurso}</option>`).join('');
  return `<h1>${title}</h1>
    ${kind === 'etapa' ? `<label class="campo">Etapa<select id="s-etapa">${opts}</select></label><p class="linha">${s.terreno}. ${s.especialKm} km de especial, cerca de ${Math.round(targetSeconds(s) / 60)} min.${best ? ` O teu melhor: ${formatTime(best)}.` : ''}</p>` : ''}
    ${kind === 'treino' ? `<div class="escolha" role="group" aria-label="Local">${[['circuito', 'Circuito de treino'], ['testes', 'Pista de testes']].map(([q, n]) => `<button data-l="${q}" aria-pressed="${q === place}">${n}</button>`).join('')}</div>` : ''}
    <div class="escolha" role="group" aria-label="Veículo">${VEHICLES.map((q) => `<button data-v="${q.id}" aria-pressed="${q.id === cat}">${q.nome}</button>`).join('')}</div>
    <p class="linha">${v.descricao}</p>
    ${meter('Velocidade', (v.topSpeed * 3.6 - 90) / 85)}${meter('Areia', (1.55 - v.sandSink) / 1.1)}${meter('Resistência', (v.bike ? 0.7 : v.tough) / 1.5)}
    ${kind === 'treino' ? '' : `<div class="escolha tres" role="group" aria-label="Dificuldade">${Object.values(DIFFICULTIES).map((d) => `<button data-d="${d.id}" aria-pressed="${d.id === level}">${d.nome}</button>`).join('')}</div><p class="linha">${DIFFICULTIES[level].descricao}</p>`}
    ${kind === 'rali' && save && save.fase !== 'fim' ? `<p class="linha"><mark>Atenção:</mark> substitui o rali guardado (${today(save).nome}, ${vehicleById(save.cat).nome}).</p>` : ''}
    <button class="bt" id="b-ir">${kind === 'treino' ? 'Conduzir' : kind === 'etapa' ? 'Preparar a etapa' : 'Começar o rali'}</button><button class="bt sec" id="b-voltar">Voltar</button>`;
}

const km = (n: number) => `${n.toLocaleString('pt-PT').replace(/\s/g, ' ')} km`;

/** Ecrã de jornada: ligação até à partida, descanso ou transferência. */
export function dayScreen(r: Rally): string {
  const s = today(r), special = !!s.gen;
  let where = '';
  if (special) {
    const pos = startOrder(r).indexOf(PLAYER) + 1;
    where = pos === 1 ? 'Abres a pista: não há rastos para seguir.' : `Partes em ${pos}.º. ${pos === 2 ? 'Há um rasto' : 'Há rastos'} à tua frente, mas quem os fez também se pode ter enganado.`;
  }
  const g = s.gen;
  return `<div class="duas"><div><p class="data">${s.data}</p><h1>${s.nome}</h1><p class="sub">${s.percurso}</p>
    <table class="larga">
      ${special ? `<tr><td>Especial</td><td class="num">${km(s.especialKm)}</td></tr><tr><td>Ligação</td><td class="num">${km(s.totalKm - s.especialKm)}</td></tr>` : ''}
      ${s.totalKm ? `<tr><td>Total do dia</td><td class="num">${km(s.totalKm)}</td></tr>` : ''}
      <tr><td>Terreno</td><td class="num quebra">${s.terreno}</td></tr>
      ${g?.tempestade ? '<tr><td>Previsão</td><td class="num quebra"><mark>Tempestade de areia</mark></td></tr>' : ''}
      ${s.maratona ? `<tr><td>Maratona</td><td class="num quebra">${s.id === '8' ? 'Sem assistência no refúgio' : 'Segunda parte'}</td></tr>` : ''}
    </table>
    <p class="linha">${special ? where : s.tipo === 'descanso' ? 'A equipa desmonta tudo e devolve-te uma máquina como nova.' : 'O rali atravessa o Mediterrâneo de ferry e segue por estrada até ao planalto.'}</p>
    <button class="bt" id="b-ir">${special ? 'Partir para a especial' : 'Seguir viagem'}</button><button class="bt sec" id="b-voltar">Guardar e sair</button></div>${routeMap(r.day)}</div>`;
}

export function singleScreen(s: StageData): string {
  const day = STAGES.indexOf(s);
  return `<div class="duas"><div><h1>${s.nome}</h1><p class="sub">${s.percurso}. ${s.terreno}.</p>
    <p class="linha"><mark>Lê o roadbook:</mark> distância, desenho do cruzamento e CAP. Quem ignora os perigos !! e !!! parte a máquina.</p>
    <p class="linha">${s.gen!.falsas ? 'Aqui há pistas falsas: confirma sempre o CAP depois de cada cruzamento.' : 'Valida todos os waypoints: cada falha custa 60 segundos.'}</p>
    <button class="bt" id="b-ir">Partir</button><button class="bt sec" id="b-voltar">Voltar</button></div>${routeMap(day)}</div>`;
}

function standings(title: string, rows: Row[], cat: VehicleId): string {
  const names = new Map(rivalsFor(cat).map((q) => [q.id, q.nome])), lead = rowTotal(rows[0]);
  return `<table class="tabela"><caption>${title}</caption>${rows
    .map((q, i) => {
      const me = q.id === PLAYER;
      return `<tr class="${me ? 'eu' : ''} ${q.out ? 'fora' : ''}"><td>${q.out ? '' : i + 1}</td><td>${me ? 'Tu' : names.get(q.id)}</td><td class="num">${q.out ? 'Desistiu' : i === 0 ? long(rowTotal(q)) : `+${long(rowTotal(q) - lead)}`}</td><td class="num pen">${q.p ? `${q.p} s` : ''}</td></tr>`;
    })
    .join('')}</table>`;
}

export interface Outcome { stage: StageData; cat: VehicleId; time: number; penalties: { motivo: string; segundos: number }[]; rows: Row[]; record: boolean; best: number; rally: Rally | null; abandoned?: boolean }

export function resultScreen(o: Outcome): string {
  const rank = stageRanking({ stage: o.stage.id, rows: o.rows }), pos = position(rank, PLAYER);
  const pens = new Map<string, number>();
  for (const p of o.penalties) pens.set(p.motivo, (pens.get(p.motivo) ?? 0) + p.segundos);
  const sum = o.penalties.reduce((a, p) => a + p.segundos, 0);
  return `<h1>${o.abandoned ? 'Especial abandonada' : `${pos}.º na especial`}</h1><p class="sub">${o.stage.nome}: ${o.stage.percurso}.${o.record ? ' É o teu melhor tempo nesta etapa.' : ''}</p>
    <div class="duas"><div><table class="larga"><tr><td>Tempo na especial</td><td class="num">${formatTime(o.time)}</td></tr>
    ${[...pens].map(([m, s]) => `<tr><td>${m}</td><td class="num">+${s} s</td></tr>`).join('')}
    <tr class="soma"><td>Total</td><td class="num">${formatTime(o.time + sum)}</td></tr></table>
    <button class="bt" id="b-ir">${o.rally ? 'Ir para o bivouac' : 'Voltar ao menu'}</button>${o.rally ? '' : '<button class="bt sec" id="b-repetir">Repetir a etapa</button>'}</div>
    ${standings('Classificação da etapa', rank, o.cat)}</div>`;
}

export function bivouacScreen(r: Rally): string {
  const s = today(r), refuge = isRefuge(r), rows = general(r.results), last = r.day === STAGES.length - 1;
  const packing = s.id === '7';
  const part = ([p, n]: [Part, string]) => {
    const wear = r.car.parts[p], need = Math.ceil(wear * REPAIR_MINUTES[p]);
    const lvl = wear > 0.75 ? 'mau' : wear > 0.4 ? 'meio' : '';
    const acts = refuge
      ? ''
      : `<button data-r="${p}" data-m="10" id="r-${p}-10" ${need && r.service ? '' : 'disabled'} aria-label="${n}: reparar 10 minutos">10 min</button><button data-r="${p}" data-m="999" id="r-${p}-t" ${need && r.service ? '' : 'disabled'} aria-label="${n}: reparar tudo">${need ? `Tudo: ${need} min` : 'Pronta'}</button>`;
    return `<div class="peca"><span>${n}</span><i class="est ${lvl}"><u style="width:${Math.round((1 - wear) * 100)}%"></u></i>${acts}</div>`;
  };
  const tyres = `<div class="peca"><span>Pneus</span>${r.car.tyres.map((t) => `<i class="est ${t < 0.25 ? 'mau' : t < 0.6 ? 'meio' : ''}"><u style="width:${Math.round(t * 100)}%"></u></i>`).join('')}</div>`;
  const items = Object.keys(KIT_NAME) as KitItem[];
  const work = last
    ? '<p class="linha">Foi a última especial. A máquina já pode descansar.</p>'
    : `<h2>${refuge ? 'Refúgio: sem assistência' : `Assistência: ${r.service} min`}</h2>
      <p class="linha">${refuge ? 'Só podes montar as peças que trouxeste contigo.' : 'O tempo não chega para tudo: escolhe o que mais precisa. Os pneus são sempre novos.'}</p>
      ${PARTS.map(part).join('')}${tyres}
      ${refuge ? `<div class="escolha">${r.kit.length ? r.kit.map((k, i) => `<button data-u="${k}" id="u-${i}">Montar: ${KIT_NAME[k]}</button>`).join('') : '<span>Já usaste as peças todas.</span>'}</div>` : ''}
      ${packing ? `<h2>Peças para a maratona: ${r.kit.length} de ${KIT_SIZE}</h2><p class="linha">Nas etapas 8 e 9 só há o que levares.</p><div class="escolha">${items.map((k) => `<button data-k="${k}" id="k-${k}">${KIT_NAME[k]}: ${r.kit.filter((q) => q === k).length}</button>`).join('')}<button id="b-limpar">Esvaziar</button></div>` : ''}`;
  return `<h1>${refuge ? 'Bivouac-refúgio' : 'Bivouac'}</h1><p class="sub">${s.data}, depois de ${s.nome.toLowerCase()}. Estás em ${position(rows, PLAYER)}.º da geral.</p>
    <div class="duas"><div>${work}<button class="bt" id="b-ir">${last ? 'Ver o resultado final' : 'Dia seguinte'}</button><button class="bt sec" id="b-voltar">Guardar e sair</button></div>
    ${standings('Classificação geral', rows, r.cat)}</div>`;
}

export function finalScreen(r: Rally): string {
  const rows = general(r.results), pos = position(rows, PLAYER), wins = r.results.filter((s) => position(stageRanking(s), PLAYER) === 1).length;
  const me = rows.find((q) => q.id === PLAYER)!;
  return `<h1>${pos === 1 ? 'Venceste o rali' : `${pos}.º na chegada a Marraquexe`}</h1>
    <p class="sub">${vehicleById(r.cat).nome}, nível ${DIFFICULTIES[r.level].nome}. ${long(rowTotal(me))} no total, ${me.p} s de penalizações, ${wins === 1 ? 'uma especial ganha' : `${wins} especiais ganhas`}.</p>
    <div class="duas">${routeMap(STAGES.length)}${standings('Classificação final', rows, r.cat)}</div><button class="bt" id="b-voltar">Voltar ao menu</button>`;
}

export function optionsScreen(o: Options): string {
  const range = (id: string, n: string, v: number, lo = 0, hi = 1) => `<label class="campo">${n}<input type="range" id="${id}" min="${lo}" max="${hi}" step="0.05" value="${v}"></label>`;
  const check = (id: string, n: string, v: boolean) => `<label class="campo marca"><input type="checkbox" id="${id}" ${v ? 'checked' : ''}>${n}</label>`;
  return `<h1>Opções</h1>${range('o-som', 'Volume do jogo', o.som)}${range('o-voz', 'Volume do copiloto', o.vozVolume)}
    ${check('o-vozon', 'Voz do copiloto (as legendas ficam sempre)', o.voz)}${check('o-sombras', 'Sombras', o.sombras)}${check('o-arrasto', 'Arrasto de movimento (só em qualidade alta)', o.arrasto)}
    <label class="campo">Qualidade gráfica<select id="o-qualidade">${QUALITIES.map((q, i) => `<option value="${i}" ${i === o.qualidade ? 'selected' : ''}>${q}</option>`).join('')}</select></label>${range('o-cor', 'Cor e contraste', o.cor)}${range('o-painel', 'Tamanho das indicações no ecrã', o.painel, 0.8, 1.3)}${check('o-dinamica', 'Resolução dinâmica: baixa a nitidez para manter 60 imagens por segundo', o.dinamica)}
    <h2>Condução</h2><p class="linha">Ajudas desligáveis uma a uma; sem nenhuma, tens a simulação completa. Não contam na mota.</p>
    <div class="escolha" role="group" aria-label="Modo"><button id="o-sim" aria-pressed="${![o.abs, o.tracao, o.estabilidade, o.caixa].some(Boolean)}">Simulação</button><button id="o-assist" aria-pressed="${[o.abs, o.tracao, o.estabilidade, o.caixa].every(Boolean)}">Assistido</button></div>
    ${check('o-abs', 'ABS: trava sem bloquear as rodas', o.abs)}${check('o-tracao', 'Controlo de tração: corta o gás quando patinas', o.tracao)}${check('o-estabilidade', 'Estabilidade: trava uma roda quando a traseira foge', o.estabilidade)}${check('o-caixa', 'Caixa automática (manual: J reduz, K sobe)', o.caixa)}${check('o-vibracao', 'Vibração do comando', o.vibracao)}
    ${KEYS}<p class="linha">Comando: manípulo esquerdo vira, gatilhos aceleram e travam, A trava de mão, B recupera, X cava, Y muda a câmara, LB repara, RB acerta o conta-quilómetros, cruzeta para a pressão e ±10 m. Com caixa manual, LB e RB mudam de velocidade, e reparar e acertar passam para os cliques dos manípulos.</p>
    <button class="bt" id="b-voltar">Voltar</button>`;
}
