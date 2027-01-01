import { QUALITIES } from '../gfx/post';
import { DIFFICULTIES, type DifficultyId } from '../data/difficulty';
import { rivalsFor } from '../data/rivals';
import { STAGES, type StageData } from '../data/stages';
import { vehicleById, type VehicleId } from '../data/vehicles';
import { general, isRefuge, KIT_SIZE, PLAYER, position, REPAIR_MINUTES, rowTotal, stageRanking, startOrder, today, type KitItem, type Rally, type Row } from '../rally/rally';
import type { Options } from '../save/storage';
import type { Part } from '../vehicle/damage';
import { formatTime } from './hud';
import { routeMap } from './routeMap';
import { km, long, photo } from './showroom';

const PARTS: [Part, string][] = [['suspensao', 'Suspensão'], ['motor', 'Motor'], ['direcao', 'Direção']];
const KIT_NAME: Record<KitItem, string> = { suspensao: 'Amortecedor', motor: 'Peças de motor', direcao: 'Barra de direção', pneu: 'Pneu' };

export const KEYS = `<table class="teclas">
  <tr><td><kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd></td><td>Conduzir (ou setas), <kbd>Espaço</kbd> trava de mão</td></tr>
  <tr><td><kbd>F</kbd> <kbd>Z</kbd> <kbd>X</kbd></td><td>Acertar o conta-quilómetros à nota, −10 m, +10 m</td></tr>
  <tr><td><kbd>Q</kbd> <kbd>T</kbd></td><td>Pressão dos pneus (até 20 km/h)</td></tr>
  <tr><td><kbd>G</kbd> <kbd>E</kbd></td><td>Reparar parado, cavar atascado</td></tr>
  <tr><td><kbd>R</kbd></td><td>Recuperar para a pista, com penalização</td></tr>
  <tr><td><kbd>J</kbd> <kbd>K</kbd> <kbd>F2</kbd> <kbd>F3</kbd></td><td>Reduzir e subir com caixa manual, painel de telemetria, imagens por segundo</td></tr>
  <tr><td><kbd>C</kbd> <kbd>B</kbd> <kbd>V</kbd> <kbd>P</kbd></td><td>Câmara, roadbook em papel, voz do copiloto, pausa</td></tr></table>`;

/** Nome grande do veículo: marca em cima, modelo em baixo. */
const plate = (cat: VehicleId) => {
  const v = vehicleById(cat), [brand, ...rest] = v.modelo.split(' ');
  return `<small class="sobre">${brand}</small><h1>${rest.join(' ')}</h1><p class="sub">${v.descricao}</p>`;
};

export function titleScreen(save: Rally | null, cat: VehicleId): string {
  const on = save && save.fase !== 'fim', s = save && today(save);
  const done = save ? save.day + (save.fase === 'antes' ? 0 : 1) : 0, me = save?.results.length ? general(save.results).find((q) => q.id === PLAYER) : null;
  const go = on
    ? `<button class="op continuar" id="b-continuar"><b>Continuar o rali</b><span style="background-image:linear-gradient(90deg,rgb(10 11 13 / 0.75),transparent),url(${photo(s!)})"><strong>${s!.nome}</strong><small><mark>${Math.round((done / STAGES.length) * 100)} %</mark> ${done} de ${STAGES.length} jornadas${me ? `<i>${long(rowTotal(me))}</i>` : ''}</small><u style="width:${(done / STAGES.length) * 100}%"></u></span></button>`
    : save
      ? '<button class="op" id="b-continuar">Classificação final</button>'
      : '';
  return `${plate(cat)}<nav>${go}<button class="op" id="b-rali">${on ? 'Novo rali' : 'Rali completo'}</button><button class="op" id="b-etapa">Etapa única</button>
    <button class="op" id="b-treino">Treino de condução</button><button class="op" id="b-opcoes">Opções e comandos</button></nav>
    <p class="nota">Projeto de fãs não oficial.</p>`;
}

