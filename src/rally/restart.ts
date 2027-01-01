import type { Terrain } from '../world/terrain';

/** Onde repor um veículo: recua até haver balanço para a subida que vem a seguir, no máximo 90 m. */
export function restartAt(t: Terrain, s: number): number {
  const h = (d: number) => {
    const p = t.track.pointAt(d);
    return t.height(p.x, p.z);
  };
  for (let back = 0; back <= 90; back += 6) {
    const q = Math.max(4, s - back);
    let worst = 0;
    for (let d = 0; d < 24; d += 8) worst = Math.max(worst, (h(q + d + 8) - h(q + d)) / 8);
    if (worst < 0.14 || q === 4) return q;
  }
  return Math.max(4, s);
}
