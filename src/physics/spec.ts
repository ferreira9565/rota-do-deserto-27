/** Dados físicos de um carro de quatro rodas. Unidades SI; ângulos em radianos. */
export interface CarPhys {
  /** Parcelas da massa em ordem de marcha (kg). */
  mass: { dry: number; crew: number; spares: number; fuel: number };
  inertia: [number, number, number];
  /** Centro de massa face aos cubos, com depósito meio. */
  com: [number, number];
  tyre: {
    /** Massa não suspensa por roda e inércia de rotação. */
    hubMass: number;
    inertia: number;
    /** Rigidez vertical a 1,6 bar (N/m) e amortecimento. */
    stiffness: number;
    damping: number;
    /** Comprimento de relaxação longitudinal e lateral (m). */
    relaxX: number;
    relaxY: number;
    /** Perda de aderência com a carga (expoente). */
    loadSens: number;
    /** Multiplicador global da aderência. */
    grip: number;
  };
  suspension: {
    travel: number;
    /** Frequência natural (Hz) e amortecimento relativo. */
    hz: number;
    bump: number;
    rebound: number;
    /** Aumento da rigidez no fim do curso (1 = dobra). */
    progressive: number;
    /** Aumento do amortecimento no fundo do curso (amortecedor de bypass). */
    bypass: number;
    antiRollF: number;
    antiRollR: number;
  };
  engine: {
    torque: [number, number][];
    idle: number;
    redline: number;
    inertia: number;
    /** Travão-motor: parte fixa (Nm) e por rad/s. */
    drag: [number, number];
  };
  gearbox: { gears: number[]; reverse: number; final: number; efficiency: number; shiftTime: number; clutch: number };
  /** Autoblocantes: pré-carga (Nm), parte do binário que bloqueia, e binário dianteiro do central. */
  diff: { front: [number, number]; rear: [number, number]; centre: [number, number]; frontShare: number };
  brakes: { torque: number; frontShare: number; hand: number };
  steer: { lock: number; rate: number };
  /** Coeficiente de arrasto vezes área (m²). */
  dragArea: number;
  /** Combustível gasto por metro com gás a meio. Uma especial do jogo representa centenas de km, por isso é maior do que o real. */
  fuelPerMetre: number;
}