const levels = (level: DifficultyId) =>
  `<h2>Nível</h2><div class="lista niveis" role="group" aria-label="Dificuldade">${Object.values(DIFFICULTIES).map((d) => `<button class="op" data-d="${d.id}" aria-pressed="${d.id === level}"><b>${d.nome}</b><small>${d.descricao}</small></button>`).join('')}</div>`;

export function setupScreen(kind: 'rali' | 'etapa' | 'treino', cat: VehicleId, level: DifficultyId, stage: string, save: Rally | null, best: (id: string) => number | null, place = 'circuito'): string {
  const end = (go: string) => `<div class="fim"><button class="bt" id="b-ir">${go}</button><button class="bt sec" id="b-voltar">Voltar</button></div>`;
  if (kind === 'etapa')
    return `<h1 class="curto">Escolhe a etapa</h1>
    <div class="lista etapas" role="group" aria-label="Etapa">${STAGES.filter((q) => q.gen)
      .map((q) => `<button class="op" data-s="${q.id}" aria-pressed="${q.id === stage}"><i>${q.id}</i><b>${q.percurso}</b><small>${km(q.especialKm)}${best(q.id) ? `, ${formatTime(best(q.id)!)}` : ''}</small></button>`)
      .join('')}</div>
    <div class="escolha" role="group" aria-label="Dificuldade">${Object.values(DIFFICULTIES).map((d) => `<button data-d="${d.id}" aria-pressed="${d.id === level}" title="${d.descricao}">${d.nome}</button>`).join('')}</div>${end('Preparar a etapa')}`;
  if (kind === 'treino')
    return `${plate(cat)}<div class="lista" role="group" aria-label="Local">${[['circuito', 'Circuito de treino', 'Uma volta com todos os pisos'], ['testes', 'Pista de testes', 'Saltos, lombas, travagem e aderência']].map(([q, n, d]) => `<button class="op" data-l="${q}" aria-pressed="${q === place}"><b>${n}</b><small>${d}</small></button>`).join('')}</div>${end('Conduzir')}`;
  return `${plate(cat)}${levels(level)}${save && save.fase !== 'fim' ? `<p class="linha"><mark>Atenção:</mark> substitui o rali guardado (${today(save).nome}, ${vehicleById(save.cat).nome}).</p>` : ''}${end('Começar o rali')}`;
}

/** Ecrã de jornada: ligação até à partida, descanso ou transferência. */
export function dayScreen(r: Rally): string {
  const s = today(r), special = !!s.gen;
  let where = '';
  if (special) {
    const pos = startOrder(r).indexOf(PLAYER) + 1;
    where = pos === 1 ? 'Abres a pista: não há rastos para seguir.' : `Partes em ${pos}.º. ${pos === 2 ? 'Há um rasto' : 'Há rastos'} à tua frente, mas quem os fez também se pode ter enganado.`;
  }
  const g = s.gen;
  return `<div class="duas"><div><header class="foto" style="background-image:linear-gradient(rgb(10 11 13 / 0.1),rgb(10 11 13 / 0.85)),url(${photo(s)})"><small>${s.data}</small><h1>${s.nome}</h1><p>${s.percurso}</p></header>
    <table class="larga">
      ${special ? `<tr><td>Especial</td><td class="num">${km(s.especialKm)}</td></tr><tr><td>Ligação</td><td class="num">${km(s.totalKm - s.especialKm)}</td></tr>` : ''}
      ${s.totalKm ? `<tr><td>Total do dia</td><td class="num">${km(s.totalKm)}</td></tr>` : ''}
      <tr><td>Terreno</td><td class="num quebra">${s.terreno}</td></tr>
      ${g?.tempestade ? '<tr><td>Previsão</td><td class="num quebra"><mark>Tempestade de areia</mark></td></tr>' : ''}
      ${s.maratona ? `<tr><td>Maratona</td><td class="num quebra">${s.id === '8' ? 'Sem assistência no refúgio' : 'Segunda parte'}</td></tr>` : ''}
    </table>
    <p class="linha">${special ? where : s.tipo === 'descanso' ? 'A equipa desmonta tudo e devolve-te uma máquina como nova.' : 'O rali atravessa o Mediterrâneo de ferry e segue por estrada até ao planalto.'}</p>
    <button class="bt" id="b-ir">${special ? 'Partir para a especial' : 'Seguir viagem'}</button><button class="bt sec" id="b-voltar">Guardar e sair</button></div><div>${routeMap(r.day)}</div></div>`;
}

