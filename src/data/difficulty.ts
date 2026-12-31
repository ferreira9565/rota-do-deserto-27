export type DifficultyId = 'facil' | 'normal' | 'lenda';
export interface Difficulty {
  id: DifficultyId;
  nome: string;
  descricao: string;
  /** Distância a que surge a seta do waypoint (m). */
  arrow: number;
  /** Copiloto mesmo em veículos sem lugar para ele. */
  copilot: boolean;
  damage: number;
  /** O conta-quilómetros acerta-se sozinho nos waypoints. */
  autoSync: boolean;
  /** Ritmo dos adversários (1 = de referência). */
  rivals: number;
}
export const DIFFICULTIES: Record<DifficultyId, Difficulty> = {
  facil: { id: 'facil', nome: 'Fácil', descricao: 'Seta sempre visível, copiloto e danos reduzidos.', arrow: Infinity, copilot: true, damage: 0.55, autoSync: true, rivals: 0.9 },
  normal: { id: 'normal', nome: 'Normal', descricao: 'Seta só a menos de 200 m do waypoint.', arrow: 200, copilot: false, damage: 1, autoSync: false, rivals: 1 },
  lenda: { id: 'lenda', nome: 'Lenda', descricao: 'Seta a 200 m, máquina frágil e adversários rápidos.', arrow: 200, copilot: false, damage: 1.45, autoSync: false, rivals: 1.08 },
};
