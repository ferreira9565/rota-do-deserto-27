/**
 * Tabela de saltos por carro e por etapa.
 * Uso: node ferramentas/saltos.cjs [carros] [etapas] [ritmo] [cuidado]
 * MOLAS='{"hz":1.2}' experimenta outra suspensão; DESVIO=14 conduz 14 m ao lado da pista.
 */
import type { VehicleId } from '../src/data/vehicles';
import { medir } from '../tests/jumps';

const { argv, env } = (globalThis as unknown as { process: { argv: string[]; env: Record<string, string | undefined> } }).process, arg = argv.slice(2);
const carros = (arg[0] ?? 'ultimate,stock').split(',') as VehicleId[], etapas = (arg[1] ?? 'P,1,2,4,5,7,9,11,12').split(','), ritmo = +(arg[2] ?? 1), cuidado = arg[3] === 'cuidado';
for (const c of carros) {
  const rows = await Promise.all(etapas.map((e) => medir(c, e, ritmo, { cuidado, desvio: +(env.DESVIO ?? 0), molas: JSON.parse(env.MOLAS ?? '{}') })));
  const media: Record<string, unknown> = { carro: c, etapa: 'média' };
  for (const k of Object.keys(rows[0]).slice(2) as (keyof (typeof rows)[0])[]) media[k] = rows.reduce((a, r) => a + (r[k] as number), 0) / rows.length;
  console.log([...rows, media].map((r) => Object.values(r).map((v) => (typeof v === 'number' ? v.toFixed(2) : v).toString().padStart(9)).join(' ')).join('\n'));
  if (c === carros[carros.length - 1]) console.log(Object.keys(rows[0]).join(' | '));
}