export function singleScreen(s: StageData): string {
  const day = STAGES.indexOf(s);
  return `<div class="duas"><div><header class="foto" style="background-image:linear-gradient(rgb(10 11 13 / 0.1),rgb(10 11 13 / 0.85)),url(${photo(s)})"><small>${s.data}</small><h1>${s.nome}</h1><p>${s.percurso}</p></header><p class="linha">${s.terreno}.</p>
    <p class="linha"><mark>Lê o roadbook:</mark> distância, desenho do cruzamento e CAP. Quem ignora os perigos !! e !!! parte a máquina.</p>
    <p class="linha">${s.gen!.falsas ? 'Aqui há pistas falsas: confirma sempre o CAP depois de cada cruzamento.' : 'Valida todos os waypoints: cada falha custa 60 segundos.'}</p>
    <button class="bt" id="b-ir">Partir</button><button class="bt sec" id="b-voltar">Voltar</button></div><div>${routeMap(day)}</div></div>`;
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
  return `<div class="duas"><div><small class="sobre">${o.stage.nome}</small><h1>${o.abandoned ? 'Especial abandonada' : `${pos}.º na especial`}</h1><p class="sub">${o.stage.percurso}.${o.record ? ' É o teu melhor tempo nesta etapa.' : ''}</p><table class="larga"><tr><td>Tempo na especial</td><td class="num">${formatTime(o.time)}</td></tr>
    ${[...pens].map(([m, s]) => `<tr><td>${m}</td><td class="num">+${s} s</td></tr>`).join('')}
    <tr class="soma"><td>Total</td><td class="num">${formatTime(o.time + sum)}</td></tr></table>
    <button class="bt" id="b-ir">${o.rally ? 'Ir para o bivouac' : 'Voltar ao menu'}</button>${o.rally ? '' : '<button class="bt sec" id="b-repetir">Repetir a etapa</button>'}</div>
    <div>${standings('Classificação da etapa', rank, o.cat)}</div></div>`;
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
      ${refuge ? `<div class="escolha kit">${r.kit.length ? r.kit.map((k, i) => `<button data-u="${k}" id="u-${i}">Montar: ${KIT_NAME[k]}</button>`).join('') : '<span>Já usaste as peças todas.</span>'}</div>` : ''}
      ${packing ? `<h2>Peças para a maratona: ${r.kit.length} de ${KIT_SIZE}</h2><p class="linha">Nas etapas 8 e 9 só há o que levares.</p><div class="escolha kit">${items.map((k) => `<button data-k="${k}" id="k-${k}">${KIT_NAME[k]}: ${r.kit.filter((q) => q === k).length}</button>`).join('')}<button id="b-limpar">Esvaziar</button></div>` : ''}`;
  return `<div class="duas"><div><small class="sobre">${s.data}, depois de ${s.nome.toLowerCase()}</small><h1>${refuge ? 'Bivouac-refúgio' : 'Bivouac'}</h1><p class="sub">Estás em ${position(rows, PLAYER)}.º da geral.</p>${work}<button class="bt" id="b-ir">${last ? 'Ver o resultado final' : 'Dia seguinte'}</button><button class="bt sec" id="b-voltar">Guardar e sair</button></div>
    <div>${standings('Classificação geral', rows, r.cat)}</div></div>`;
}

export function finalScreen(r: Rally): string {
  const rows = general(r.results), pos = position(rows, PLAYER), wins = r.results.filter((s) => position(stageRanking(s), PLAYER) === 1).length;
  const me = rows.find((q) => q.id === PLAYER)!;
  return `<div class="duas"><div><small class="sobre">Fim do rali</small><h1>${pos === 1 ? 'Venceste o rali' : `${pos}.º na chegada a Marraquexe`}</h1>
    <p class="sub">${vehicleById(r.cat).nome}, nível ${DIFFICULTIES[r.level].nome}. ${long(rowTotal(me))} no total, ${me.p} s de penalizações, ${wins === 1 ? 'uma especial ganha' : `${wins} especiais ganhas`}.</p>
    ${routeMap(STAGES.length)}<button class="bt" id="b-voltar">Voltar ao menu</button></div><div>${standings('Classificação final', rows, r.cat)}</div></div>`;
}

export function optionsScreen(o: Options): string {
  const range = (id: string, n: string, v: number, lo = 0, hi = 1) => `<label class="campo">${n}<input type="range" id="${id}" min="${lo}" max="${hi}" step="0.05" value="${v}"></label>`;
  const check = (id: string, n: string, v: boolean) => `<label class="campo marca"><input type="checkbox" id="${id}" ${v ? 'checked' : ''}>${n}</label>`;
  const quality = `<label class="campo">Qualidade gráfica<select id="o-qualidade">${QUALITIES.map((q, i) => `<option value="${i}" ${i === o.qualidade ? 'selected' : ''}>${q}</option>`).join('')}</select></label>`;
  return `<div class="duas"><div><h1>Opções</h1><h2>Som</h2>${range('o-som', 'Volume do jogo', o.som)}${range('o-voz', 'Volume do copiloto', o.vozVolume)}${check('o-vozon', 'Voz do copiloto (as legendas ficam sempre)', o.voz)}
    <h2>Imagem</h2>${quality}${range('o-cor', 'Cor e contraste', o.cor)}${range('o-painel', 'Tamanho das indicações no ecrã', o.painel, 0.8, 1.3)}
    ${check('o-sombras', 'Sombras', o.sombras)}${check('o-arrasto', 'Arrasto de movimento (só em qualidade alta)', o.arrasto)}${check('o-dinamica', 'Resolução dinâmica: baixa a nitidez para manter 60 imagens por segundo', o.dinamica)}${check('o-medidor', 'Mostrar imagens por segundo (tecla F3)', o.medidor)}${check('o-papel', 'Roadbook em papel no ecrã, além dos pictogramas (tecla B)', o.papel)}
    <button class="bt" id="b-voltar">Voltar</button></div>
    <div><h2>Condução</h2><p class="linha">Ajudas desligáveis uma a uma; sem nenhuma, tens a simulação completa. Não contam na mota.</p>
    <div class="escolha par" role="group" aria-label="Modo"><button id="o-sim" aria-pressed="${![o.abs, o.tracao, o.estabilidade, o.caixa].some(Boolean)}">Simulação</button><button id="o-assist" aria-pressed="${[o.abs, o.tracao, o.estabilidade, o.caixa].every(Boolean)}">Assistido</button></div>
    ${check('o-abs', 'ABS: trava sem bloquear as rodas', o.abs)}${check('o-tracao', 'Controlo de tração: corta o gás quando patinas', o.tracao)}${check('o-estabilidade', 'Estabilidade: trava uma roda quando a traseira foge', o.estabilidade)}${check('o-caixa', 'Caixa automática (manual: J reduz, K sobe)', o.caixa)}${check('o-vibracao', 'Vibração do comando', o.vibracao)}
    <h2>Danos</h2>${check('o-danos', 'Peças, pneus e chapa estragam-se', o.danos)}<p class="linha pequena">Desligado, nada se parte nem fura, e o que já vinha estragado não se sente. Podes mudar a meio de uma etapa.</p>
    <h2>Comandos</h2>${KEYS}<p class="linha pequena">Comando: manípulo esquerdo vira, gatilhos aceleram e travam, A trava de mão, B recupera, X cava, Y muda a câmara, LB repara, RB acerta o conta-quilómetros, cruzeta para a pressão e ±10 m. Com caixa manual, LB e RB mudam de velocidade, e reparar e acertar passam para os cliques dos manípulos.</p></div></div>`;
}
