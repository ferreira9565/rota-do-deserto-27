export interface Box { left: number; right: number; top: number; bottom: number }

/** Comando mais próximo na direção pedida (`dx`, `dy` em -1, 0, 1). Devolve -1 se não houver nenhum para esse lado. */
export function nearest(all: Box[], from: number, dx: number, dy: number): number {
  const a = all[from];
  let best = -1, cost = Infinity;
  all.forEach((b, i) => {
    if (i === from) return;
    const ahead = dx ? (dx > 0 ? b.left - a.right : a.left - b.right) : dy > 0 ? b.top - a.bottom : a.top - b.bottom;
    if (ahead < -6) return;
    // desvio para o lado: zero quando se sobrepõem, e pesa mais do que a distância em frente
    const aside = dx ? Math.max(0, Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom)) : Math.max(0, Math.max(a.left, b.left) - Math.min(a.right, b.right));
    const centre = dx ? Math.abs(a.top + a.bottom - b.top - b.bottom) : Math.abs(a.left + a.right - b.left - b.right);
    const c = ahead + aside * 3 + centre * 0.08;
    if (c < cost) {
      cost = c;
      best = i;
    }
  });
  return best;
}
