import { STAGES } from '../data/stages';

/** Localidades: longitude, latitude (aproximadas) e lado da etiqueta. */
const PLACES: Record<string, [number, number, 'e' | 'd']> = {
  'Loulé/Faro': [-7.95, 37.08, 'd'], Nador: [-2.93, 35.17, 'e'], Bouarfa: [-1.96, 32.53, 'e'], Merzouga: [-4.0, 31.1, 'd'], Zagora: [-5.84, 30.33, 'd'],
  Agadir: [-9.6, 30.42, 'e'], Smara: [-11.67, 26.74, 'e'], 'Refúgio': [-9.7, 26.3, 'd'], Guelmim: [-10.06, 28.99, 'd'], Marraquexe: [-8.0, 31.63, 'd'],
};
const X = (lon: number) => (lon + 13.6) * 27, Y = (lat: number) => (37.9 - lat) * 31;
const at = (n: string) => [X(PLACES[n][0]), Y(PLACES[n][1])] as const;

/** Traçado de cada jornada: circular ou curva entre localidades (com desvio lateral). */
const LEGS: Record<string, string> = {
  P: loop('Loulé/Faro', 10, -9, -4), 1: loop('Loulé/Faro', 16, 12, -6), L: curve('Loulé/Faro', 'Nador', -14) + curve('Nador', 'Bouarfa', 8, true),
  2: loop('Bouarfa', 15, 2, -17), 3: loop('Bouarfa', 13, 6, 16), 4: curve('Bouarfa', 'Merzouga', 8) + curve('Merzouga', 'Zagora', 8, true), 5: loop('Zagora', 14, -3, 17),
  6: curve('Zagora', 'Agadir', -12), 7: curve('Agadir', 'Smara', -16), 8: curve('Smara', 'Refúgio', -9), 9: curve('Refúgio', 'Smara', -9), 10: loop('Smara', 14, -10, -14),
  11: curve('Smara', 'Guelmim', -10) + curve('Guelmim', 'Marraquexe', 14, true), 12: loop('Marraquexe', 10, 9, -7),
};

function loop(n: string, r: number, dx: number, dy: number): string {
  const [x, y] = at(n), l = Math.hypot(dx, dy), ux = dx / l, uy = dy / l, k = r * 1.5;
  return `M${x} ${y}C${x + ux * k - uy * r} ${y + uy * k + ux * r} ${x + ux * k * 1.4 + uy * r} ${y + uy * k * 1.4 - ux * r} ${x} ${y}`;
}
function curve(a: string, b: string, off: number, join = false): string {
  const [x1, y1] = at(a), [x2, y2] = at(b), l = Math.hypot(x2 - x1, y2 - y1);
  const cx = (x1 + x2) / 2 - ((y2 - y1) / l) * off, cy = (y1 + y2) / 2 + ((x2 - x1) / l) * off;
  return `${join ? '' : `M${x1} ${y1}`}Q${cx} ${cy} ${x2} ${y2}`;
}

/** Mapa só com localidades e percurso. `day` = jornada em destaque (índice em STAGES). */
export function routeMap(day: number): string {
  const paths = STAGES.map((s, i) => (LEGS[s.id] ? `<path class="${i < day ? 'feito-m' : i === day ? 'agora' : 'falta'}" d="${LEGS[s.id]}" pathLength="100"/>` : ''));
  const now = paths.splice(day, 1);
  const dots = Object.entries(PLACES).map(([n, [lon, lat, side]]) => {
    const x = X(lon), y = Y(lat), r = side === 'd';
    return `<circle cx="${x}" cy="${y}" r="3.4"/><text x="${x + (r ? 7 : -7)}" y="${y + 4}" text-anchor="${r ? 'start' : 'end'}">${n}</text>`;
  });
  return `<svg class="mapa" viewBox="0 0 345 385" role="img" aria-label="Mapa do percurso">${paths.join('')}${now.join('')}${dots.join('')}</svg>`;
}
