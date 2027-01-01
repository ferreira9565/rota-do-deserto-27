/** Dados físicos de um carro de quatro rodas. Unidades SI; ângulos em radianos. */
export interface CarPhys {
  /** Parcelas da massa em ordem de marcha (kg). */
  mass: { dry: number; crew: number; spares: number; fuel: number };
  inertia: [number, number, number];
  /** Centro de massa face aos cubos, com depósito meio. */
  com: [number, number];
  /** Centro do depósito (altura, comprimento); por omissão, atrás e em baixo. */
  tank?: [number, number];
  tyre: {
    /** Massa não suspensa por roda e inércia de rotação. */
    hubMass: number;
    inertia: number;
    /** Rigidez vertical à pressão média (N/m) e amortecimento. */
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
    /** Parte do curso já comprimida com o carro parado: o resto do curso para baixo é o que deixa a roda seguir as covas. */
    sag: number;
    /** Frequência natural à altura de marcha (Hz) e amortecimento relativo nos movimentos lentos. */
    hz: number;
    bump: number;
    rebound: number;
    /** Endurecimento da mola ao longo do curso. */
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
  /** `cvt`: variador contínuo entre a relação mais curta e a mais longa, no lugar das velocidades. */
  /* `bite`: rotação a que a embraiagem começa e acaba de agarrar, em ralentis. */
  gearbox: { bite?: [number, number]; cvt?: [number, number]; gears: number[]; reverse: number; final: number; efficiency: number; shiftTime: number; clutch: number; /** Passagem da caixa automática, em fração do limite: a passear, e o que o gás a fundo acrescenta. Um gasóleo passa cedo. */ shiftAt?: [number, number] };
  /** Autoblocantes: pré-carga (Nm), parte do binário que bloqueia, e binário dianteiro do central. */
  diff: { front: [number, number]; rear: [number, number]; centre: [number, number]; frontShare: number };
  brakes: { torque: number; frontShare: number; hand: number };
  /** Só motas: o piloto é uma massa que se mexe e que equilibra com o guiador. */
  rider?: {
    mass: number;
    /** Altura do corpo face aos cubos e quanto se desloca de lado e ao comprido (m). */
    height: number;
    side: number;
    along: number;
    /** Força máxima de cada perna no chão (N) e distância dos pés ao eixo (m). */
    leg: number;
    stance: number;
    /** Inclinação a que a mota já não volta (rad). */
    lost: number;
  };
  steer: { lock: number; rate: number };
  /** Coeficiente de arrasto vezes área (m²). */
  dragArea: number;
  /** Combustível gasto por metro com gás a meio. Uma especial do jogo representa centenas de km, por isso é maior do que o real. */
  fuelPerMetre: number;
}
