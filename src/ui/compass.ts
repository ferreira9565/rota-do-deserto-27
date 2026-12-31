import { angleDiff } from '../nav/notes';
import { $ } from './hud';

const PTS: Record<number, string> = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SO', 270: 'O', 315: 'NO' };
let last = -1;

/** Fita de bússola: ±50° à volta do rumo atual. */
export function drawCompass(heading: number) {
  const h = Math.round(heading);
  if (h === last) return;
  last = h;
  const c = $<HTMLCanvasElement>('bussola'), x = c.getContext('2d')!;
  x.clearRect(0, 0, 200, 44);
  x.fillStyle = '#16130f';
  x.textAlign = 'center';
  x.font = '700 22px Arial, sans-serif';
  for (let a = 0; a < 360; a += 15) {
    const d = angleDiff(a, h);
    if (Math.abs(d) > 52) continue;
    const px = 100 + d * 1.95;
    if (PTS[a]) x.fillText(PTS[a], px, 42);
    x.fillRect(px - 1.5, 6, 3, PTS[a] ? 14 : 9);
  }
  x.fillStyle = '#cf2f12';
  x.fillRect(97, 0, 6, 20);
}
